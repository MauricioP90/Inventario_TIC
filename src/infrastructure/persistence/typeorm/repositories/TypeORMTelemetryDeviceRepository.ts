import * as crypto from 'crypto';
import { DataSource, Repository } from 'typeorm';
import {
    CreateEnrollmentTicketInput,
    ITelemetryDeviceRepository,
    RedeemEnrollmentTicketInput,
    RedeemEnrollmentTicketOutcome,
    TelemetryDeviceTokenPublicSummary,
    TelemetryDeviceTokenRecord,
    TelemetryDeviceTokenStatus,
    TelemetryEnrollmentTicketRecord
} from '../../../../domain/repositories/ITelemetryDeviceRepository';
import { TelemetryDeviceTokenEntity } from '../entities/TelemetryDeviceTokenEntity';
import { TelemetryEnrollmentTicketEntity } from '../entities/TelemetryEnrollmentTicketEntity';

function toTokenStatus(value: string): TelemetryDeviceTokenStatus {
    if (value === 'REVOKED') return 'REVOKED';
    if (value === 'EXPIRED') return 'EXPIRED';
    return 'ACTIVE';
}

function toPublicSummary(entity: TelemetryDeviceTokenEntity): TelemetryDeviceTokenPublicSummary {
    return {
        id: entity.id,
        activoId: entity.activoId,
        placa: entity.placa,
        tokenPrefix: entity.tokenPrefix,
        status: toTokenStatus(entity.status),
        deviceFingerprint: entity.deviceFingerprint,
        issuedBy: entity.issuedBy,
        issuedAt: entity.issuedAt.toISOString(),
        lastUsedAt: entity.lastUsedAt ? entity.lastUsedAt.toISOString() : null,
        expiresAt: entity.expiresAt ? entity.expiresAt.toISOString() : null,
        revokedAt: entity.revokedAt ? entity.revokedAt.toISOString() : null,
        revokedBy: entity.revokedBy,
        revokeReason: entity.revokeReason
    };
}

export class TypeORMTelemetryDeviceRepository implements ITelemetryDeviceRepository {
    private readonly tokenRepo: Repository<TelemetryDeviceTokenEntity>;
    private readonly ticketRepo: Repository<TelemetryEnrollmentTicketEntity>;

    constructor(private readonly dataSource: DataSource) {
        this.tokenRepo = dataSource.getRepository(TelemetryDeviceTokenEntity);
        this.ticketRepo = dataSource.getRepository(TelemetryEnrollmentTicketEntity);
    }

    async createEnrollmentTicket(input: CreateEnrollmentTicketInput): Promise<TelemetryEnrollmentTicketRecord> {
        const entity = this.ticketRepo.create({
            id: crypto.randomUUID(),
            activoId: input.activoId,
            placa: input.placa,
            codeHash: input.codeHash,
            codePrefix: input.codePrefix,
            expiresAt: input.expiresAt,
            usedAt: null,
            usedByFingerprint: null,
            createdBy: input.createdBy
        });
        const saved = await this.ticketRepo.save(entity);
        return {
            id: saved.id,
            activoId: saved.activoId,
            placa: saved.placa,
            codeHash: saved.codeHash,
            codePrefix: saved.codePrefix,
            expiresAt: saved.expiresAt.toISOString(),
            usedAt: saved.usedAt ? saved.usedAt.toISOString() : null,
            usedByFingerprint: saved.usedByFingerprint,
            createdBy: saved.createdBy,
            createdAt: saved.createdAt.toISOString()
        };
    }

    async redeemTicketAndIssueToken(input: RedeemEnrollmentTicketInput): Promise<RedeemEnrollmentTicketOutcome> {
        const normalizedPlaca = input.placa.trim().toUpperCase();

        return this.dataSource.transaction(async (manager) => {
            const ticketTxRepo = manager.getRepository(TelemetryEnrollmentTicketEntity);
            const tokenTxRepo = manager.getRepository(TelemetryDeviceTokenEntity);

            const ticket = await ticketTxRepo.findOne({ where: { codeHash: input.codeHash } });
            if (!ticket) {
                return { ok: false, status: 401, message: 'Ticket de enrolamiento inválido o inexistente.' };
            }
            if (ticket.placa.trim().toUpperCase() !== normalizedPlaca) {
                return { ok: false, status: 401, message: 'El ticket de enrolamiento no corresponde a la placa indicada.' };
            }
            if (ticket.usedAt !== null) {
                return { ok: false, status: 410, message: 'Este ticket de enrolamiento ya fue utilizado.' };
            }
            if (ticket.expiresAt.getTime() <= Date.now()) {
                return { ok: false, status: 410, message: 'Este ticket de enrolamiento expiró. Solicite uno nuevo en el portal web.' };
            }

            const consumeResult = await ticketTxRepo
                .createQueryBuilder()
                .update(TelemetryEnrollmentTicketEntity)
                .set({
                    usedAt: () => 'NOW()',
                    usedByFingerprint: input.deviceFingerprint
                })
                .where('id = :id AND used_at IS NULL AND expires_at > NOW()', { id: ticket.id })
                .execute();

            if (!consumeResult.affected) {
                return { ok: false, status: 410, message: 'El ticket de enrolamiento ya fue consumido o expiró.' };
            }

            // Rotación segura: al enrolar un dispositivo nuevo para el mismo activo, revocamos tokens activos previos
            await tokenTxRepo
                .createQueryBuilder()
                .update(TelemetryDeviceTokenEntity)
                .set({
                    status: 'REVOKED',
                    revokedAt: () => 'NOW()',
                    revokedBy: 'system:re-enroll',
                    revokeReason: 'ROTATED_ON_REENROLL'
                })
                .where('activo_id = :activoId AND status = :activeStatus', {
                    activoId: ticket.activoId,
                    activeStatus: 'ACTIVE'
                })
                .execute();

            const newToken = tokenTxRepo.create({
                id: input.newTokenId,
                activoId: ticket.activoId,
                placa: ticket.placa,
                tokenPrefix: input.newTokenPrefix,
                tokenHash: input.newTokenHash,
                status: 'ACTIVE',
                deviceFingerprint: input.deviceFingerprint,
                issuedBy: ticket.createdBy,
                expiresAt: null,
                lastUsedAt: null,
                revokedAt: null,
                revokedBy: null,
                revokeReason: null
            });

            const savedToken = await tokenTxRepo.save(newToken);
            return {
                ok: true,
                token: toPublicSummary(savedToken)
            };
        });
    }

    async findTokenById(tokenId: string): Promise<TelemetryDeviceTokenRecord | null> {
        const entity = await this.tokenRepo.findOne({ where: { id: tokenId } });
        if (!entity) return null;
        return {
            ...toPublicSummary(entity),
            tokenHash: entity.tokenHash
        };
    }

    async touchTokenLastUsed(tokenId: string): Promise<void> {
        await this.tokenRepo.update({ id: tokenId }, { lastUsedAt: new Date() });
    }

    async listTokensByActivo(activoId: string): Promise<TelemetryDeviceTokenPublicSummary[]> {
        const rows = await this.tokenRepo.find({
            where: { activoId },
            order: { issuedAt: 'DESC' }
        });
        return rows.map(toPublicSummary);
    }

    async listAllTokenSummaries(): Promise<TelemetryDeviceTokenPublicSummary[]> {
        const rows = await this.tokenRepo.find({
            order: { issuedAt: 'DESC' }
        });
        return rows.map(toPublicSummary);
    }

    async revokeToken(
        tokenId: string,
        revokedBy: string | null,
        reason: string | null
    ): Promise<TelemetryDeviceTokenPublicSummary | null> {
        const existing = await this.tokenRepo.findOne({ where: { id: tokenId } });
        if (!existing) return null;

        existing.status = 'REVOKED';
        existing.revokedAt = new Date();
        existing.revokedBy = revokedBy;
        existing.revokeReason = reason || 'REVOCADO_MANUALMENTE';
        const saved = await this.tokenRepo.save(existing);
        return toPublicSummary(saved);
    }
}

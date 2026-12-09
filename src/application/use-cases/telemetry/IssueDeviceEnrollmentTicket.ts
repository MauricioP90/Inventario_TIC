import { EstadoActivo } from '../../../domain/entities/Activo';
import { IActivoRepository } from '../../../domain/repositories/IActivoRepository';
import { ITelemetryDeviceRepository } from '../../../domain/repositories/ITelemetryDeviceRepository';
import { generateEnrollmentCode } from '../../../domain/services/TelemetryTokenCrypto';

export interface IssueEnrollmentTicketParams {
    activoId: string;
    serverUrl: string;
    createdBy: string | null;
    ttlMinutes?: number;
}

export interface IssueEnrollmentTicketResult {
    ticketId: string;
    activoId: string;
    placa: string;
    enrollmentCode: string;
    qrPayload: string;
    expiresAt: string;
    ttlMinutes: number;
}

/**
 * Emite un ticket temporal de enrolamiento de un solo uso (ADR-010) para un activo con telemetría habilitada.
 */
export class IssueDeviceEnrollmentTicket {
    constructor(
        private readonly activoRepository: IActivoRepository,
        private readonly deviceRepository: ITelemetryDeviceRepository
    ) {}

    async execute(params: IssueEnrollmentTicketParams): Promise<IssueEnrollmentTicketResult> {
        const activo = await this.activoRepository.findById(params.activoId);
        if (!activo || !activo.id) {
            throw new Error('Activo no encontrado para emitir ticket de enrolamiento.');
        }

        if (!activo.tipoActivo?.admiteTelemetria && !activo.tipoActivo?.admiteSoftware) {
            throw new Error(`El tipo de activo '${activo.tipoActivo?.nombre || 'desconocido'}' no admite telemetría GPS.`);
        }

        if (activo.estado === EstadoActivo.BAJA || activo.estado === EstadoActivo.RECHAZADO) {
            throw new Error(`No se puede enrolar un activo en estado ${activo.estado}.`);
        }

        const ttlMinutes = Math.min(Math.max(params.ttlMinutes ?? 10, 1), 60);
        const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
        const { code, codePrefix, codeHash } = generateEnrollmentCode();

        const ticket = await this.deviceRepository.createEnrollmentTicket({
            activoId: activo.id,
            placa: activo.placa,
            codeHash,
            codePrefix,
            expiresAt,
            createdBy: params.createdBy
        });

        const normalizedServerUrl = params.serverUrl.replace(/\/+$/, '');
        const qrPayload = JSON.stringify({
            v: 1,
            serverUrl: normalizedServerUrl,
            placa: activo.placa,
            enrollmentCode: code
        });

        return {
            ticketId: ticket.id,
            activoId: activo.id,
            placa: activo.placa,
            enrollmentCode: code,
            qrPayload,
            expiresAt: ticket.expiresAt,
            ttlMinutes
        };
    }
}

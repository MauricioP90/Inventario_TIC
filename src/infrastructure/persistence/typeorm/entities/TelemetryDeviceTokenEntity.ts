import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity('telemetry_device_tokens')
export class TelemetryDeviceTokenEntity {
    @PrimaryColumn({ type: 'uuid' })
    id!: string;

    @Column({ name: 'activo_id', type: 'uuid' })
    activoId!: string;

    @Column({ type: 'varchar', length: 64 })
    placa!: string;

    @Column({ name: 'token_prefix', type: 'varchar', length: 24 })
    tokenPrefix!: string;

    @Column({ name: 'token_hash', type: 'varchar', length: 128 })
    tokenHash!: string;

    @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
    status!: string;

    @Column({ name: 'device_fingerprint', type: 'varchar', length: 160, nullable: true })
    deviceFingerprint!: string | null;

    @Column({ name: 'issued_by', type: 'varchar', length: 120, nullable: true })
    issuedBy!: string | null;

    @Column({ name: 'issued_at', type: 'timestamptz', default: () => 'NOW()' })
    issuedAt!: Date;

    @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
    lastUsedAt!: Date | null;

    @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
    expiresAt!: Date | null;

    @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
    revokedAt!: Date | null;

    @Column({ name: 'revoked_by', type: 'varchar', length: 120, nullable: true })
    revokedBy!: string | null;

    @Column({ name: 'revoke_reason', type: 'varchar', length: 255, nullable: true })
    revokeReason!: string | null;
}

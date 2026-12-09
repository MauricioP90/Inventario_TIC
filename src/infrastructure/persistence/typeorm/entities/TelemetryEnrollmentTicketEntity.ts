import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity('telemetry_enrollment_tickets')
export class TelemetryEnrollmentTicketEntity {
    @PrimaryColumn({ type: 'uuid' })
    id!: string;

    @Column({ name: 'activo_id', type: 'uuid' })
    activoId!: string;

    @Column({ type: 'varchar', length: 64 })
    placa!: string;

    @Column({ name: 'code_hash', type: 'varchar', length: 128 })
    codeHash!: string;

    @Column({ name: 'code_prefix', type: 'varchar', length: 24 })
    codePrefix!: string;

    @Column({ name: 'expires_at', type: 'timestamptz' })
    expiresAt!: Date;

    @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
    usedAt!: Date | null;

    @Column({ name: 'used_by_fingerprint', type: 'varchar', length: 160, nullable: true })
    usedByFingerprint!: string | null;

    @Column({ name: 'created_by', type: 'varchar', length: 120, nullable: true })
    createdBy!: string | null;

    @Column({ name: 'created_at', type: 'timestamptz', default: () => 'NOW()' })
    createdAt!: Date;
}

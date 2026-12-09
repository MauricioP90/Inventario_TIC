import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('activo_telemetry_logs')
export class ActivoTelemetryLogEntity {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Index()
    @Column({ name: 'activo_id', type: 'uuid' })
    activoId!: string;

    @Index()
    @Column({ type: 'varchar', length: 60 })
    placa!: string;

    @Column({ name: 'reported_coords', type: 'varchar', length: 80 })
    reportedCoords!: string;

    @Column({ name: 'reported_ip', type: 'varchar', length: 60, nullable: true })
    reportedIp!: string | null;

    @Column({ name: 'expected_location_id', type: 'uuid', nullable: true })
    expectedLocationId!: string | null;

    @Column({ name: 'expected_location_name', type: 'varchar', length: 150, nullable: true })
    expectedLocationName!: string | null;

    @Column({ name: 'detected_location_id', type: 'uuid', nullable: true })
    detectedLocationId!: string | null;

    @Column({ name: 'detected_location_name', type: 'varchar', length: 180, nullable: true })
    detectedLocationName!: string | null;

    @Column({ name: 'distance_km', type: 'numeric', precision: 10, scale: 2, nullable: true })
    distanceKm!: number | null;

    @Column({ name: 'precision_metros', type: 'numeric', precision: 10, scale: 2, nullable: true })
    precisionMetros!: number | null;

    @Column({ name: 'gps_proveedor', type: 'varchar', length: 30, nullable: true })
    gpsProveedor!: string | null;

    @Column({ name: 'bateria_nivel', type: 'integer', nullable: true })
    bateriaNivel!: number | null;

    @Column({ name: 'bateria_cargando', type: 'boolean', nullable: true })
    bateriaCargando!: boolean | null;

    @Column({ name: 'red_tipo', type: 'varchar', length: 30, nullable: true })
    redTipo!: string | null;

    @Index()
    @Column({ type: 'varchar', length: 40, default: 'CONFORME' })
    status!: string;

    @Column({ name: 'alert_sent', type: 'boolean', default: false })
    alertSent!: boolean;

    @Column({ name: 'notification_uuid', type: 'varchar', length: 100, nullable: true })
    notificationUuid!: string | null;

    @Column({ type: 'text', nullable: true })
    observaciones!: string | null;

    @Column({ name: 'resolution_status', type: 'varchar', length: 30, nullable: true })
    resolutionStatus!: string | null;

    @Column({ name: 'resolution_type', type: 'varchar', length: 50, nullable: true })
    resolutionType!: string | null;

    @Column({ name: 'resolution_notes', type: 'text', nullable: true })
    resolutionNotes!: string | null;

    @Column({ name: 'resolved_by', type: 'varchar', length: 150, nullable: true })
    resolvedBy!: string | null;

    @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
    resolvedAt!: Date | null;

    @CreateDateColumn({ name: 'reported_at' })
    reportedAt!: Date;
}


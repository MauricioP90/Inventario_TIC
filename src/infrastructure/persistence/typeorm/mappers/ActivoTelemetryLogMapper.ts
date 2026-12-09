import {
    ActivoTelemetryLog,
    ControversyResolutionStatus,
    ControversyResolutionType,
    TelemetryStatus
} from '../../../../domain/entities/ActivoTelemetryLog';
import { ActivoTelemetryLogEntity } from '../entities/ActivoTelemetryLogEntity';

export class ActivoTelemetryLogMapper {
    public static toDomain(entity: ActivoTelemetryLogEntity): ActivoTelemetryLog {
        return new ActivoTelemetryLog({
            id: entity.id,
            activoId: entity.activoId,
            placa: entity.placa,
            reportedCoords: entity.reportedCoords,
            reportedIp: entity.reportedIp,
            expectedLocationId: entity.expectedLocationId,
            expectedLocationName: entity.expectedLocationName,
            detectedLocationId: entity.detectedLocationId,
            detectedLocationName: entity.detectedLocationName,
            distanceKm: entity.distanceKm !== null && entity.distanceKm !== undefined ? Number(entity.distanceKm) : null,
            precisionMetros:
                entity.precisionMetros !== null && entity.precisionMetros !== undefined
                    ? Number(entity.precisionMetros)
                    : null,
            gpsProveedor: entity.gpsProveedor ?? null,
            bateriaNivel:
                entity.bateriaNivel !== null && entity.bateriaNivel !== undefined
                    ? Number(entity.bateriaNivel)
                    : null,
            bateriaCargando:
                entity.bateriaCargando !== null && entity.bateriaCargando !== undefined
                    ? Boolean(entity.bateriaCargando)
                    : null,
            redTipo: entity.redTipo ?? null,
            status: entity.status as TelemetryStatus,
            alertSent: entity.alertSent,
            notificationUuid: entity.notificationUuid,
            observaciones: entity.observaciones,
            reportedAt: entity.reportedAt,
            resolutionStatus: (entity.resolutionStatus as ControversyResolutionStatus | null) ?? null,
            resolutionType: (entity.resolutionType as ControversyResolutionType | null) ?? null,
            resolutionNotes: entity.resolutionNotes ?? null,
            resolvedBy: entity.resolvedBy ?? null,
            resolvedAt: entity.resolvedAt ?? null
        });
    }

    public static toPersistence(domain: ActivoTelemetryLog): ActivoTelemetryLogEntity {
        const entity = new ActivoTelemetryLogEntity();
        entity.id = domain.id;
        entity.activoId = domain.activoId;
        entity.placa = domain.placa;
        entity.reportedCoords = domain.reportedCoords;
        entity.reportedIp = domain.reportedIp;
        entity.expectedLocationId = domain.expectedLocationId;
        entity.expectedLocationName = domain.expectedLocationName;
        entity.detectedLocationId = domain.detectedLocationId;
        entity.detectedLocationName = domain.detectedLocationName;
        entity.distanceKm = domain.distanceKm;
        entity.precisionMetros = domain.precisionMetros;
        entity.gpsProveedor = domain.gpsProveedor;
        entity.bateriaNivel = domain.bateriaNivel;
        entity.bateriaCargando = domain.bateriaCargando;
        entity.redTipo = domain.redTipo;
        entity.status = domain.status;
        entity.alertSent = domain.alertSent;
        entity.notificationUuid = domain.notificationUuid;
        entity.observaciones = domain.observaciones;
        entity.reportedAt = domain.reportedAt;
        entity.resolutionStatus = domain.resolutionStatus;
        entity.resolutionType = domain.resolutionType;
        entity.resolutionNotes = domain.resolutionNotes;
        entity.resolvedBy = domain.resolvedBy;
        entity.resolvedAt = domain.resolvedAt;
        return entity;
    }
}


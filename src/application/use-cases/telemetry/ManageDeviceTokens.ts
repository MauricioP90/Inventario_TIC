import {
    ITelemetryDeviceRepository,
    TelemetryDeviceTokenPublicSummary
} from '../../../domain/repositories/ITelemetryDeviceRepository';

/**
 * Lista los tokens M2M históricos y activos de un activo específico.
 */
export class ListActivoDeviceTokens {
    constructor(private readonly deviceRepository: ITelemetryDeviceRepository) {}

    async execute(activoId: string): Promise<TelemetryDeviceTokenPublicSummary[]> {
        return this.deviceRepository.listTokensByActivo(activoId);
    }
}

/**
 * Lista el resumen de tokens M2M de toda la flota para el panel centralizado de enrolamiento.
 */
export class ListFleetDeviceTokens {
    constructor(private readonly deviceRepository: ITelemetryDeviceRepository) {}

    async execute(): Promise<TelemetryDeviceTokenPublicSummary[]> {
        return this.deviceRepository.listAllTokenSummaries();
    }
}

/**
 * Revoca de inmediato un token M2M individual (robo, pérdida o reasignación).
 */
export class RevokeDeviceToken {
    constructor(private readonly deviceRepository: ITelemetryDeviceRepository) {}

    async execute(
        tokenId: string,
        revokedBy: string | null,
        reason?: string | null
    ): Promise<TelemetryDeviceTokenPublicSummary> {
        const updated = await this.deviceRepository.revokeToken(
            tokenId,
            revokedBy,
            reason && reason.trim().length > 0 ? reason.trim().slice(0, 255) : 'REVOCADO_MANUALMENTE'
        );
        if (!updated) {
            throw new Error('Token de dispositivo no encontrado.');
        }
        return updated;
    }
}

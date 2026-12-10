import { Request, Response } from 'express';
import { IssueDeviceEnrollmentTicket } from '../../../application/use-cases/telemetry/IssueDeviceEnrollmentTicket';
import { RedeemDeviceEnrollmentTicket } from '../../../application/use-cases/telemetry/RedeemDeviceEnrollmentTicket';
import {
    ListActivoDeviceTokens,
    ListFleetDeviceTokens,
    RevokeDeviceToken
} from '../../../application/use-cases/telemetry/ManageDeviceTokens';

interface KeycloakRequestContext {
    kauth?: {
        grant?: {
            access_token?: {
                content?: {
                    preferred_username?: string;
                    name?: string;
                    email?: string;
                };
            };
        };
    };
}

function resolveActorUsername(req: Request): string | null {
    const content = (req as KeycloakRequestContext).kauth?.grant?.access_token?.content;
    if (!content) return null;
    return content.preferred_username || content.email || content.name || null;
}

function resolveServerOrigin(req: Request): string {
    if (process.env.PUBLIC_API_ORIGIN && process.env.PUBLIC_API_ORIGIN.trim().length > 0) {
        return process.env.PUBLIC_API_ORIGIN.trim().replace(/\/+$/, '');
    }

    const forwardedProto =
        typeof req.headers['x-forwarded-proto'] === 'string'
            ? req.headers['x-forwarded-proto'].split(',')[0].trim()
            : req.protocol || 'http';
    const forwardedHost =
        typeof req.headers['x-forwarded-host'] === 'string'
            ? req.headers['x-forwarded-host'].split(',')[0].trim()
            : req.get('host');

    if (forwardedHost) {
        return `${forwardedProto}://${forwardedHost}`.replace(/\/+$/, '');
    }
    return 'http://localhost:3000';
}

export class TelemetryDeviceController {
    constructor(
        private readonly issueTicketUC: IssueDeviceEnrollmentTicket,
        private readonly redeemTicketUC: RedeemDeviceEnrollmentTicket,
        private readonly listActivoTokensUC: ListActivoDeviceTokens,
        private readonly listFleetTokensUC: ListFleetDeviceTokens,
        private readonly revokeTokenUC: RevokeDeviceToken
    ) {}

    /**
     * @swagger
     * /api/telemetry/devices/{activoId}/enrollment-ticket:
     *   post:
     *     summary: Generar ticket QR y código corto de un solo uso para enrolar un dispositivo móvil (ADR-010)
     *     tags: [Telemetría y Geocercas]
     *     parameters:
     *       - in: path
     *         name: activoId
     *         required: true
     *         schema:
     *           type: string
     *           format: uuid
     *     responses:
     *       201:
     *         description: Ticket de enrolamiento generado exitosamente (TTL 10 minutos)
     *       400:
     *         description: Activo inválido, inactivo o sin telemetría habilitada
     */
    async issueEnrollmentTicket(req: Request, res: Response) {
        try {
            const activoId = String(req.params.activoId || '').trim();
            if (!activoId) {
                return res.status(400).json({ message: 'El parámetro activoId es obligatorio.' });
            }

            const result = await this.issueTicketUC.execute({
                activoId,
                serverUrl: resolveServerOrigin(req),
                createdBy: resolveActorUsername(req),
                ttlMinutes: 10
            });
            return res.status(201).json(result);
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Error generando ticket de enrolamiento.';
            const status = msg.includes('no encontrado') ? 404 : 400;
            return res.status(status).json({ message: msg });
        }
    }

    /**
     * @swagger
     * /api/telemetry/devices/enroll:
     *   post:
     *     summary: Canjear un ticket corto de enrolamiento por un token M2M individual (dtv1.)
     *     tags: [Telemetría y Geocercas]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [placa, enrollmentCode]
     *             properties:
     *               placa:
     *                 type: string
     *                 example: '1528-007885'
     *               enrollmentCode:
     *                 type: string
     *                 example: 'ENR-7K9P-3M2X'
     *               deviceFingerprint:
     *                 type: string
     *                 example: 'samsung-sm-t295-android11'
     *     responses:
     *       201:
     *         description: Dispositivo enrolado y token M2M emitido
     *       401:
     *         description: Código inválido o placa no coincidente
     *       410:
     *         description: Ticket expirado o ya utilizado
     */
    async redeemEnrollmentTicket(req: Request, res: Response) {
        try {
            const { placa, enrollmentCode, deviceFingerprint } = req.body || {};
            const outcome = await this.redeemTicketUC.execute({
                placa: typeof placa === 'string' ? placa : '',
                enrollmentCode: typeof enrollmentCode === 'string' ? enrollmentCode : '',
                deviceFingerprint: typeof deviceFingerprint === 'string' ? deviceFingerprint : null
            });

            if (!outcome.ok) {
                return res.status(outcome.status).json({ message: outcome.message });
            }

            return res.status(201).json({
                placa: outcome.placa,
                deviceToken: outcome.deviceToken,
                tokenPrefix: outcome.tokenPrefix,
                issuedAt: outcome.issuedAt
            });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Error procesando enrolamiento del dispositivo.';
            return res.status(500).json({ message: msg });
        }
    }

    /**
     * @swagger
     * /api/telemetry/devices/tokens:
     *   get:
     *     summary: Listar resumen de tokens M2M de dispositivos de toda la flota
     *     tags: [Telemetría y Geocercas]
     *     responses:
     *       200:
     *         description: Lista de tokens individuales registrados
     */
    async listFleetTokens(_req: Request, res: Response) {
        try {
            const tokens = await this.listFleetTokensUC.execute();
            return res.json(tokens);
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Error listando tokens de flota.';
            return res.status(500).json({ message: msg });
        }
    }

    /**
     * @swagger
     * /api/telemetry/devices/{activoId}/tokens:
     *   get:
     *     summary: Listar tokens M2M emitidos y su estado para un activo específico
     *     tags: [Telemetría y Geocercas]
     *     parameters:
     *       - in: path
     *         name: activoId
     *         required: true
     *         schema:
     *           type: string
     *           format: uuid
     *     responses:
     *       200:
     *         description: Tokens asociados al activo
     */
    async listActivoTokens(req: Request, res: Response) {
        try {
            const activoId = String(req.params.activoId || '').trim();
            if (!activoId) {
                return res.status(400).json({ message: 'El parámetro activoId es obligatorio.' });
            }
            const tokens = await this.listActivoTokensUC.execute(activoId);
            return res.json(tokens);
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Error listando tokens del activo.';
            return res.status(500).json({ message: msg });
        }
    }

    /**
     * @swagger
     * /api/telemetry/devices/tokens/{tokenId}/revoke:
     *   post:
     *     summary: Revocar inmediatamente un token M2M individual de dispositivo
     *     tags: [Telemetría y Geocercas]
     *     parameters:
     *       - in: path
     *         name: tokenId
     *         required: true
     *         schema:
     *           type: string
     *           format: uuid
     *     responses:
     *       200:
     *         description: Token revocado exitosamente
     *       404:
     *         description: Token no encontrado
     */
    async revokeToken(req: Request, res: Response) {
        try {
            const tokenId = String(req.params.tokenId || '').trim();
            if (!tokenId) {
                return res.status(400).json({ message: 'El parámetro tokenId es obligatorio.' });
            }
            const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'REVOCADO_MANUALMENTE';
            const updated = await this.revokeTokenUC.execute(tokenId, resolveActorUsername(req), reason);
            return res.json(updated);
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Error revocando token de dispositivo.';
            const status = msg.includes('no encontrado') ? 404 : 400;
            return res.status(status).json({ message: msg });
        }
    }

    /**
     * @swagger
     * /api/telemetry/devices/unenroll:
     *   post:
     *     summary: Desvincular y revocar el token dtv1. propio desde el dispositivo móvil (ADR-011)
     *     tags: [Telemetría y Geocercas]
     *     parameters:
     *       - in: header
     *         name: X-Device-Api-Key
     *         required: true
     *         schema:
     *           type: string
     *         description: Token individual dtv1.<uuid>.<secret> del dispositivo a desvincular
     *     requestBody:
     *       required: false
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               reason:
     *                 type: string
     *                 example: 'DESVINCULADO_DESDE_MOVIL'
     *     responses:
     *       200:
     *         description: Dispositivo desvinculado y token revocado exitosamente
     *       400:
     *         description: Petición sin credencial individual dtv1. asociada
     *       401:
     *         description: Token inválido o ya revocado
     */
    async unenrollDevice(req: Request, res: Response) {
        try {
            if (!req.authenticatedDevice?.tokenId) {
                return res.status(400).json({
                    message: 'La desvinculación sincronizada requiere autenticarse con un token individual dtv1. vigente.'
                });
            }

            const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
            const reason = rawReason.length > 0 ? rawReason : 'DESVINCULADO_DESDE_MOVIL';
            const revoked = await this.revokeTokenUC.execute(
                req.authenticatedDevice.tokenId,
                `device:${req.authenticatedDevice.placa}`,
                reason
            );

            return res.status(200).json({
                message: 'Dispositivo desvinculado y token revocado.',
                placa: revoked.placa,
                tokenPrefix: revoked.tokenPrefix
            });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Error desvinculando dispositivo.';
            const status = msg.includes('no encontrado') ? 404 : 400;
            return res.status(status).json({ message: msg });
        }
    }
}

import {
    ITelemetryDeviceRepository,
    RedeemEnrollmentTicketOutcome
} from '../../../domain/repositories/ITelemetryDeviceRepository';
import {
    generateDeviceToken,
    hashTelemetryCredential,
    normalizeEnrollmentCode
} from '../../../domain/services/TelemetryTokenCrypto';

export interface RedeemEnrollmentTicketParams {
    placa: string;
    enrollmentCode: string;
    deviceFingerprint?: string | null;
}

export type RedeemEnrollmentResponse =
    | {
          ok: true;
          placa: string;
          deviceToken: string;
          tokenPrefix: string;
          issuedAt: string;
      }
    | {
          ok: false;
          status: 400 | 401 | 410;
          message: string;
      };

/**
 * Canjea un ticket corto de enrolamiento de un solo uso por un token individual dtv1.
 */
export class RedeemDeviceEnrollmentTicket {
    constructor(private readonly deviceRepository: ITelemetryDeviceRepository) {}

    async execute(params: RedeemEnrollmentTicketParams): Promise<RedeemEnrollmentResponse> {
        const placa = typeof params.placa === 'string' ? params.placa.trim().toUpperCase() : '';
        const rawCode = typeof params.enrollmentCode === 'string' ? normalizeEnrollmentCode(params.enrollmentCode) : '';
        const fingerprint =
            typeof params.deviceFingerprint === 'string' && params.deviceFingerprint.trim().length > 0
                ? params.deviceFingerprint.trim().slice(0, 160)
                : null;

        if (!placa || !rawCode) {
            return {
                ok: false,
                status: 400,
                message: 'Se requieren placa y enrollmentCode válidos para completar el enrolamiento.'
            };
        }

        const codeHash = hashTelemetryCredential(rawCode);
        const generated = generateDeviceToken();

        const outcome: RedeemEnrollmentTicketOutcome = await this.deviceRepository.redeemTicketAndIssueToken({
            placa,
            codeHash,
            deviceFingerprint: fingerprint,
            newTokenId: generated.tokenId,
            newTokenPrefix: generated.tokenPrefix,
            newTokenHash: generated.tokenHash
        });

        if (!outcome.ok) {
            return outcome;
        }

        return {
            ok: true,
            placa: outcome.token.placa,
            deviceToken: generated.rawToken,
            tokenPrefix: outcome.token.tokenPrefix,
            issuedAt: outcome.token.issuedAt
        };
    }
}

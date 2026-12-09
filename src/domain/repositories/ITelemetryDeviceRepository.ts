export type TelemetryDeviceTokenStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED';

export interface TelemetryDeviceTokenPublicSummary {
    id: string;
    activoId: string;
    placa: string;
    tokenPrefix: string;
    status: TelemetryDeviceTokenStatus;
    deviceFingerprint: string | null;
    issuedBy: string | null;
    issuedAt: string;
    lastUsedAt: string | null;
    expiresAt: string | null;
    revokedAt: string | null;
    revokedBy: string | null;
    revokeReason: string | null;
}

export interface TelemetryDeviceTokenRecord extends TelemetryDeviceTokenPublicSummary {
    tokenHash: string;
}

export interface TelemetryEnrollmentTicketRecord {
    id: string;
    activoId: string;
    placa: string;
    codeHash: string;
    codePrefix: string;
    expiresAt: string;
    usedAt: string | null;
    usedByFingerprint: string | null;
    createdBy: string | null;
    createdAt: string;
}

export interface CreateEnrollmentTicketInput {
    activoId: string;
    placa: string;
    codeHash: string;
    codePrefix: string;
    expiresAt: Date;
    createdBy: string | null;
}

export interface RedeemEnrollmentTicketInput {
    placa: string;
    codeHash: string;
    deviceFingerprint: string | null;
    newTokenId: string;
    newTokenPrefix: string;
    newTokenHash: string;
}

export type RedeemEnrollmentTicketOutcome =
    | {
          ok: true;
          token: TelemetryDeviceTokenPublicSummary;
      }
    | {
          ok: false;
          status: 400 | 401 | 410;
          message: string;
      };

export interface ITelemetryDeviceRepository {
    createEnrollmentTicket(input: CreateEnrollmentTicketInput): Promise<TelemetryEnrollmentTicketRecord>;
    redeemTicketAndIssueToken(input: RedeemEnrollmentTicketInput): Promise<RedeemEnrollmentTicketOutcome>;
    findTokenById(tokenId: string): Promise<TelemetryDeviceTokenRecord | null>;
    touchTokenLastUsed(tokenId: string): Promise<void>;
    listTokensByActivo(activoId: string): Promise<TelemetryDeviceTokenPublicSummary[]>;
    listAllTokenSummaries(): Promise<TelemetryDeviceTokenPublicSummary[]>;
    revokeToken(tokenId: string, revokedBy: string | null, reason: string | null): Promise<TelemetryDeviceTokenPublicSummary | null>;
}

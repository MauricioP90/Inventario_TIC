import * as crypto from 'crypto';

const ENROLL_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface ParsedDeviceToken {
    tokenId: string;
    secret: string;
    rawToken: string;
}

/**
 * Genera un código corto de un solo uso para enrolamiento manual/QR (ej. ENR-7K9P-3M2X).
 */
export function generateEnrollmentCode(): { code: string; codePrefix: string; codeHash: string } {
    const pick = (length: number): string => {
        const bytes = crypto.randomBytes(length);
        let out = '';
        for (let i = 0; i < length; i++) {
            out += ENROLL_ALPHABET[bytes[i] % ENROLL_ALPHABET.length];
        }
        return out;
    };

    const code = `ENR-${pick(4)}-${pick(4)}`;
    return {
        code,
        codePrefix: code.slice(0, 8),
        codeHash: hashTelemetryCredential(code)
    };
}

/**
 * Normaliza un código corto de enrolamiento antes de validarlo.
 */
export function normalizeEnrollmentCode(code: string): string {
    return code.trim().toUpperCase();
}

/**
 * Genera un token M2M único por dispositivo en formato dtv1.<uuid>.<secret>.
 */
export function generateDeviceToken(tokenId: string = crypto.randomUUID()): {
    tokenId: string;
    rawToken: string;
    tokenPrefix: string;
    tokenHash: string;
} {
    const secret = crypto.randomBytes(24).toString('base64url');
    const rawToken = `dtv1.${tokenId}.${secret}`;
    return {
        tokenId,
        rawToken,
        tokenPrefix: `dtv1.${tokenId.slice(0, 8)}`,
        tokenHash: hashTelemetryCredential(rawToken)
    };
}

/**
 * Parsea un token recibido en X-Device-Api-Key si cumple el prefijo dtv1.<uuid>.<secret>.
 */
export function parseDeviceToken(rawHeader: string): ParsedDeviceToken | null {
    const trimmed = rawHeader.trim();
    if (!trimmed.startsWith('dtv1.')) return null;

    const parts = trimmed.split('.');
    if (parts.length !== 3) return null;

    const [, tokenId, secret] = parts;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(tokenId) || !secret || secret.length < 16) {
        return null;
    }

    return { tokenId, secret, rawToken: trimmed };
}

/**
 * Calcula SHA-256 hex para almacenar y comparar credenciales de dispositivo sin persistir texto plano.
 */
export function hashTelemetryCredential(value: string): string {
    return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Compara en tiempo constante un valor entrante con su hash SHA-256 esperado.
 */
export function verifyTelemetryCredentialHash(rawValue: string, expectedSha256Hex: string): boolean {
    const actualHex = hashTelemetryCredential(rawValue);
    const actualBuf = Buffer.from(actualHex, 'utf8');
    const expectedBuf = Buffer.from(expectedSha256Hex, 'utf8');
    return actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
}

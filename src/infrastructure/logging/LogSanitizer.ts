import * as fs from 'fs';
import * as path from 'path';

/**
 * Enmascara tokens en enlaces de recepción (/public/receive/<token>) para evitar fugas en logs.
 */
export function maskTokenInUrl(url: string): string {
    if (!url || typeof url !== 'string') return '';
    return url.replace(/(\/(?:public\/receive|magic-link)\/)([^/?#]+)/gi, (_match, prefix, token: string) => {
        if (token.length <= 8) return `${prefix}***`;
        return `${prefix}${token.slice(0, 4)}***${token.slice(-4)}`;
    });
}

/**
 * Enmascara parcialmente un número telefónico dejando visibles solo los últimos 4 dígitos.
 */
export function maskPhone(phone: string): string {
    if (!phone || typeof phone !== 'string') return '***';
    const digits = phone.replace(/\D/g, '');
    if (digits.length <= 4) return '***';
    return `***${digits.slice(-4)}`;
}

/**
 * Guarda vista previa HTML de correos únicamente fuera de producción.
 */
export function saveEmailPreviewInDev(html: string): void {
    if (process.env.NODE_ENV === 'production') return;
    try {
        fs.writeFileSync(path.join(process.cwd(), 'email_preview_latest.html'), html, 'utf-8');
    } catch {
        // Silencioso si no puede escribir vista previa local
    }
}

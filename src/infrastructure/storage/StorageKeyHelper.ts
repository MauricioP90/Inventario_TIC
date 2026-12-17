import * as path from 'path';
import { FileSecurityValidator } from './FileSecurityValidator';

const MIME_TYPES: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.txt': 'text/plain'
};

export class StorageKeyHelper {
    /**
     * Extrae y valida la clave lógica canónica (<carpeta>/<archivo>) desde:
     * - Clave relativa moderna: "facturas/uuid.pdf"
     * - Ruta local legada: "/uploads/facturas/uuid.pdf"
     * - URL S3/MinIO/Garage legada: "http://host/bucket/facturas/uuid.pdf" o "https://cdn/prefix/facturas/uuid.pdf"
     */
    public static extractStorageKey(fileRef: string, bucket?: string, publicUrl?: string): string {
        if (!fileRef || typeof fileRef !== 'string') {
            throw new Error('Referencia de archivo inválida o vacía.');
        }

        const trimmed = fileRef.trim();
        let candidate = trimmed;

        if (publicUrl) {
            const normalizedPublic = publicUrl.replace(/\/+$/, '');
            if (trimmed.startsWith(`${normalizedPublic}/`)) {
                candidate = trimmed.slice(normalizedPublic.length + 1);
            }
        }

        if (candidate === trimmed && (trimmed.startsWith('http://') || trimmed.startsWith('https://'))) {
            const parsed = new URL(trimmed);
            const segments = parsed.pathname.split('/').filter(Boolean);
            const folderIdx = segments.findIndex((seg) =>
                FileSecurityValidator.ALLOWED_FOLDERS.includes(seg.toLowerCase())
            );
            if (folderIdx >= 0 && folderIdx + 1 < segments.length) {
                candidate = segments.slice(folderIdx).join('/');
            } else if (bucket && segments.length > 1 && segments[0] === bucket) {
                candidate = segments.slice(1).join('/');
            } else {
                candidate = segments.join('/');
            }
        }

        candidate = candidate.split('?')[0].split('#')[0].replace(/\\/g, '/').replace(/^\/+/, '');
        if (candidate.startsWith('uploads/')) {
            candidate = candidate.slice('uploads/'.length);
        }

        return this.assertValidKey(candidate);
    }

    /**
     * Intenta extraer la clave sin lanzar excepción (útil para respaldos o migraciones).
     */
    public static tryExtractStorageKey(fileRef: string, bucket?: string, publicUrl?: string): string | null {
        try {
            return this.extractStorageKey(fileRef, bucket, publicUrl);
        } catch {
            return null;
        }
    }

    public static getContentType(fileNameOrExt: string): string {
        const ext = fileNameOrExt.includes('.') ? path.extname(fileNameOrExt).toLowerCase() : fileNameOrExt.toLowerCase();
        return MIME_TYPES[ext] || 'application/octet-stream';
    }

    private static assertValidKey(rawKey: string): string {
        if (!rawKey || rawKey.includes('..') || rawKey.includes('\0')) {
            throw new Error('Referencia de archivo no permitida (posible Path Traversal).');
        }

        const parts = rawKey.split('/').filter(Boolean);
        if (parts.length !== 2) {
            throw new Error('Formato de clave de archivo inválido; se espera <carpeta>/<archivo>.');
        }

        const folder = parts[0].toLowerCase();
        const fileName = path.basename(parts[1]);

        if (!FileSecurityValidator.ALLOWED_FOLDERS.includes(folder)) {
            throw new Error(`Carpeta de archivo no autorizada: ${folder}.`);
        }

        if (!fileName || fileName !== parts[1]) {
            throw new Error('Nombre de archivo inválido.');
        }

        return `${folder}/${fileName}`;
    }
}

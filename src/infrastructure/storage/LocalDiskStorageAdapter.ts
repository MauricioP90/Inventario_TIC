import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'node:crypto';
import { IFileStorageService, StoredFileContent } from '../../domain/services/IFileStorageService';
import { StorageKeyHelper } from './StorageKeyHelper';

export class LocalDiskStorageAdapter implements IFileStorageService {
    private readonly uploadsDir: string;

    constructor() {
        // Los archivos se guardan en /uploads relativo a la raíz del proyecto
        this.uploadsDir = path.resolve(process.cwd(), 'uploads');
        this.ensureDirectoryExists(this.uploadsDir);
    }

    async uploadBase64(base64Data: string, originalName: string, folder: string): Promise<string> {
        const cleanFolder = path.basename(folder.trim().toLowerCase());
        const folderPath = path.resolve(this.uploadsDir, cleanFolder);

        if (!folderPath.startsWith(this.uploadsDir + path.sep)) {
            throw new Error('Intento de Path Traversal bloqueado.');
        }

        this.ensureDirectoryExists(folderPath);

        const ext = path.extname(originalName) || '.bin';
        const uniqueName = `${randomUUID()}${ext}`;
        const filePath = path.join(folderPath, uniqueName);

        const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
        const buffer = Buffer.from(cleanBase64, 'base64');
        fs.writeFileSync(filePath, buffer);

        return `${cleanFolder}/${uniqueName}`;
    }

    async getFile(fileRef: string): Promise<StoredFileContent> {
        const key = StorageKeyHelper.extractStorageKey(fileRef);
        const filePath = this.resolveContainedPath(key);

        if (!fs.existsSync(filePath)) {
            const err: any = new Error(`Archivo no encontrado en almacenamiento local: ${key}`);
            err.code = 'ENOENT';
            throw err;
        }

        const buffer = fs.readFileSync(filePath);
        const fileName = path.basename(key);

        return {
            buffer,
            contentType: StorageKeyHelper.getContentType(fileName),
            fileName
        };
    }

    async delete(fileRef: string): Promise<void> {
        const key = StorageKeyHelper.tryExtractStorageKey(fileRef);
        if (!key) return;

        const filePath = this.resolveContainedPath(key);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    }

    async getSignedUrl(fileRef: string): Promise<string> {
        const key = StorageKeyHelper.extractStorageKey(fileRef);
        return `/api/files/view?ref=${encodeURIComponent(key)}`;
    }

    private resolveContainedPath(key: string): string {
        const filePath = path.resolve(this.uploadsDir, key);
        if (!filePath.startsWith(this.uploadsDir + path.sep)) {
            throw new Error('Intento de Path Traversal bloqueado.');
        }
        return filePath;
    }

    private ensureDirectoryExists(dirPath: string): void {
        if (!fs.existsSync(dirPath)) {
            fs.mkdirSync(dirPath, { recursive: true });
        }
    }
}

import {
    S3Client,
    PutObjectCommand,
    DeleteObjectCommand,
    GetObjectCommand
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import * as path from 'path';
import { IFileStorageService, StoredFileContent } from '../../domain/services/IFileStorageService';
import { StorageKeyHelper } from './StorageKeyHelper';

export class S3StorageAdapter implements IFileStorageService {
    private client: S3Client;
    private bucket: string;
    private publicUrl: string;

    constructor() {
        const endpoint = (process.env.FILE_STORAGE_ENDPOINT || 'http://localhost:9000').replace(/\/+$/, '');
        const accessKeyId = process.env.FILE_STORAGE_ACCESS_KEY || 'minioadmin';
        const secretAccessKey = process.env.FILE_STORAGE_SECRET_KEY || 'minioadmin';
        const region = process.env.FILE_STORAGE_REGION || 'us-east-1';
        const forcePathStyle = process.env.FILE_STORAGE_FORCE_PATH_STYLE !== 'false'; // Requerido para MinIO / SeaweedFS / Garage

        this.bucket = process.env.FILE_STORAGE_BUCKET || 'inventario-docs';
        this.publicUrl = (process.env.FILE_STORAGE_PUBLIC_URL || `${endpoint}/${this.bucket}`).replace(/\/+$/, '');

        this.client = new S3Client({
            endpoint,
            region,
            credentials: {
                accessKeyId,
                secretAccessKey
            },
            forcePathStyle,
            requestChecksumCalculation: 'WHEN_REQUIRED',
            responseChecksumValidation: 'WHEN_REQUIRED'
        });
    }

    async uploadBase64(base64Data: string, originalName: string, folder: string): Promise<string> {
        const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
        const buffer = Buffer.from(cleanBase64, 'base64');

        const cleanFolder = path.basename(folder.trim().toLowerCase());
        const ext = path.extname(originalName) || '.bin';
        const uniqueName = `${randomUUID()}${ext}`;
        const key = `${cleanFolder}/${uniqueName}`;
        const contentType = StorageKeyHelper.getContentType(ext);

        const command = new PutObjectCommand({
            Bucket: this.bucket,
            Key: key,
            Body: buffer,
            ContentType: contentType
        });

        await this.client.send(command);
        return key;
    }

    async getFile(fileRef: string): Promise<StoredFileContent> {
        const key = StorageKeyHelper.extractStorageKey(fileRef, this.bucket, this.publicUrl);

        const response = await this.client.send(
            new GetObjectCommand({
                Bucket: this.bucket,
                Key: key
            })
        );

        if (!response.Body) {
            throw new Error(`El objeto ${key} no contiene cuerpo descargable en S3.`);
        }

        const bytes = await response.Body.transformToByteArray();
        const fileName = path.basename(key);
        const contentType = response.ContentType || StorageKeyHelper.getContentType(fileName);

        return {
            buffer: Buffer.from(bytes),
            contentType,
            fileName
        };
    }

    async delete(fileRef: string): Promise<void> {
        const key = StorageKeyHelper.tryExtractStorageKey(fileRef, this.bucket, this.publicUrl);
        if (!key) return;

        await this.client.send(
            new DeleteObjectCommand({
                Bucket: this.bucket,
                Key: key
            })
        );
    }

    async getSignedUrl(fileRef: string, expiresInSeconds: number = 3600): Promise<string> {
        const key = StorageKeyHelper.extractStorageKey(fileRef, this.bucket, this.publicUrl);

        const command = new GetObjectCommand({
            Bucket: this.bucket,
            Key: key
        });

        return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
    }
}

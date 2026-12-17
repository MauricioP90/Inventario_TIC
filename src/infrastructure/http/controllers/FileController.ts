import { Request, Response } from 'express';
import { IFileStorageService } from '../../../domain/services/IFileStorageService';
import { FileSecurityValidator } from '../../storage/FileSecurityValidator';

export class FileController {
    constructor(private readonly fileStorage: IFileStorageService) {}

    /**
     * @swagger
     * /api/files/upload:
     *   post:
     *     summary: Subir archivo soporte en Base64 con validación de tamaño y firma binaria (Magic Bytes)
     *     tags: [Archivos y Documentos]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [base64, fileName]
     *             properties:
     *               base64:
     *                 type: string
     *                 description: Contenido en Base64 (máximo 10 MB binarios)
     *               fileName:
     *                 type: string
     *                 example: 'acta_comodato.pdf'
     *               folder:
     *                 type: string
     *                 enum: [facturas, actas, soportes, evidencias, mantenimientos]
     *                 default: facturas
     *     responses:
     *       201:
     *         description: Archivo validado y almacenado exitosamente (retorna referencia lógica canónica)
     *       400:
     *         description: Tamaño superior a 10 MB, carpeta no permitida o Magic Bytes inválidos
     *       401:
     *         description: No autorizado
     *       403:
     *         description: Rol sin permisos de carga
     */
    async upload(req: Request, res: Response) {
        try {
            const { base64, fileName, folder = 'facturas' } = req.body;

            const validated = FileSecurityValidator.validateBase64(base64, fileName, folder);

            const url = await this.fileStorage.uploadBase64(
                validated.buffer.toString('base64'),
                fileName,
                validated.sanitizedFolder
            );
            return res.status(201).json({ url });
        } catch (error: any) {
            const isValidationError = error.message?.includes('requerido') ||
                error.message?.includes('permitida') ||
                error.message?.includes('supera el tamaño') ||
                error.message?.includes('firma binaria');

            return res.status(isValidationError ? 400 : 500).json({
                message: error.message || 'Error al guardar el archivo.'
            });
        }
    }

    /**
     * @swagger
     * /api/files/view:
     *   get:
     *     summary: Obtener documento o evidencia autenticada desde el almacenamiento activo (S3 / Garage / MinIO / Local)
     *     tags: [Archivos y Documentos]
     *     parameters:
     *       - in: query
     *         name: ref
     *         required: true
     *         schema:
     *           type: string
     *         description: Referencia lógica (<carpeta>/<archivo>) o URL histórica almacenada en BD
     *     responses:
     *       200:
     *         description: Contenido binario del archivo con cabeceras de seguridad
     *       400:
     *         description: Referencia inválida o carpeta no autorizada
     *       401:
     *         description: No autorizado
     *       404:
     *         description: Archivo no encontrado en el almacenamiento activo
     */
    async view(req: Request, res: Response) {
        try {
            const ref = typeof req.query.ref === 'string' ? req.query.ref.trim() : '';
            if (!ref) {
                return res.status(400).json({ message: 'El parámetro query "ref" es requerido.' });
            }

            const file = await this.fileStorage.getFile(ref);
            const safeName = file.fileName.replace(/["\r\n]/g, '_');

            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Content-Security-Policy', "default-src 'none'");
            res.setHeader('Cache-Control', 'private, max-age=300');
            res.setHeader('Content-Type', file.contentType);
            res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
            return res.status(200).send(file.buffer);
        } catch (error: any) {
            const msg = String(error?.message || '');
            const isNotFound = error?.code === 'ENOENT' ||
                error?.name === 'NoSuchKey' ||
                error?.Code === 'NoSuchKey' ||
                error?.$metadata?.httpStatusCode === 404;

            if (isNotFound) {
                return res.status(404).json({ message: 'Archivo no encontrado en el almacenamiento activo.' });
            }

            const isValidationError = msg.includes('Referencia') ||
                msg.includes('Carpeta') ||
                msg.includes('Formato') ||
                msg.includes('Nombre de archivo') ||
                msg.includes('Path Traversal');

            return res.status(isValidationError ? 400 : 500).json({
                message: isValidationError ? msg : 'Error al recuperar el archivo desde almacenamiento.'
            });
        }
    }
}

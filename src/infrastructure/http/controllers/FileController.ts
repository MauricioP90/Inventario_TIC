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
     *         description: Archivo validado y almacenado exitosamente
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
}

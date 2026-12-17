import { Router } from 'express';
import { requireRoles } from '../middleware/RoleMiddleware';
import { FileController } from '../controllers/FileController';
import { StorageAdapterFactory } from '../../storage/StorageAdapterFactory';

const fileRouter = Router();

// Instanciar el adaptador mediante Factory según la variable de entorno
const storageAdapter = StorageAdapterFactory.getAdapter();
const fileController = new FileController(storageAdapter);

/**
 * @swagger
 * /api/files/upload:
 *   post:
 *     summary: Subir un archivo en formato Base64
 *     tags: [Archivos]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               base64:
 *                 type: string
 *                 description: Contenido del archivo en Base64
 *               fileName:
 *                 type: string
 *                 description: Nombre original del archivo (ej factura.pdf)
 *               folder:
 *                 type: string
 *                 description: Carpeta destino (opcional, por defecto facturas)
 *     responses:
 *       201:
 *         description: Archivo guardado, devuelve su referencia canónica
 */
fileRouter.post('/upload', requireRoles('admin', 'coordinador', 'tecnico', 'auxiliar_inventario'), (req, res) => fileController.upload(req, res));

/**
 * @swagger
 * /api/files/view:
 *   get:
 *     summary: Descargar o visualizar de forma autenticada un soporte o factura
 *     tags: [Archivos]
 *     parameters:
 *       - in: query
 *         name: ref
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Contenido binario del archivo
 */
fileRouter.get('/view', requireRoles('admin', 'coordinador', 'tecnico', 'auxiliar_inventario', 'consultor'), (req, res) => fileController.view(req, res));

export { fileRouter };

export interface StoredFileContent {
    buffer: Buffer;
    contentType: string;
    fileName: string;
}

// Puerto de dominio — define el contrato sin importar la tecnología de almacenamiento
export interface IFileStorageService {
    /**
     * Guarda un archivo a partir de su contenido en Base64.
     * @param base64Data Contenido del archivo en Base64 (sin el prefijo data:...)
     * @param originalName Nombre original del archivo (ej: "factura.pdf")
     * @param folder Carpeta lógica donde se guardará (ej: "facturas")
     * @returns Referencia lógica canónica del archivo guardado (ej: "facturas/<uuid>.pdf")
     */
    uploadBase64(base64Data: string, originalName: string, folder: string): Promise<string>;

    /**
     * Lee el contenido binario de un archivo por su clave lógica o URL histórica.
     */
    getFile(fileRef: string): Promise<StoredFileContent>;

    /**
     * Elimina un archivo por su clave lógica o URL histórica.
     */
    delete(fileRef: string): Promise<void>;

    /**
     * Genera una URL temporal firmada para acceso seguro a un archivo.
     */
    getSignedUrl?(fileRef: string, expiresInSeconds?: number): Promise<string>;
}

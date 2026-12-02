import { randomUUID } from 'node:crypto';
import type { Activo } from './Activo';
import type { Location } from './Location';
import type { Responsible } from './Responsible';
import type { SIMCard } from './SIMCard';

export enum MovementStatus {
    PENDING = 'PENDING',
    EN_TRANSIT = 'EN_TRANSIT',
    RECEIVED = 'RECEIVED',
    CANCELLED = 'CANCELLED'
}

export enum MovementType {
    // Activos
    REGIONAL_TRANSFER = 'TRASLADO_REGIONAL',
    OFFICE_ASSIGNMENT = 'ASIGNACION_OFICINA',
    LOAN_OUT = 'SALIDA_PRESTAMO',
    SUPPORT_RETURN = 'RETORNO_SOPORTE',
    PROVIDER_WARRANTY = 'ENVIO_PROVEEDOR',
    PROVIDER_RETURN = 'RETORNO_PROVEEDOR',
    DISPOSAL = 'BAJA_ACTIVO',
    THEFT_LOSS = 'HURTO_PERDIDA',
    RETURN_BY_REJECTION = 'RETORNO_POR_RECHAZO',
    INGRESO_MANTENIMIENTO = 'INGRESO_MANTENIMIENTO',
    SALIDA_MANTENIMIENTO = 'SALIDA_MANTENIMIENTO',
    AREA_TRANSFER = 'TRASLADO_AREA',
    // SIM Cards
    SIM_ASSIGNMENT = 'SIM_ASIGNACION',
    SIM_CHANGE = 'SIM_CAMBIO',
    SIM_REMOVAL = 'SIM_RETIRO',
    SIM_FULL_REMOVAL = 'SIM_RETIRO_TOTAL',
    SIM_TRANSFER = 'SIM_TRASLADO'
}

export type MovementTypeValue = MovementType | `${MovementType}`;

export interface MovementProps {
    id?: string;
    parentMovementId?: string;
    type: MovementTypeValue;
    originLocationId: string;
    destinationLocationId: string;
    destinationAreaId?: string; // Solo para TRASLADO_AREA: área destino dentro de la misma sede
    responsibleId: string;
    receiverId?: string;
    status: MovementStatus;
    activoIds: string[];
    simCardIds?: string[];
    notes?: string;
    evidenceUrl?: string;      // Guía / soporte de despacho
    documentUrl?: string;      // Comodato / acta de soporte (registro inicial)
    notificationUuid?: string; // UUID devuelto por el servicio de correo para auditoría
    receivedEvidenceUrl?: string;
    createdAt?: Date;
    shippedAt?: Date;
    receivedAt?: Date;
    magicLinkToken?: string;
    physicalReceiverName?: string;
    originLocation?: Location;
    destinationLocation?: Location;
    responsible?: Responsible;
    receiver?: Responsible;
    activos?: Activo[];
    simCards?: SIMCard[];
}

export class Movement {
    private props: MovementProps;

    constructor(props: MovementProps) {
        const isNew = !props.createdAt;
        this.props = {
            ...props,
            id: props.id || randomUUID(),
            status: props.status || MovementStatus.PENDING,
            createdAt: props.createdAt || new Date(),
            activoIds: props.activoIds || [],
            simCardIds: props.simCardIds || []
        };
        this.validar(isNew);
    }

    private validar(isNew: boolean) {
        if (!this.props.type) throw new Error('El tipo de movimiento es obligatorio');
        if (isNew && !Object.values(MovementType).includes(this.props.type as MovementType)) {
            throw new Error(`El tipo de movimiento "${this.props.type}" no es válido o fue retirado del catálogo.`);
        }
        if (!this.props.originLocationId) throw new Error('La sede de origen es obligatoria');
        if (!this.props.destinationLocationId) throw new Error('La sede de destino es obligatoria');

        const isAreaTransfer = this.props.type === 'TRASLADO_AREA';

        // Para traslado entre áreas la sede de origen y destino deben ser la misma
        if (isAreaTransfer && this.props.originLocationId !== this.props.destinationLocationId) {
            throw new Error('Un traslado entre áreas debe ocurrir dentro de la misma sede.');
        }
        if (isAreaTransfer && !this.props.destinationAreaId) {
            throw new Error('El área destino es obligatoria para un traslado entre áreas.');
        }

        const isLocalSIMMovement = [
            'SIM_ASIGNACION',
            'SIM_CAMBIO',
            'SIM_RETIRO',
            'SIM_RETIRO_TOTAL',
            'INGRESO_MANTENIMIENTO',
            'SALIDA_MANTENIMIENTO',
            'BAJA_ACTIVO',
            'HURTO_PERDIDA'
        ].includes(this.props.type);

        // Solo los traslados normales no pueden tener misma sede en origen/destino
        if (isNew && !isAreaTransfer && !isLocalSIMMovement && this.props.originLocationId === this.props.destinationLocationId) {
            throw new Error('La sede de origen y destino no pueden ser la misma (excepto en traslados de área).');
        }
        if (!this.props.responsibleId) throw new Error('El responsable es obligatorio');

        const hasActivos = this.props.activoIds && this.props.activoIds.length > 0;
        const hasSIMs = this.props.simCardIds && this.props.simCardIds.length > 0;
        if (!hasActivos && !hasSIMs) {
            throw new Error('Debe haber al menos un activo o una tarjeta SIM en el movimiento');
        }

        // Validación estricta de límites por formato de documento oficial
        if (isNew && this.props.activoIds && this.props.activoIds.length > 0) {
            if (this.props.type === 'HURTO_PERDIDA' && this.props.activoIds.length > 1) {
                throw new Error('El reporte de Hurto o Pérdida solo permite 1 activo por denuncio policial.');
            }

            const MAX_ACTIVOS_POR_ENVIO = 10;
            if (this.props.activoIds.length > MAX_ACTIVOS_POR_ENVIO) {
                throw new Error(`Un envío no puede superar el límite estricto de ${MAX_ACTIVOS_POR_ENVIO} activos para garantizar el formato de 1 sola página del Acta Oficial (GF-FO-29 / FOR-TIC-004). Por favor genere una remesa adicional.`);
            }
        }
    }

    get id(): string | undefined { return this.props.id; }
    get parentMovementId(): string | undefined { return this.props.parentMovementId; }
    get type(): MovementTypeValue { return this.props.type; }
    get originLocationId(): string { return this.props.originLocationId; }
    get destinationLocationId(): string { return this.props.destinationLocationId; }
    get responsibleId(): string { return this.props.responsibleId; }
    get receiverId(): string | undefined { return this.props.receiverId; }
    get receivedEvidenceUrl(): string | undefined { return this.props.receivedEvidenceUrl; }
    get status(): MovementStatus { return this.props.status; }
    get activoIds(): string[] { return this.props.activoIds; }
    get simCardIds(): string[] { return this.props.simCardIds || []; }
    get simCards(): SIMCard[] { return this.props.simCards || []; }
    get notes(): string | undefined { return this.props.notes; }
    get evidenceUrl(): string | undefined { return this.props.evidenceUrl; }
    get documentUrl(): string | undefined { return this.props.documentUrl; }
    get notificationUuid(): string | undefined { return this.props.notificationUuid; }
    get createdAt(): Date | undefined { return this.props.createdAt; }
    get shippedAt(): Date | undefined { return this.props.shippedAt; }
    get receivedAt(): Date | undefined { return this.props.receivedAt; }
    get magicLinkToken(): string | undefined { return this.props.magicLinkToken; }
    get physicalReceiverName(): string | undefined { return this.props.physicalReceiverName; }
    get destinationAreaId(): string | undefined { return this.props.destinationAreaId; }

    setNotificationUuid(uuid: string): void {
        this.props.notificationUuid = uuid;
    }


    public dispatch(evidenceUrl?: string, documentUrl?: string) {
        if (this.props.type === 'TRASLADO_AREA') {
            throw new Error('Los traslados entre áreas no requieren despacho. Se confirman directamente por magic link.');
        }
        if (this.props.type === 'HURTO_PERDIDA') {
            throw new Error('Los reportes de hurto o pérdida no requieren despacho logístico. Deben ser aprobados por un Administrador.');
        }
        if (this.props.status !== MovementStatus.PENDING) {
            throw new Error('Solo se pueden despachar movimientos pendientes');
        }
        this.props.status = MovementStatus.EN_TRANSIT;
        this.props.shippedAt = new Date();
        if (evidenceUrl) this.props.evidenceUrl = evidenceUrl;
        if (documentUrl) this.props.documentUrl = documentUrl;

        // Generar magic link token
        this.props.magicLinkToken = randomUUID();
    }

    public receive(receiverId: string | undefined, receivedEvidenceUrl: string, physicalReceiverName?: string) {
        const canReceiveFromPendingHurto = this.props.status === MovementStatus.PENDING && this.props.type === 'HURTO_PERDIDA';
        if (this.props.status !== MovementStatus.EN_TRANSIT && !canReceiveFromPendingHurto) {
            throw new Error('Solo se pueden recibir movimientos que estén en tránsito');
        }
        this.props.status = MovementStatus.RECEIVED;
        this.props.receivedAt = new Date();
        if (receiverId) this.props.receiverId = receiverId; // Solo se asigna si viene un ID válido
        if (receivedEvidenceUrl) this.props.receivedEvidenceUrl = receivedEvidenceUrl;
        this.props.physicalReceiverName = physicalReceiverName;
        
        // El token mágico se consume
        this.props.magicLinkToken = undefined;
    }

    /**
     * Valida si el enlace de recepción Magic Link ha caducado por superar el tiempo de vida permitido (TTL).
     * Por defecto: 7 días (168 horas).
     */
    public isMagicLinkExpired(ttlHours: number = 168): boolean {
        const referenceDate = this.props.shippedAt || this.props.createdAt;
        if (!referenceDate) {
            return false;
        }
        const maxAgeMs = ttlHours * 60 * 60 * 1000;
        const ageMs = Date.now() - new Date(referenceDate).getTime();
        return ageMs > maxAgeMs;
    }

    public cancel() {
        if (this.props.status === MovementStatus.RECEIVED) {
            throw new Error('No se puede cancelar un movimiento ya recibido');
        }
        this.props.status = MovementStatus.CANCELLED;
    }

    public appendNotes(text: string) {
        if (!text || !text.trim()) return;
        const current = this.props.notes ? `${this.props.notes}\n` : '';
        this.props.notes = `${current}${text.trim()}`;
    }

    public recordRejection(reason: string, isMagicLink: boolean = false) {
        this.cancel();
        const tag = isMagicLink ? '[NOVEDAD / RECHAZO - MAGIC LINK]' : '[NOVEDAD / RECHAZO]';
        this.appendNotes(`${tag} Motivo: ${reason.trim()}`);
    }

    public recordCancellation(reason: string, cancelledBy?: string) {
        this.cancel();
        const authorInfo = cancelledBy ? ` por ${cancelledBy}` : '';
        const timestamp = new Date().toLocaleString('es-CO');
        this.appendNotes(`[ANULADO${authorInfo} - ${timestamp}] Motivo: ${reason.trim()}`);
    }

    public changeDestinationLocation(locationId: string) {
        if (locationId === this.props.originLocationId) {
            throw new Error('La sede de destino no puede ser igual a la de origen');
        }
        this.props.destinationLocationId = locationId;
    }

    public updateDocuments(documentUrl?: string, receivedEvidenceUrl?: string) {
        if (documentUrl !== undefined) this.props.documentUrl = documentUrl;
        if (receivedEvidenceUrl !== undefined) this.props.receivedEvidenceUrl = receivedEvidenceUrl;
    }

    public toJSON() {
        return {
            ...this.props
        };
    }
}

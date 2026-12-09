import * as dotenv from "dotenv";
dotenv.config({ quiet: true });

import "reflect-metadata";
import * as path from "path";
import { DataSource } from "typeorm";
import { ActivoEntity } from "./infrastructure/persistence/typeorm/entities/ActivoEntity";
import { SIMCardEntity } from "./infrastructure/persistence/typeorm/entities/SIMCardEntity";
import { ResponsibleEntity } from "./infrastructure/persistence/typeorm/entities/ResponsibleEntity";
import { LocationEntity } from "./infrastructure/persistence/typeorm/entities/LocationEntity";
import { MovementEntity } from "./infrastructure/persistence/typeorm/entities/MovementEntity";
import { TipoActivoEntity } from "./infrastructure/persistence/typeorm/entities/TipoActivoEntity";
import { MaintenanceReportEntity } from "./infrastructure/persistence/typeorm/entities/MaintenanceReportEntity";
import { AreaEntity } from "./infrastructure/persistence/typeorm/entities/AreaEntity";
import { ActivoDocumentHistoryEntity } from "./infrastructure/persistence/typeorm/entities/ActivoDocumentHistoryEntity";
import { NotificationRecipientEntity } from "./infrastructure/persistence/typeorm/entities/NotificationRecipientEntity";
import { CargoEntity } from "./infrastructure/persistence/typeorm/entities/CargoEntity";
import { ModeloActivoEntity } from "./infrastructure/persistence/typeorm/entities/ModeloActivoEntity";
import { SoftwareAppEntity } from "./infrastructure/persistence/typeorm/entities/SoftwareAppEntity";
import { SoftwareVersionEntity } from "./infrastructure/persistence/typeorm/entities/SoftwareVersionEntity";
import { ActivoSoftwareHistoryEntity } from "./infrastructure/persistence/typeorm/entities/ActivoSoftwareHistoryEntity";
import { ActivoTelemetryLogEntity } from "./infrastructure/persistence/typeorm/entities/ActivoTelemetryLogEntity";
import { RolePermissionEntity } from "./infrastructure/database/entities/RolePermissionEntity";
import { TelemetryDeviceTokenEntity } from "./infrastructure/persistence/typeorm/entities/TelemetryDeviceTokenEntity";
import { TelemetryEnrollmentTicketEntity } from "./infrastructure/persistence/typeorm/entities/TelemetryEnrollmentTicketEntity";

if (process.env.NODE_ENV === "production" && (!process.env.DB_PASSWORD || process.env.DB_PASSWORD === "admin123")) {
    console.warn("⚠️ [SECURITY WARNING] La base de datos está configurada con credenciales por defecto o vacías en producción. Configure DB_PASSWORD en el archivo .env.");
}

export const AppDataSource = new DataSource({
    type: "postgres",
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT) || 5433,
    username: process.env.DB_USER || "admin",
    password: process.env.DB_PASSWORD || "admin123",
    database: process.env.DB_NAME || "inventario",
    ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
    synchronize: false,
    logging: process.env.DB_LOGGING === "true" ? true : (process.env.NODE_ENV === "production" ? false : ["error"]),
    entities: [
        ActivoEntity, 
        SIMCardEntity, 
        ResponsibleEntity, 
        LocationEntity, 
        MovementEntity, 
        TipoActivoEntity, 
        MaintenanceReportEntity, 
        AreaEntity,
        ActivoDocumentHistoryEntity,
        NotificationRecipientEntity,
        CargoEntity,
        ModeloActivoEntity,
        SoftwareAppEntity,
        SoftwareVersionEntity,
        ActivoSoftwareHistoryEntity,
        ActivoTelemetryLogEntity,
        RolePermissionEntity,
        TelemetryDeviceTokenEntity,
        TelemetryEnrollmentTicketEntity
    ],
    migrations: [
        path.join(
            __dirname,
            __filename.endsWith(".js")
                ? "infrastructure/persistence/typeorm/migrations/*.js"
                : "infrastructure/persistence/typeorm/migrations/*.ts"
        )
    ],
    subscribers: [],
});

import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateTelemetryDeviceAuthTables1783700000000 implements MigrationInterface {
    name = 'CreateTelemetryDeviceAuthTables1783700000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "telemetry_device_tokens" (
                "id" uuid PRIMARY KEY,
                "activo_id" uuid NOT NULL REFERENCES "activos"("id") ON DELETE CASCADE,
                "placa" varchar(64) NOT NULL,
                "token_prefix" varchar(24) NOT NULL,
                "token_hash" varchar(128) NOT NULL,
                "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
                "device_fingerprint" varchar(160),
                "issued_by" varchar(120),
                "issued_at" timestamptz NOT NULL DEFAULT NOW(),
                "last_used_at" timestamptz,
                "expires_at" timestamptz,
                "revoked_at" timestamptz,
                "revoked_by" varchar(120),
                "revoke_reason" varchar(255)
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_telemetry_device_tokens_activo" ON "telemetry_device_tokens"("activo_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_telemetry_device_tokens_status" ON "telemetry_device_tokens"("status")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "telemetry_enrollment_tickets" (
                "id" uuid PRIMARY KEY,
                "activo_id" uuid NOT NULL REFERENCES "activos"("id") ON DELETE CASCADE,
                "placa" varchar(64) NOT NULL,
                "code_hash" varchar(128) NOT NULL,
                "code_prefix" varchar(24) NOT NULL,
                "expires_at" timestamptz NOT NULL,
                "used_at" timestamptz,
                "used_by_fingerprint" varchar(160),
                "created_by" varchar(120),
                "created_at" timestamptz NOT NULL DEFAULT NOW()
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_telemetry_tickets_activo" ON "telemetry_enrollment_tickets"("activo_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_telemetry_tickets_expires" ON "telemetry_enrollment_tickets"("expires_at")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_telemetry_tickets_expires"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_telemetry_tickets_activo"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "telemetry_enrollment_tickets"`);

        await queryRunner.query(`DROP INDEX IF EXISTS "idx_telemetry_device_tokens_status"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_telemetry_device_tokens_activo"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "telemetry_device_tokens"`);
    }
}

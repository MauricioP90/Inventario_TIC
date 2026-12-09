import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTelemetryDeviceDiagnostics1783600000000 implements MigrationInterface {
    name = 'AddTelemetryDeviceDiagnostics1783600000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" ADD COLUMN IF NOT EXISTS "precision_metros" numeric(10, 2)`);
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" ADD COLUMN IF NOT EXISTS "gps_proveedor" character varying(30)`);
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" ADD COLUMN IF NOT EXISTS "bateria_nivel" integer`);
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" ADD COLUMN IF NOT EXISTS "bateria_cargando" boolean`);
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" ADD COLUMN IF NOT EXISTS "red_tipo" character varying(30)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" DROP COLUMN IF EXISTS "red_tipo"`);
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" DROP COLUMN IF EXISTS "bateria_cargando"`);
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" DROP COLUMN IF EXISTS "bateria_nivel"`);
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" DROP COLUMN IF EXISTS "gps_proveedor"`);
        await queryRunner.query(`ALTER TABLE "activo_telemetry_logs" DROP COLUMN IF EXISTS "precision_metros"`);
    }
}

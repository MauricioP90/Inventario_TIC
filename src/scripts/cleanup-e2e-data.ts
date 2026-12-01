import { AppDataSource } from '../data-source';

/**
 * ============================================================================
 * 🧹 Script Transaccional de Limpieza de Datos Sintéticos E2E (Solo Dev/QA)
 * ============================================================================
 *
 * ⚠️ REGLA CRÍTICA DE SEGURIDAD OPERATIVA:
 *   Este script ELIMINA registros de la base de datos conectada en `.env`.
 *   NUNCA debe ejecutarse en modo escritura (`--confirm`) sin validación y
 *   autorización explícita previa del usuario responsable del entorno.
 *
 * Protocolo obligatorio antes de confirmar cambios:
 *   1. Verificar `.env` (`NODE_ENV !== 'production'` y `DB_NAME` local/QA).
 *   2. Tomar respaldo previo (`pg_dump`) por seguridad operativa.
 *   3. Ejecutar sin `--confirm` (`pnpm run db:clean-e2e -- --dry-run`) y mostrar
 *      al usuario la tabla exacta de registros que serían eliminados.
 *   4. ÚNICAMENTE tras aprobación del usuario, ejecutar:
 *      `pnpm run db:clean-e2e -- --confirm`
 *
 * Qué elimina (patrones generados por `inventory-e2e`):
 *   - Activos sintéticos: placas `99xx-*` o prefijos `E2E|TEST|QA|TMP|SEC|SMOKE-*`
 *   - SIM Cards de prueba: `895799%`, `399%`, `30099%`, `31099%`, `E2E|TEST`
 *     (siempre excluyendo SIMs ligadas a activos reales `1528-*`)
 *   - Sedes `E2E-*`, responsables `E2E ...` / `*@flm.local` (excluyendo cualquier
 *     registro referenciado por datos reales, ej. sede `99 - PUERTO RICO`)
 *   - Movimientos, mantenimientos, logs de telemetría, historial documental,
 *     historial/versiones/apps de software `E2E*`, y tipos/modelos huérfanos
 *     exclusivos de pruebas (`E2E *`, `Escaner Optico XXXX`, `Zebra DS*`, `*E2E*`).
 *
 * Qué conserva intacto:
 *   - Activos reales (`1528-*`) y sus movimientos/mantenimientos/logs asociados
 *   - Sedes reales (96 sedes corporativas), responsables reales y SIMs reales
 *   - Tipos de activo y modelos en uso, `areas`, `cargos`, `role_permissions`
 *     y `telemetry_settings`.
 */

interface CleanupSummary {
    activoDocumentHistory: number;
    activoSoftwareHistory: number;
    activoTelemetryLogs: number;
    maintenanceReports: number;
    movementActivos: number;
    movementSimCards: number;
    movements: number;
    simCards: number;
    activos: number;
    softwareVersions: number;
    softwareApps: number;
    responsibleLocations: number;
    responsables: number;
    locationAreas: number;
    locations: number;
    modelosActivos: number;
    tipoActivos: number;
}

const E2E_ACTIVO_PREDICATE = `(placa ~ '^99[0-9]{2}-' OR placa ~* '^(E2E|TEST|QA|TMP|SEC|SMOKE)-')`;
const E2E_SIM_PREDICATE = `(
    (iccid LIKE '895799%' OR numero LIKE '399%' OR numero LIKE '30099%' OR numero LIKE '31099%' OR iccid ~* 'E2E|TEST')
    AND (activo_id IS NULL OR activo_id NOT IN (SELECT id FROM activos WHERE placa LIKE '1528-%'))
)`;
const E2E_LOCATION_PREDICATE = `(code ~* '^E2E-' OR nombre ~* '^E2E[[:space:]]')`;
const E2E_RESPONSABLE_PREDICATE = `(nombre ~* '^E2E[[:space:]]' OR email ~* '@flm\\.local$')`;
const E2E_SOFTWARE_APP_PREDICATE = `(nombre ~* '^E2E[[:space:]]')`;
const E2E_MODELO_PREDICATE = `(modelo ~* 'E2E' OR (marca = 'Zebra' AND modelo ~ '^DS[0-9]+-[0-9]{4}$'))`;
const E2E_TIPO_PREDICATE = `(nombre ~* '^E2E[[:space:]]|^Escaner Optico [0-9]{4}$')`;

async function main() {
    if (process.env.NODE_ENV === 'production') {
        console.error('❌ [Seguridad] Bloqueado: cleanup-e2e-data.ts NO puede ejecutarse cuando NODE_ENV=production.');
        process.exit(1);
    }

    const hasConfirmFlag = process.argv.includes('--confirm');
    const explicitDryRun = process.argv.includes('--dry-run');
    // Por seguridad, si no se pasa `--confirm` expresamente, opera en modo simulación (ROLLBACK).
    const dryRun = explicitDryRun || !hasConfirmFlag;
    await AppDataSource.initialize();

    const queryRunner = AppDataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
        // Guardar IDs objetivo en tablas temporales de la transacción para borrado consistente
        await queryRunner.query(`CREATE TEMP TABLE _e2e_activos ON COMMIT DROP AS SELECT id FROM activos WHERE ${E2E_ACTIVO_PREDICATE}`);
        await queryRunner.query(`CREATE TEMP TABLE _e2e_sims ON COMMIT DROP AS SELECT id FROM sim_cards WHERE ${E2E_SIM_PREDICATE}`);
        await queryRunner.query(`
            CREATE TEMP TABLE _e2e_locs ON COMMIT DROP AS
            SELECT id FROM locations l
            WHERE ${E2E_LOCATION_PREDICATE}
              AND NOT EXISTS (SELECT 1 FROM activos a WHERE a.location_id = l.id AND a.id NOT IN (SELECT id FROM _e2e_activos))
              AND NOT EXISTS (SELECT 1 FROM sim_cards s WHERE s.location_id = l.id AND s.id NOT IN (SELECT id FROM _e2e_sims))
        `);
        await queryRunner.query(`
            CREATE TEMP TABLE _e2e_resps ON COMMIT DROP AS
            SELECT id FROM responsables r
            WHERE ${E2E_RESPONSABLE_PREDICATE}
              AND NOT EXISTS (SELECT 1 FROM activos a WHERE a.responsible_id = r.id AND a.id NOT IN (SELECT id FROM _e2e_activos))
        `);
        await queryRunner.query(`
            CREATE TEMP TABLE _e2e_movs ON COMMIT DROP AS
            SELECT DISTINCT m.id FROM movements m
            WHERE m.origin_location_id IN (SELECT id FROM _e2e_locs)
               OR m.destination_location_id IN (SELECT id FROM _e2e_locs)
               OR m.responsible_id IN (SELECT id FROM _e2e_resps)
               OR m.receiver_id IN (SELECT id FROM _e2e_resps)
               OR EXISTS (SELECT 1 FROM movement_activos ma WHERE ma.movement_id = m.id AND ma.activo_id IN (SELECT id FROM _e2e_activos))
               OR EXISTS (SELECT 1 FROM movement_sim_cards ms WHERE ms.movement_id = m.id AND ms.sim_card_id IN (SELECT id FROM _e2e_sims))
        `);
        await queryRunner.query(`CREATE TEMP TABLE _e2e_sw_apps ON COMMIT DROP AS SELECT id FROM software_apps WHERE ${E2E_SOFTWARE_APP_PREDICATE}`);
        await queryRunner.query(`CREATE TEMP TABLE _e2e_sw_vers ON COMMIT DROP AS SELECT id FROM software_versions WHERE software_app_id IN (SELECT id FROM _e2e_sw_apps)`);

        const execDelete = async (sql: string): Promise<number> => {
            const res = await queryRunner.query(sql);
            return Array.isArray(res) && typeof res[1] === 'number' ? res[1] : 0;
        };

        const summary: CleanupSummary = {
            activoDocumentHistory: await execDelete(`DELETE FROM activo_document_history WHERE activo_id IN (SELECT id FROM _e2e_activos)`),
            activoSoftwareHistory: await execDelete(`DELETE FROM activo_software_history WHERE activo_id IN (SELECT id FROM _e2e_activos) OR software_version_id IN (SELECT id FROM _e2e_sw_vers)`),
            activoTelemetryLogs: await execDelete(`DELETE FROM activo_telemetry_logs WHERE activo_id IN (SELECT id FROM _e2e_activos)`),
            maintenanceReports: await execDelete(`DELETE FROM maintenance_reports WHERE activo_id IN (SELECT id FROM _e2e_activos)`),
            movementActivos: await execDelete(`DELETE FROM movement_activos WHERE movement_id IN (SELECT id FROM _e2e_movs) OR activo_id IN (SELECT id FROM _e2e_activos)`),
            movementSimCards: await execDelete(`DELETE FROM movement_sim_cards WHERE movement_id IN (SELECT id FROM _e2e_movs) OR sim_card_id IN (SELECT id FROM _e2e_sims)`),
            movements: await execDelete(`DELETE FROM movements WHERE id IN (SELECT id FROM _e2e_movs)`),
            simCards: await execDelete(`DELETE FROM sim_cards WHERE id IN (SELECT id FROM _e2e_sims)`),
            activos: await execDelete(`DELETE FROM activos WHERE id IN (SELECT id FROM _e2e_activos)`),
            softwareVersions: await execDelete(`DELETE FROM software_versions WHERE id IN (SELECT id FROM _e2e_sw_vers)`),
            softwareApps: await execDelete(`DELETE FROM software_apps WHERE id IN (SELECT id FROM _e2e_sw_apps)`),
            responsibleLocations: await execDelete(`DELETE FROM responsible_locations WHERE responsible_id IN (SELECT id FROM _e2e_resps) OR location_id IN (SELECT id FROM _e2e_locs)`),
            responsables: await execDelete(`DELETE FROM responsables WHERE id IN (SELECT id FROM _e2e_resps)`),
            locationAreas: await execDelete(`DELETE FROM location_areas WHERE location_id IN (SELECT id FROM _e2e_locs)`),
            locations: await execDelete(`DELETE FROM locations WHERE id IN (SELECT id FROM _e2e_locs)`),
            modelosActivos: await execDelete(`DELETE FROM modelos_activos WHERE ${E2E_MODELO_PREDICATE}`),
            tipoActivos: await execDelete(`DELETE FROM tipo_activos t WHERE ${E2E_TIPO_PREDICATE} AND NOT EXISTS (SELECT 1 FROM activos a WHERE a.tipo_activo_id = t.id) AND NOT EXISTS (SELECT 1 FROM modelos_activos m WHERE m.tipo_activo_id = t.id)`)
        };

        const remaining = await queryRunner.query(`
            SELECT
                (SELECT COUNT(*)::int FROM activos) AS activos,
                (SELECT COUNT(*)::int FROM sim_cards) AS sim_cards,
                (SELECT COUNT(*)::int FROM movements) AS movements,
                (SELECT COUNT(*)::int FROM locations) AS locations,
                (SELECT COUNT(*)::int FROM responsables) AS responsables,
                (SELECT COUNT(*)::int FROM tipo_activos) AS tipo_activos,
                (SELECT COUNT(*)::int FROM modelos_activos) AS modelos_activos,
                (SELECT COUNT(*)::int FROM maintenance_reports) AS maintenance_reports,
                (SELECT COUNT(*)::int FROM activo_telemetry_logs) AS activo_telemetry_logs
        `);

        if (dryRun) {
            await queryRunner.rollbackTransaction();
            console.log('🧪 [DRY-RUN / MODO SEGURO] Simulación completada (sin cambios persistidos en BD).');
            if (!hasConfirmFlag && !explicitDryRun) {
                console.log('⚠️  [SEGURIDAD] Este script NUNCA debe usarse sin validación previa del usuario.');
                console.log('    Para aplicar el borrado tras respaldo pg_dump y aprobación explícita, ejecute: pnpm run db:clean-e2e -- --confirm');
            }
            console.log('📋 Registros que se eliminarían:');
        } else {
            await queryRunner.commitTransaction();
            console.log('🧹 [CLEANUP] Limpieza de datos E2E confirmada en PostgreSQL. Registros eliminados:');
        }
        console.table(summary);
        console.log('📊 Totales restantes tras la limpieza:', remaining[0]);
    } catch (error) {
        await queryRunner.rollbackTransaction();
        console.error('❌ Error durante limpieza E2E (transacción revertida):', error);
        process.exitCode = 1;
    } finally {
        await queryRunner.release();
        await AppDataSource.destroy();
    }
}

main();

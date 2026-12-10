import { Router, Request, Response, NextFunction } from 'express';
import { AppDataSource } from '../../../data-source';
import { ActivoEntity } from '../../persistence/typeorm/entities/ActivoEntity';
import { LocationEntity } from '../../persistence/typeorm/entities/LocationEntity';
import { MovementEntity } from '../../persistence/typeorm/entities/MovementEntity';
import { ActivoTelemetryLogEntity } from '../../persistence/typeorm/entities/ActivoTelemetryLogEntity';
import { ResponsibleEntity } from '../../persistence/typeorm/entities/ResponsibleEntity';
import { TypeORMActivoRepository } from '../../persistence/typeorm/repositories/TypeORMActivoRepository';
import { TypeORMLocationRepository } from '../../persistence/typeorm/repositories/TypeORMLocationRepository';
import { TypeORMMovementRepository } from '../../persistence/typeorm/repositories/TypeORMMovementRepository';
import { TypeORMActivoTelemetryRepository } from '../../persistence/typeorm/repositories/TypeORMActivoTelemetryRepository';
import { TypeORMResponsibleRepository } from '../../persistence/typeorm/repositories/TypeORMResponsibleRepository';
import { RegisterDeviceHeartbeat } from '../../../application/use-cases/telemetry/RegisterDeviceHeartbeat';
import { GetActivoTelemetry } from '../../../application/use-cases/telemetry/GetActivoTelemetry';
import { VerifyTelemetryAdminAuth } from '../../../application/use-cases/telemetry/VerifyTelemetryAdminAuth';
import { passwordHasherAdapter } from '../../security/PasswordHasher';
import { ResolveTelemetryControversy } from '../../../application/use-cases/telemetry/ResolveTelemetryControversy';
import { SendUnauthorizedLocationAlertHandler } from '../../../application/handlers/SendUnauthorizedLocationAlertHandler';
import { InMemoryEventBus } from '../../events/InMemoryEventBus';
import { UnauthorizedLocationDetectedDomainEvent } from '../../../domain/events/UnauthorizedLocationDetectedDomainEvent';
import { EmailServiceFactory } from '../../services/EmailServiceFactory';
import { WasapiNotificationService } from '../../services/WasapiNotificationService';
import { TelemetryController } from '../controllers/TelemetryController';
import { TelemetryDeviceController } from '../controllers/TelemetryDeviceController';
import { TypeORMTelemetryDeviceRepository } from '../../persistence/typeorm/repositories/TypeORMTelemetryDeviceRepository';
import { IssueDeviceEnrollmentTicket } from '../../../application/use-cases/telemetry/IssueDeviceEnrollmentTicket';
import { RedeemDeviceEnrollmentTicket } from '../../../application/use-cases/telemetry/RedeemDeviceEnrollmentTicket';
import {
    ListActivoDeviceTokens,
    ListFleetDeviceTokens,
    RevokeDeviceToken
} from '../../../application/use-cases/telemetry/ManageDeviceTokens';
import { requireRoles, requirePermission, createDeviceOrKeycloakAuth } from '../middleware/RoleMiddleware';
import { adminAuthRateLimiter, deviceEnrollRateLimiter } from '../middleware/RateLimitMiddleware';

const telemetryRouter = Router();

const activoRepo = new TypeORMActivoRepository(AppDataSource.getRepository(ActivoEntity));
const locationRepo = new TypeORMLocationRepository(AppDataSource.getRepository(LocationEntity));
const movementRepo = new TypeORMMovementRepository(AppDataSource.getRepository(MovementEntity));
const telemetryRepo = new TypeORMActivoTelemetryRepository(AppDataSource.getRepository(ActivoTelemetryLogEntity));
const responsibleRepo = new TypeORMResponsibleRepository(AppDataSource.getRepository(ResponsibleEntity));

const emailService = EmailServiceFactory.create();
const whatsAppService = new WasapiNotificationService();
const eventBus = new InMemoryEventBus();

const unauthorizedLocationAlertHandler = new SendUnauthorizedLocationAlertHandler(
    emailService,
    telemetryRepo,
    whatsAppService,
    responsibleRepo
);
eventBus.subscribe<UnauthorizedLocationDetectedDomainEvent>(
    'UnauthorizedLocationDetected',
    (event) => unauthorizedLocationAlertHandler.handle(event)
);

const registerHeartbeatUC = new RegisterDeviceHeartbeat(
    activoRepo,
    locationRepo,
    movementRepo,
    telemetryRepo,
    eventBus
);
const getActivoTelemetryUC = new GetActivoTelemetry(telemetryRepo);
const verifyAdminAuthUC = new VerifyTelemetryAdminAuth(telemetryRepo, passwordHasherAdapter);
const resolveControversyUC = new ResolveTelemetryControversy(telemetryRepo);

const telemetryDeviceRepo = new TypeORMTelemetryDeviceRepository(AppDataSource);
const deviceOrKeycloakAuth = createDeviceOrKeycloakAuth(telemetryDeviceRepo);
const issueTicketUC = new IssueDeviceEnrollmentTicket(activoRepo, telemetryDeviceRepo);
const redeemTicketUC = new RedeemDeviceEnrollmentTicket(telemetryDeviceRepo);
const listActivoTokensUC = new ListActivoDeviceTokens(telemetryDeviceRepo);
const listFleetTokensUC = new ListFleetDeviceTokens(telemetryDeviceRepo);
const revokeTokenUC = new RevokeDeviceToken(telemetryDeviceRepo);

const controller = new TelemetryController(
    registerHeartbeatUC,
    getActivoTelemetryUC,
    emailService,
    whatsAppService,
    responsibleRepo,
    verifyAdminAuthUC,
    resolveControversyUC
);

const deviceController = new TelemetryDeviceController(
    issueTicketUC,
    redeemTicketUC,
    listActivoTokensUC,
    listFleetTokensUC,
    revokeTokenUC
);

telemetryRouter.post('/heartbeat', deviceOrKeycloakAuth, (req, res) => controller.registerHeartbeat(req, res));
telemetryRouter.post('/admin-auth', adminAuthRateLimiter, deviceOrKeycloakAuth, (req, res) => controller.verifyAdminAuth(req, res));
telemetryRouter.post('/test-alert', requirePermission('catalogs:access'), (req, res) => controller.sendTestAlert(req, res));
telemetryRouter.get('/overview', requireRoles('admin', 'coordinador', 'tecnico', 'consultor', 'auxiliar_inventario'), (req, res) => controller.getOverview(req, res));
telemetryRouter.get('/settings', requireRoles('admin', 'coordinador', 'tecnico', 'consultor', 'auxiliar_inventario'), (req, res) => controller.getSettings(req, res));
telemetryRouter.put('/settings', requirePermission('catalogs:access'), (req, res) => controller.updateSettings(req, res));
telemetryRouter.patch('/controversies/:id/resolve', requirePermission('catalogs:access'), (req, res) => controller.resolveControversy(req, res));
telemetryRouter.get('/activos/:activoId', requireRoles('admin', 'coordinador', 'tecnico', 'consultor', 'auxiliar_inventario'), (req, res) => controller.getActivoHistory(req, res));

// ADR-010 & ADR-011: Enrolamiento QR, desvinculación sincronizada y gestión de tokens individuales dtv1.
telemetryRouter.post('/devices/enroll', deviceEnrollRateLimiter, (req, res) => deviceController.redeemEnrollmentTicket(req, res));
telemetryRouter.post('/devices/unenroll', deviceOrKeycloakAuth, (req, res) => deviceController.unenrollDevice(req, res));
telemetryRouter.post('/devices/:activoId/enrollment-ticket', requirePermission('telemetry:enroll'), (req, res) => deviceController.issueEnrollmentTicket(req, res));
telemetryRouter.get('/devices/tokens', requireRoles('admin', 'coordinador', 'tecnico', 'consultor', 'auxiliar_inventario'), (req, res) => deviceController.listFleetTokens(req, res));
telemetryRouter.get('/devices/:activoId/tokens', requireRoles('admin', 'coordinador', 'tecnico', 'consultor', 'auxiliar_inventario'), (req, res) => deviceController.listActivoTokens(req, res));
telemetryRouter.post('/devices/tokens/:tokenId/revoke', requirePermission('telemetry:enroll'), (req, res) => deviceController.revokeToken(req, res));

export { telemetryRouter };


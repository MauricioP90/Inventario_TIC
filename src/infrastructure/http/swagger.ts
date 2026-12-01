import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import * as crypto from 'crypto';
import { Application, NextFunction, Request, Response } from 'express';
import { swaggerSchemas } from './swagger-schemas';
import { extractUserRoles, requirePermission } from './middleware/RoleMiddleware';
import { RolePermissionService } from '../security/RolePermissionService';

const SWAGGER_COOKIE_NAME = 'flm_docs_auth';
const TICKET_TTL_MS = 30 * 1000;
const COOKIE_TTL_MS = 15 * 60 * 1000;
const MAX_PENDING_TICKETS = 500;

interface SwaggerTicketRecord {
    username: string;
    roles: string[];
    expiresAt: number;
}

const pendingTickets = new Map<string, SwaggerTicketRecord>();

function getSwaggerSigningKey(): Buffer {
    const base = process.env.SESSION_SECRET || 'flm-swagger-dev-secret';
    return crypto.createHash('sha256').update(`${base}:swagger-docs-session`).digest();
}

export function issueSwaggerTicket(username: string, roles: string[]): string {
    const now = Date.now();
    for (const [key, rec] of pendingTickets.entries()) {
        if (now > rec.expiresAt) pendingTickets.delete(key);
    }
    if (pendingTickets.size >= MAX_PENDING_TICKETS) {
        const oldestKey = pendingTickets.keys().next().value;
        if (oldestKey) pendingTickets.delete(oldestKey);
    }

    const ticket = crypto.randomBytes(32).toString('hex');
    pendingTickets.set(ticket, {
        username,
        roles: [...roles],
        expiresAt: now + TICKET_TTL_MS
    });
    return ticket;
}

export function consumeSwaggerTicket(ticket: string): { username: string; roles: string[] } | null {
    if (!ticket || typeof ticket !== 'string' || !/^[a-f0-9]{64}$/i.test(ticket)) {
        return null;
    }
    const record = pendingTickets.get(ticket);
    pendingTickets.delete(ticket); // Single-use estricto
    if (!record || Date.now() > record.expiresAt) {
        return null;
    }
    return { username: record.username, roles: record.roles };
}

export function signSwaggerSessionToken(username: string, roles: string[], ttlMs: number = COOKIE_TTL_MS): string {
    const payload = Buffer.from(
        JSON.stringify({ u: username, r: roles, exp: Date.now() + ttlMs }),
        'utf8'
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', getSwaggerSigningKey()).update(payload).digest('base64url');
    return `${payload}.${sig}`;
}

export function verifySwaggerSessionToken(token: string): { username: string; roles: string[] } | null {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [payload, incomingSig] = token.split('.');
    if (!payload || !incomingSig) return null;

    const expectedSig = crypto.createHmac('sha256', getSwaggerSigningKey()).update(payload).digest('base64url');
    const a = Buffer.from(incomingSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
    }

    try {
        const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (!parsed?.exp || Date.now() > Number(parsed.exp) || !Array.isArray(parsed.r)) {
            return null;
        }
        return { username: String(parsed.u || 'swagger-user'), roles: parsed.r };
    } catch {
        return null;
    }
}

function readCookieValue(req: Request, name: string): string | null {
    const header = req.headers.cookie;
    if (!header) return null;
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0) continue;
        const k = part.slice(0, idx).trim();
        if (k === name) {
            return decodeURIComponent(part.slice(idx + 1).trim());
        }
    }
    return null;
}

function hasActiveSwaggerCookie(req: Request): boolean {
    const token = readCookieValue(req, SWAGGER_COOKIE_NAME);
    const session = token ? verifySwaggerSessionToken(token) : null;
    if (!session) return false;
    return RolePermissionService.getInstance().hasPermission(session.roles, 'swagger:access');
}

export const options: swaggerJsdoc.Options = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Inventory System API',
            version: '1.0.0',
            description: 'API para la gestión de inventario de activos y tarjetas SIM',
        },
        servers: [
            {
                url: '/',
                description: 'Servidor Actual (Mismo Origen / Proxy Nginx)',
            },
            {
                url: 'http://localhost:3000',
                description: 'Servidor Local Directo',
            },
        ],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                },
            },
            schemas: swaggerSchemas
        },
        security: [
            {
                bearerAuth: [],
            },
        ],
    },
    apis: [
        './src/index.ts',
        './src/infrastructure/http/controllers/*.ts',
        './src/infrastructure/http/routes/*.ts',
        './src/infrastructure/http/swagger-schemas.ts'
    ],
};

const swaggerSpec = swaggerJsdoc(options);

function requireSwaggerAccess(req: Request, res: Response, next: NextFunction) {
    res.setHeader('Cache-Control', 'no-store');

    const rawTicket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
    if (rawTicket) {
        const consumed = consumeSwaggerTicket(rawTicket);
        if (!consumed || !RolePermissionService.getInstance().hasPermission(consumed.roles, 'swagger:access')) {
            return res.status(403).json({
                message: 'Enlace de documentación inválido o expirado. Ábralo nuevamente desde Catálogos.'
            });
        }

        const signedToken = signSwaggerSessionToken(consumed.username, consumed.roles);
        res.cookie(SWAGGER_COOKIE_NAME, signedToken, {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: COOKIE_TTL_MS
        });

        const basePath = req.originalUrl.split('?')[0];
        const normalizedTarget = basePath.endsWith('/') || basePath.endsWith('.json') ? basePath : `${basePath}/`;
        return res.redirect(302, normalizedTarget);
    }

    if (hasActiveSwaggerCookie(req)) {
        return next();
    }

    return requirePermission('swagger:access')(req, res, next);
}

function ensureSwaggerTrailingSlash(req: Request, res: Response, next: NextFunction) {
    const cleanPath = req.originalUrl.split('?')[0];
    if (cleanPath === '/api/docs' || cleanPath === '/api-docs') {
        return res.redirect(302, `${cleanPath}/`);
    }
    next();
}

export const setupSwagger = (app: Application) => {
    const isProd = process.env.NODE_ENV === 'production';
    const uiOptions: swaggerUi.SwaggerUiOptions = {
        customSiteTitle: 'Cross Inventory API · Documentación',
        swaggerOptions: isProd
            ? { supportedSubmitMethods: [] }
            : { persistAuthorization: true }
    };

    // Emisión de ticket opaco de un solo uso (1 clic desde Catálogos con Bearer válido)
    app.post('/api/docs/session', requirePermission('swagger:access'), (req: Request, res: Response) => {
        res.setHeader('Cache-Control', 'no-store');
        const grantContent = (req as any).kauth?.grant?.access_token?.content;
        const username = String(grantContent?.preferred_username || grantContent?.email || 'swagger_user');
        const roles = extractUserRoles(req);
        const ticket = issueSwaggerTicket(username, roles);
        res.status(201).json({
            launchPath: `/api/docs?ticket=${ticket}`,
            expiresInSeconds: Math.round(TICKET_TTL_MS / 1000),
            readOnlyMode: isProd
        });
    });

    const serveSpecJson = (_req: Request, res: Response) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.send(swaggerSpec);
    };

    // Rutas principales bajo /api/ (proxiadas automáticamente por Nginx en producción) + alias legado /api-docs
    app.use('/api/docs', requireSwaggerAccess, ensureSwaggerTrailingSlash, swaggerUi.serve, swaggerUi.setup(swaggerSpec, uiOptions));
    app.get('/api/docs.json', requireSwaggerAccess, serveSpecJson);

    app.use('/api-docs', requireSwaggerAccess, ensureSwaggerTrailingSlash, swaggerUi.serve, swaggerUi.setup(swaggerSpec, uiOptions));
    app.get('/api-docs.json', requireSwaggerAccess, serveSpecJson);

    if (!isProd) {
        console.log('📖 Swagger UI available (RBAC swagger:access + 1-click session) at /api/docs and /api-docs');
    }
};

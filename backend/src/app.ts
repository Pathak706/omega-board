import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { config } from './config/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { requestLogger } from './middleware/requestLogger.js';

import { authRouter } from './modules/auth/auth.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { workspacesRouter } from './modules/workspaces/workspaces.routes.js';
import boardsRouter from './modules/boards/boards.routes.js';
import columnsRouter from './modules/columns/columns.routes.js';
import itemsRouter from './modules/items/items.routes.js';
import groupsRouter from './modules/groups/groups.routes.js';
import commentsRouter from './modules/comments/comments.routes.js';
import attachmentsRouter from './modules/attachments/attachments.routes.js';
import importRouter from './import/import.routes.js';
import migrationRouter from './migration/migration.routes.js';
import viewsRouter from './modules/views/views.routes.js';
import searchRouter from './modules/search/search.routes';
import permissionsRouter from './modules/permissions/permissions.routes';
import profileRouter from './modules/profile/profile.routes';
import settingsRouter from './modules/settings/settings.routes';
import adminRouter from './modules/admin/admin.routes';
import azureAdRouter from './modules/auth/azure-ad.routes.js';
import invitesRouter from './modules/invites/invites.routes.js';
import dashboardsRouter from './modules/dashboards/dashboards.routes.js';
import auditRouter from './modules/audit/audit.routes.js';
import syncRouter from './modules/sync/sync.routes.js';
import contactsRouter from './modules/contacts/contacts.routes.js';
import companiesRouter from './modules/companies/companies.routes.js';
import dealsRouter from './modules/deals/deals.routes.js';
import activitiesRouter from './modules/activities/activities.routes.js';
import productsRouter from './modules/products/products.routes.js';
import investmentsRouter from './modules/investments/investments.routes.js';
import serviceTasksRouter from './modules/service-tasks/service-tasks.routes.js';
import diaryScanRouter from './modules/diary-scan/diary-scan.routes.js';
import notificationsRouter from './modules/notifications/notifications.routes.js';
import automationsRouter from './modules/automations/automations.routes.js';
import formsRouter from './modules/forms/forms.routes.js';
import webhooksRouter from './modules/webhooks/webhooks.routes.js';
import emailRouter from './modules/email/email.routes.js';

const app: Express = express();

// Trust proxy for Heroku (required for rate limiting behind load balancer)
if (config.nodeEnv === 'production') {
  app.set('trust proxy', 1);
}

app.use(helmet({
  contentSecurityPolicy: config.nodeEnv === 'production' ? {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  } : false,
}));

app.use(cors({
  origin: config.corsOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
}));

// General rate limiter — default 1000 req/min
// IMPORTANT: Railway env vars RATE_LIMIT_MAX_REQUESTS and RATE_LIMIT_WINDOW_MS
// override these defaults. Set them to at least 1000 / 60000 for demo usage.
const limiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMaxRequests,
  message: { error: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health', // Don't rate limit health checks
});

// Limiter for auth endpoints - generous for SSO since Azure AD handles security
const authLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // 60 attempts per minute (generous for SSO)
  message: { error: 'Too many login attempts, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(limiter);

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());

if (config.nodeEnv === 'development') {
  app.use(requestLogger);
}

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv,
  });
});

// Auth & Users (with stricter rate limiting)
app.use('/api/v1/auth', authLimiter, authRouter);
app.use('/api/v1/auth/azure', authLimiter, azureAdRouter);
app.use('/api/v1/users', usersRouter);

// Workspaces
app.use('/api/v1/workspaces', workspacesRouter);

// Boards (Monday.com-style dynamic boards)
app.use('/api/v1/boards', boardsRouter);

// Columns (board column definitions)
app.use('/api/v1/columns', columnsRouter);

// Groups (item groups within boards)
app.use('/api/v1/groups', groupsRouter);

// Items (rows in boards)
app.use('/api/v1/items', itemsRouter);

// Comments
app.use('/api/v1/comments', commentsRouter);

// Attachments
app.use('/api/v1/attachments', attachmentsRouter);

// Serve uploaded files
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// Import (Monday.com data migration)
app.use('/api/v1/import', importRouter);

// Migration (file upload + parsing)
app.use('/api/migration', migrationRouter);

// Views (saved filters, sorts, views)
app.use('/api/v1/views', viewsRouter);

// Search
app.use('/api/v1/search', searchRouter);

// Forms (public + admin) — MUST be before permissionsRouter which has global auth on /api/v1
app.use('/api/v1/forms', formsRouter);

// Email (inbound webhook is public) — MUST be before permissionsRouter
app.use('/api/v1/email', emailRouter);

// Omega Sync (API key authenticated - must be before permissionsRouter)
app.use('/api/v1/sync', syncRouter);

// Permissions (workspace members, roles) — mounts at /api/v1 with authenticate middleware
app.use('/api/v1', permissionsRouter);

// User profile
app.use('/api/v1/me', profileRouter);

// Workspace settings
app.use('/api/v1/workspaces', settingsRouter);

// Admin management
app.use('/api/v1/admin', adminRouter);

// Audit logs
app.use('/api/v1/admin/audit', auditRouter);

// Invites (public routes for invite acceptance)
app.use('/api/v1/invites', invitesRouter);

// Dashboards
app.use('/api/v1/dashboards', dashboardsRouter);

// Notifications
app.use('/api/v1/notifications', notificationsRouter);

// Automations
app.use('/api/v1/automations', automationsRouter);

// Webhooks (outbound)
app.use('/api/v1/webhooks', webhooksRouter);

// CRM
app.use('/api/v1/contacts', contactsRouter);
app.use('/api/v1/companies', companiesRouter);
app.use('/api/v1/deals', dealsRouter);
app.use('/api/v1/activities', activitiesRouter);
app.use('/api/v1/products', productsRouter);
app.use('/api/v1/investments', investmentsRouter);
app.use('/api/v1/service-tasks', serviceTasksRouter);
app.use('/api/v1/diary-scan', diaryScanRouter);

// Serve frontend static files in production
if (config.nodeEnv === 'production') {
  const frontendPath = path.join(process.cwd(), 'frontend', 'dist');
  app.use(express.static(frontendPath));
  
  // Handle client-side routing - serve index.html for non-API routes
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(frontendPath, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

export { app };

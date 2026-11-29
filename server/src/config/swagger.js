import { timingSafeEqual } from 'node:crypto';
import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import swaggerUi from 'swagger-ui-express';
import { z } from 'zod';
import {
  adminAdjustBalanceSchema,
  adminCreateStockSchema,
  adminReauthSchema,
  adminToggleStockTradingSchema,
  adminUpdateSettingsSchema,
  adminUpdateStockSchema,
  adminUpdateUserRoleSchema,
  adminUpdateUserStatusSchema,
} from '../validators/admin.validator.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../validators/auth.validator.js';
import { estimateOrderSchema, placeOrderSchema } from '../validators/order.validator.js';
import { deactivateAccountSchema, updateProfileSchema } from '../validators/user.validator.js';
import { addWatchlistSchema } from '../validators/watchlist.validator.js';

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();

  registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });

  const errorEnvelopeSchema = z.object({
    success: z.literal(false),
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.array(z.object({ field: z.string().optional(), message: z.string() })).optional(),
    }),
    requestId: z.string().optional(),
  });

  const registerJson = (path, method, summary, bodySchema, status, secured = false) => {
    registry.registerPath({
      method,
      path,
      summary,
      security: secured ? [{ bearerAuth: [] }] : undefined,
      request: bodySchema
        ? { body: { content: { 'application/json': { schema: bodySchema } } } }
        : undefined,
      responses: {
        [status]: { description: 'Success' },
        400: {
          description: 'Validation error',
          content: { 'application/json': { schema: errorEnvelopeSchema } },
        },
        401: { description: 'Unauthenticated' },
      },
    });
  };

  registerJson('/api/v1/health', 'get', 'Liveness probe', null, 200);
  registerJson('/api/v1/ready', 'get', 'Readiness probe', null, 200);
  registerJson('/api/v1/auth/register', 'post', 'Register user', registerSchema, 201);
  registerJson('/api/v1/auth/login', 'post', 'Login', loginSchema, 200);
  registerJson('/api/v1/auth/refresh', 'post', 'Rotate refresh token', null, 200);
  registerJson('/api/v1/auth/logout', 'post', 'Logout current session', null, 204);
  registerJson('/api/v1/auth/logout-all', 'post', 'Revoke all user sessions', null, 204, true);
  registerJson(
    '/api/v1/auth/forgot-password',
    'post',
    'Request password reset',
    forgotPasswordSchema,
    202,
  );
  registerJson(
    '/api/v1/auth/reset-password',
    'post',
    'Complete password reset',
    resetPasswordSchema,
    200,
  );
  registerJson('/api/v1/auth/verify-email', 'post', 'Verify email token', verifyEmailSchema, 200);
  registerJson(
    '/api/v1/auth/change-password',
    'post',
    'Change password',
    changePasswordSchema,
    200,
    true,
  );
  registerJson('/api/v1/auth/sessions', 'get', 'List active sessions', null, 200, true);
  registerJson('/api/v1/auth/sessions/{id}', 'delete', 'Revoke session', null, 204, true);
  registerJson('/api/v1/users/me', 'get', 'Get current profile', null, 200, true);
  registerJson(
    '/api/v1/users/me',
    'patch',
    'Update current profile',
    updateProfileSchema,
    200,
    true,
  );
  registerJson(
    '/api/v1/users/me',
    'delete',
    'Deactivate account',
    deactivateAccountSchema,
    204,
    true,
  );
  registerJson('/api/v1/stocks', 'get', 'List/search stocks', null, 200, true);
  registerJson('/api/v1/stocks/{symbol}', 'get', 'Get stock quote and details', null, 200, true);
  registerJson(
    '/api/v1/stocks/{symbol}/history',
    'get',
    'Get historical OHLCV candles',
    null,
    200,
    true,
  );
  registerJson('/api/v1/stocks/{symbol}/profile', 'get', 'Get company profile', null, 200, true);
  registerJson('/api/v1/market/overview', 'get', 'Get market overview', null, 200, true);
  registerJson('/api/v1/market/trending', 'get', 'Get trending stocks', null, 200, true);
  registerJson('/api/v1/market/movers', 'get', 'Get top gainers or losers', null, 200, true);
  registerJson('/api/v1/market/status', 'get', 'Get market session status', null, 200, true);
  registerJson('/api/v1/watchlist', 'get', 'List own watchlist with quotes', null, 200, true);
  registerJson(
    '/api/v1/watchlist',
    'post',
    'Add symbol to watchlist (idempotent)',
    addWatchlistSchema,
    201,
    true,
  );
  registerJson(
    '/api/v1/watchlist/{symbol}',
    'delete',
    'Remove symbol from watchlist (idempotent)',
    null,
    204,
    true,
  );
  registerJson(
    '/api/v1/orders',
    'post',
    'Place market or limit order',
    placeOrderSchema,
    201,
    true,
  );
  registerJson('/api/v1/orders', 'get', 'List own orders', null, 200, true);
  registerJson(
    '/api/v1/orders/estimate',
    'post',
    'Pre-trade estimate',
    estimateOrderSchema,
    200,
    true,
  );
  registerJson('/api/v1/orders/{id}', 'get', 'Get own order by ID', null, 200, true);
  registerJson('/api/v1/orders/{id}', 'delete', 'Cancel own PENDING/OPEN order', null, 200, true);
  registerJson('/api/v1/portfolio/summary', 'get', 'Get portfolio summary', null, 200, true);
  registerJson('/api/v1/portfolio/holdings', 'get', 'Get portfolio holdings', null, 200, true);
  registerJson(
    '/api/v1/portfolio/allocation',
    'get',
    'Get portfolio allocation breakdown',
    null,
    200,
    true,
  );
  registerJson(
    '/api/v1/portfolio/performance',
    'get',
    'Get portfolio historical performance',
    null,
    200,
    true,
  );
  registerJson(
    '/api/v1/transactions',
    'get',
    'List immutable cash ledger transactions',
    null,
    200,
    true,
  );
  registerJson('/api/v1/trades', 'get', 'List immutable executed trades', null, 200, true);
  registerJson(
    '/api/v1/admin/reauth',
    'post',
    'Admin step-up re-authentication',
    adminReauthSchema,
    200,
    true,
  );
  registerJson('/api/v1/admin/stats', 'get', 'Admin platform statistics', null, 200, true);
  registerJson('/api/v1/admin/users', 'get', 'Admin search/list users', null, 200, true);
  registerJson('/api/v1/admin/users/{id}', 'get', 'Admin view user profile', null, 200, true);
  registerJson(
    '/api/v1/admin/users/{id}/status',
    'patch',
    'Admin suspend/reactivate user',
    adminUpdateUserStatusSchema,
    200,
    true,
  );
  registerJson(
    '/api/v1/admin/users/{id}/role',
    'patch',
    'Admin promote/demote user role (re-auth)',
    adminUpdateUserRoleSchema,
    200,
    true,
  );
  registerJson(
    '/api/v1/admin/users/{id}/revoke-sessions',
    'post',
    'Admin force-logout user sessions',
    null,
    204,
    true,
  );
  registerJson(
    '/api/v1/admin/users/{id}/portfolio',
    'get',
    'Admin read-only user portfolio view',
    null,
    200,
    true,
  );
  registerJson(
    '/api/v1/admin/users/{id}/orders',
    'get',
    'Admin read-only user orders view',
    null,
    200,
    true,
  );
  registerJson(
    '/api/v1/admin/users/{id}/adjust-balance',
    'post',
    'Admin virtual balance adjustment',
    adminAdjustBalanceSchema,
    200,
    true,
  );
  registerJson('/api/v1/admin/stocks', 'get', 'Admin list all stocks', null, 200, true);
  registerJson(
    '/api/v1/admin/stocks',
    'post',
    'Admin create stock symbol',
    adminCreateStockSchema,
    201,
    true,
  );
  registerJson(
    '/api/v1/admin/stocks/{symbol}',
    'patch',
    'Admin update stock metadata',
    adminUpdateStockSchema,
    200,
    true,
  );
  registerJson(
    '/api/v1/admin/stocks/{symbol}/trading',
    'patch',
    'Admin enable/disable stock trading',
    adminToggleStockTradingSchema,
    200,
    true,
  );
  registerJson('/api/v1/admin/orders', 'get', 'Admin monitor platform orders', null, 200, true);
  registerJson(
    '/api/v1/admin/audit-logs',
    'get',
    'Admin inspect immutable audit logs',
    null,
    200,
    true,
  );
  registerJson(
    '/api/v1/admin/suspicious',
    'get',
    'Admin suspicious activity flags',
    null,
    200,
    true,
  );
  registerJson('/api/v1/admin/settings', 'get', 'Admin get platform settings', null, 200, true);
  registerJson(
    '/api/v1/admin/settings',
    'patch',
    'Admin update platform settings (re-auth)',
    adminUpdateSettingsSchema,
    200,
    true,
  );

  const generator = new OpenApiGeneratorV31(registry.definitions);
  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'TradeX Paper-Trading API',
      version: '1.0.0',
      description: 'Educational paper-trading simulator API. No real funds or brokerage orders.',
    },
    servers: [{ url: '/' }],
  });
}

function basicAuthGuard(user, pass) {
  return function swaggerAuthMiddleware(req, res, next) {
    const authHeader = req.get('authorization') || '';
    if (!authHeader.startsWith('Basic ')) {
      res.setHeader('WWW-Authenticate', 'Basic realm="TradeX API Docs"');
      return res.status(401).end();
    }
    const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf8');
    const sep = decoded.indexOf(':');
    const u = sep >= 0 ? decoded.slice(0, sep) : '';
    const p = sep >= 0 ? decoded.slice(sep + 1) : '';
    const userMatch =
      u.length === user.length && timingSafeEqual(Buffer.from(u), Buffer.from(user));
    const passMatch =
      p.length === pass.length && timingSafeEqual(Buffer.from(p), Buffer.from(pass));
    if (!userMatch || !passMatch) {
      res.setHeader('WWW-Authenticate', 'Basic realm="TradeX API Docs"');
      return res.status(401).end();
    }
    return next();
  };
}

/**
 * Mounts OpenAPI 3.1 Swagger UI at `/api/docs` when enabled (disabled or Basic-Auth protected in production).
 * @param {import('express').Express} app
 * @param {object} env
 */
export function mountSwaggerDocs(app, env) {
  if (!env.SWAGGER_ENABLED) return;

  const spec = buildOpenApiDocument();
  const guards = [];
  if (env.NODE_ENV === 'production' && env.SWAGGER_AUTH_USER && env.SWAGGER_AUTH_PASS) {
    guards.push(basicAuthGuard(env.SWAGGER_AUTH_USER, env.SWAGGER_AUTH_PASS));
  }

  app.get('/api/docs.json', ...guards, (_req, res) => res.json(spec));
  app.use('/api/docs', ...guards, swaggerUi.serve, swaggerUi.setup(spec));
}

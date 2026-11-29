import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { buildCorsOptions } from './config/cors.js';
import { mountSwaggerDocs } from './config/swagger.js';
import { createErrorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFound.js';
import { createRateLimiters } from './middlewares/rateLimiters.js';
import { requestIdMiddleware } from './middlewares/requestId.js';
import {
  requireJsonContentTypeMiddleware,
  sanitizeInputMiddleware,
} from './middlewares/sanitizeInput.js';
import { createSystemController } from './controllers/system.controller.js';
import { createV1Router } from './routes/v1/index.js';
import { asyncHandler } from './utils/asyncHandler.js';
import { createRealtimeBus } from './realtime/realtimeBus.js';
import { auditService } from './services/audit.service.js';
import { createAdminService } from './services/admin.service.js';
import { createAuthService } from './services/auth.service.js';
import { createEmailService } from './services/email.service.js';
import { createMarketDataService } from './services/marketData.service.js';
import { createPortfolioService } from './services/portfolio.service.js';
import { createTradingService } from './services/trading.service.js';
import { createUserService } from './services/user.service.js';
import { createWatchlistService } from './services/watchlist.service.js';

/**
 * Builds the Express application with full security middleware stack and v1 routes.
 * @param {object} env - Validated startup environment config from `validateEnv`.
 * @param {{ rateLimitOverrides?: object, marketProvider?: object, marketServiceOptions?: object, realtime?: object }} [options]
 * @returns {import('express').Express}
 */
export function createApp(env, options = {}) {
  const app = express();
  app.locals.env = env;

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.use(requestIdMiddleware);
  app.use(
    helmet({
      frameguard: { action: 'deny' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      hsts:
        env.NODE_ENV === 'production'
          ? { maxAge: 31_536_000, includeSubDomains: true, preload: true }
          : false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(cors(buildCorsOptions(env.CORS_ORIGINS_LIST)));

  const rateLimitOverrides =
    env.NODE_ENV === 'development'
      ? { loginMax: 200, registerMax: 100, ...(options.rateLimitOverrides || {}) }
      : options.rateLimitOverrides;
  const rateLimiters = createRateLimiters(rateLimitOverrides);
  app.use(rateLimiters.globalLimiter);

  app.use(requireJsonContentTypeMiddleware);
  app.use(express.json({ limit: '10kb', strict: true }));
  app.use(cookieParser());
  app.use(sanitizeInputMiddleware);

  const systemController = createSystemController(env);
  app.get('/health', systemController.health);
  app.get('/ready', asyncHandler(systemController.ready));

  const emailService = createEmailService(env);
  app.locals.emailService = emailService;

  const realtime = options.realtime || createRealtimeBus();
  app.locals.realtime = realtime;

  const authService = createAuthService({ env, auditService, emailService, realtime });
  const userService = createUserService({ env, auditService, realtime });
  const marketDataService = createMarketDataService({
    env,
    provider: options.marketProvider,
    ...(options.marketServiceOptions || {}),
  });
  app.locals.marketDataService = marketDataService;

  const watchlistService = createWatchlistService({ marketDataService });
  const portfolioService = createPortfolioService({ marketDataService });
  const tradingService = createTradingService({
    env,
    marketDataService,
    auditService,
    portfolioService,
    realtime,
  });
  const adminService = createAdminService({
    env,
    auditService,
    marketDataService,
    portfolioService,
    tradingService,
    realtime,
  });
  app.locals.tradingService = tradingService;
  app.locals.portfolioService = portfolioService;
  app.locals.adminService = adminService;

  app.use(
    '/api/v1',
    createV1Router({
      env,
      authService,
      userService,
      marketDataService,
      watchlistService,
      tradingService,
      portfolioService,
      adminService,
      rateLimiters,
    }),
  );

  mountSwaggerDocs(app, env);

  app.use(notFoundHandler);
  app.use(createErrorHandler(env));

  return app;
}

import { Router } from 'express';
import { createAdminController } from '../../controllers/admin.controller.js';
import { createAuthController } from '../../controllers/auth.controller.js';
import { createMarketController } from '../../controllers/market.controller.js';
import { createOrderController } from '../../controllers/order.controller.js';
import { createPortfolioController } from '../../controllers/portfolio.controller.js';
import { createSystemController } from '../../controllers/system.controller.js';
import { createUserController } from '../../controllers/user.controller.js';
import { createWatchlistController } from '../../controllers/watchlist.controller.js';
import { createAuthenticate } from '../../middlewares/authenticate.js';
import { createCsrfMiddleware } from '../../middlewares/csrf.js';
import { createAdminRoutes } from './admin.routes.js';
import { createAuthRoutes } from './auth.routes.js';
import { createTradeRoutes, createTransactionRoutes } from './ledger.routes.js';
import { createMarketRoutes, createStockRoutes } from './market.routes.js';
import { createOrderRoutes } from './order.routes.js';
import { createPortfolioRoutes } from './portfolio.routes.js';
import { createSystemRoutes } from './system.routes.js';
import { createUserRoutes } from './user.routes.js';
import { createWatchlistRoutes } from './watchlist.routes.js';

export function createV1Router({
  env,
  authService,
  userService,
  marketDataService,
  watchlistService,
  tradingService,
  portfolioService,
  adminService,
  rateLimiters,
}) {
  const router = Router();

  const authenticate = createAuthenticate(env);
  const csrfMiddleware = createCsrfMiddleware(env);

  const systemController = createSystemController(env);
  const authController = createAuthController({ authService, env });
  const userController = createUserController({ userService });
  const marketController = createMarketController({ marketDataService });
  const watchlistController = createWatchlistController({ watchlistService });
  const orderController = createOrderController({ tradingService });
  const portfolioController = createPortfolioController({ portfolioService });
  const adminController = createAdminController({ adminService });

  router.use('/', createSystemRoutes(systemController));
  router.use(
    '/auth',
    createAuthRoutes({ authController, authenticate, csrfMiddleware, rateLimiters }),
  );
  router.use('/users', createUserRoutes({ userController, authenticate, rateLimiters }));
  router.use('/stocks', createStockRoutes({ marketController, authenticate, rateLimiters }));
  router.use('/market', createMarketRoutes({ marketController, authenticate }));
  router.use('/watchlist', createWatchlistRoutes({ watchlistController, authenticate }));
  router.use('/orders', createOrderRoutes({ orderController, authenticate, rateLimiters }));
  router.use('/portfolio', createPortfolioRoutes({ portfolioController, authenticate }));
  router.use('/transactions', createTransactionRoutes({ portfolioController, authenticate }));
  router.use('/trades', createTradeRoutes({ portfolioController, authenticate }));
  router.use('/admin', createAdminRoutes({ adminController, authenticate, rateLimiters }));

  return router;
}

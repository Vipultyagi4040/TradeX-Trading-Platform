import { Router } from 'express';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  historyQuerySchema,
  listStocksQuerySchema,
  moversQuerySchema,
  symbolParamsSchema,
} from '../../validators/market.validator.js';

export function createStockRoutes({ marketController, authenticate, rateLimiters }) {
  const router = Router();

  router
    .route('/')
    .get(
      authenticate,
      rateLimiters.searchLimiter,
      validate({ query: listStocksQuerySchema }),
      asyncHandler(marketController.listStocks),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/:symbol')
    .get(
      authenticate,
      validate({ params: symbolParamsSchema }),
      asyncHandler(marketController.getStockDetails),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/:symbol/history')
    .get(
      authenticate,
      validate({ params: symbolParamsSchema, query: historyQuerySchema }),
      asyncHandler(marketController.getHistory),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/:symbol/profile')
    .get(
      authenticate,
      validate({ params: symbolParamsSchema }),
      asyncHandler(marketController.getCompanyProfile),
    )
    .all(methodNotAllowed(['GET']));

  return router;
}

export function createMarketRoutes({ marketController, authenticate }) {
  const router = Router();

  router
    .route('/overview')
    .get(authenticate, asyncHandler(marketController.getOverview))
    .all(methodNotAllowed(['GET']));

  router
    .route('/trending')
    .get(authenticate, asyncHandler(marketController.getTrending))
    .all(methodNotAllowed(['GET']));

  router
    .route('/movers')
    .get(
      authenticate,
      validate({ query: moversQuerySchema }),
      asyncHandler(marketController.getMovers),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/status')
    .get(authenticate, asyncHandler(marketController.getMarketStatus))
    .all(methodNotAllowed(['GET']));

  return router;
}

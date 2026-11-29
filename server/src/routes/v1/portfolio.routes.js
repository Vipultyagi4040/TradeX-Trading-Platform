import { Router } from 'express';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { portfolioPerformanceQuerySchema } from '../../validators/portfolio.validator.js';

export function createPortfolioRoutes({ portfolioController, authenticate }) {
  const router = Router();

  router
    .route('/summary')
    .get(authenticate, asyncHandler(portfolioController.getSummary))
    .all(methodNotAllowed(['GET']));

  router
    .route('/holdings')
    .get(authenticate, asyncHandler(portfolioController.getHoldings))
    .all(methodNotAllowed(['GET']));

  router
    .route('/allocation')
    .get(authenticate, asyncHandler(portfolioController.getAllocation))
    .all(methodNotAllowed(['GET']));

  router
    .route('/performance')
    .get(
      authenticate,
      validate({ query: portfolioPerformanceQuerySchema }),
      asyncHandler(portfolioController.getPerformance),
    )
    .all(methodNotAllowed(['GET']));

  return router;
}

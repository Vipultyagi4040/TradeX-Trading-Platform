import { Router } from 'express';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  listTradesQuerySchema,
  listTransactionsQuerySchema,
} from '../../validators/portfolio.validator.js';

export function createTransactionRoutes({ portfolioController, authenticate }) {
  const router = Router();

  router
    .route('/')
    .get(
      authenticate,
      validate({ query: listTransactionsQuerySchema }),
      asyncHandler(portfolioController.listTransactions),
    )
    .all(methodNotAllowed(['GET']));

  return router;
}

export function createTradeRoutes({ portfolioController, authenticate }) {
  const router = Router();

  router
    .route('/')
    .get(
      authenticate,
      validate({ query: listTradesQuerySchema }),
      asyncHandler(portfolioController.listTrades),
    )
    .all(methodNotAllowed(['GET']));

  return router;
}

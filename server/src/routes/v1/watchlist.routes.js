import { Router } from 'express';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { symbolParamsSchema } from '../../validators/market.validator.js';
import { addWatchlistSchema } from '../../validators/watchlist.validator.js';

export function createWatchlistRoutes({ watchlistController, authenticate }) {
  const router = Router();

  router
    .route('/')
    .get(authenticate, asyncHandler(watchlistController.list))
    .post(
      authenticate,
      validate({ body: addWatchlistSchema }),
      asyncHandler(watchlistController.add),
    )
    .all(methodNotAllowed(['GET', 'POST']));

  router
    .route('/:symbol')
    .delete(
      authenticate,
      validate({ params: symbolParamsSchema }),
      asyncHandler(watchlistController.remove),
    )
    .all(methodNotAllowed(['DELETE']));

  return router;
}

import { Router } from 'express';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export function createSystemRoutes(systemController) {
  const router = Router();

  router
    .route('/health')
    .get(systemController.health)
    .all(methodNotAllowed(['GET']));
  router
    .route('/ready')
    .get(asyncHandler(systemController.ready))
    .all(methodNotAllowed(['GET']));

  return router;
}

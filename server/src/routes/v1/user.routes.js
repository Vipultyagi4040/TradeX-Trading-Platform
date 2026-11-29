import { Router } from 'express';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { deactivateAccountSchema, updateProfileSchema } from '../../validators/user.validator.js';

export function createUserRoutes({ userController, authenticate, rateLimiters }) {
  const router = Router();
  const verifyLimiter = rateLimiters?.passwordVerifyLimiter
    ? [rateLimiters.passwordVerifyLimiter]
    : [];

  router
    .route('/me')
    .get(authenticate, asyncHandler(userController.getMe))
    .patch(
      authenticate,
      validate({ body: updateProfileSchema }),
      asyncHandler(userController.updateMe),
    )
    .delete(
      authenticate,
      ...verifyLimiter,
      validate({ body: deactivateAccountSchema }),
      asyncHandler(userController.deactivateMe),
    )
    .all(methodNotAllowed(['GET', 'PATCH', 'DELETE']));

  return router;
}

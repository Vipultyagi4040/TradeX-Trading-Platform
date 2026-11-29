import { Router } from 'express';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sessionIdParamsSchema,
  verifyEmailSchema,
} from '../../validators/auth.validator.js';

export function createAuthRoutes({ authController, authenticate, csrfMiddleware, rateLimiters }) {
  const router = Router();
  const verifyLimiter = rateLimiters?.passwordVerifyLimiter
    ? [rateLimiters.passwordVerifyLimiter]
    : [];

  router
    .route('/register')
    .post(
      rateLimiters.registerLimiter,
      validate({ body: registerSchema }),
      asyncHandler(authController.register),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/login')
    .post(
      rateLimiters.loginLimiter,
      validate({ body: loginSchema }),
      asyncHandler(authController.login),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/refresh')
    .post(rateLimiters.refreshLimiter, csrfMiddleware, asyncHandler(authController.refresh))
    .all(methodNotAllowed(['POST']));

  router
    .route('/logout')
    .post(csrfMiddleware, asyncHandler(authController.logout))
    .all(methodNotAllowed(['POST']));

  router
    .route('/logout-all')
    .post(authenticate, asyncHandler(authController.logoutAll))
    .all(methodNotAllowed(['POST']));

  router
    .route('/forgot-password')
    .post(
      rateLimiters.forgotPasswordIpLimiter,
      validate({ body: forgotPasswordSchema }),
      rateLimiters.forgotPasswordEmailLimiter,
      asyncHandler(authController.forgotPassword),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/reset-password')
    .post(
      ...verifyLimiter,
      validate({ body: resetPasswordSchema }),
      asyncHandler(authController.resetPassword),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/verify-email')
    .post(
      ...verifyLimiter,
      validate({ body: verifyEmailSchema }),
      asyncHandler(authController.verifyEmail),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/change-password')
    .post(
      authenticate,
      ...verifyLimiter,
      validate({ body: changePasswordSchema }),
      asyncHandler(authController.changePassword),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/sessions')
    .get(authenticate, asyncHandler(authController.listSessions))
    .all(methodNotAllowed(['GET']));

  router
    .route('/sessions/:id')
    .delete(
      authenticate,
      validate({ params: sessionIdParamsSchema }),
      asyncHandler(authController.revokeSession),
    )
    .all(methodNotAllowed(['DELETE']));

  return router;
}

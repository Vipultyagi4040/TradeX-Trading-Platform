import { Router } from 'express';
import { ROLES } from '../../constants/roles.js';
import { authorize } from '../../middlewares/authorize.js';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  adminAdjustBalanceSchema,
  adminCreateStockSchema,
  adminListAuditLogsQuerySchema,
  adminListOrdersQuerySchema,
  adminListStocksQuerySchema,
  adminListUsersQuerySchema,
  adminReauthSchema,
  adminSymbolParamsSchema,
  adminToggleStockTradingSchema,
  adminUpdateSettingsSchema,
  adminUpdateStockSchema,
  adminUpdateUserRoleSchema,
  adminUpdateUserStatusSchema,
  adminUserIdParamsSchema,
} from '../../validators/admin.validator.js';
import { listOrdersQuerySchema } from '../../validators/order.validator.js';

export function createAdminRoutes({ adminController, authenticate, rateLimiters }) {
  const router = Router();
  const guard = [authenticate, authorize(ROLES.ADMIN), rateLimiters.adminLimiter];
  const verifyLimiter = rateLimiters?.passwordVerifyLimiter
    ? [rateLimiters.passwordVerifyLimiter]
    : [];

  router
    .route('/reauth')
    .post(
      ...guard,
      ...verifyLimiter,
      validate({ body: adminReauthSchema }),
      asyncHandler(adminController.reauthenticate),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/stats')
    .get(...guard, asyncHandler(adminController.getStats))
    .all(methodNotAllowed(['GET']));

  router
    .route('/users')
    .get(
      ...guard,
      validate({ query: adminListUsersQuerySchema }),
      asyncHandler(adminController.listUsers),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/users/:id')
    .get(
      ...guard,
      validate({ params: adminUserIdParamsSchema }),
      asyncHandler(adminController.getUserDetail),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/users/:id/status')
    .patch(
      ...guard,
      validate({ params: adminUserIdParamsSchema, body: adminUpdateUserStatusSchema }),
      asyncHandler(adminController.updateUserStatus),
    )
    .all(methodNotAllowed(['PATCH']));

  router
    .route('/users/:id/role')
    .patch(
      ...guard,
      validate({ params: adminUserIdParamsSchema, body: adminUpdateUserRoleSchema }),
      asyncHandler(adminController.updateUserRole),
    )
    .all(methodNotAllowed(['PATCH']));

  router
    .route('/users/:id/revoke-sessions')
    .post(
      ...guard,
      validate({ params: adminUserIdParamsSchema }),
      asyncHandler(adminController.revokeUserSessions),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/users/:id/portfolio')
    .get(
      ...guard,
      validate({ params: adminUserIdParamsSchema }),
      asyncHandler(adminController.getUserPortfolio),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/users/:id/orders')
    .get(
      ...guard,
      validate({ params: adminUserIdParamsSchema, query: listOrdersQuerySchema }),
      asyncHandler(adminController.getUserOrders),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/users/:id/adjust-balance')
    .post(
      ...guard,
      validate({ params: adminUserIdParamsSchema, body: adminAdjustBalanceSchema }),
      asyncHandler(adminController.adjustUserBalance),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/stocks')
    .get(
      ...guard,
      validate({ query: adminListStocksQuerySchema }),
      asyncHandler(adminController.listStocks),
    )
    .post(
      ...guard,
      validate({ body: adminCreateStockSchema }),
      asyncHandler(adminController.createStock),
    )
    .all(methodNotAllowed(['GET', 'POST']));

  router
    .route('/stocks/:symbol')
    .patch(
      ...guard,
      validate({ params: adminSymbolParamsSchema, body: adminUpdateStockSchema }),
      asyncHandler(adminController.updateStock),
    )
    .all(methodNotAllowed(['PATCH']));

  router
    .route('/stocks/:symbol/trading')
    .patch(
      ...guard,
      validate({ params: adminSymbolParamsSchema, body: adminToggleStockTradingSchema }),
      asyncHandler(adminController.toggleStockTrading),
    )
    .all(methodNotAllowed(['PATCH']));

  router
    .route('/orders')
    .get(
      ...guard,
      validate({ query: adminListOrdersQuerySchema }),
      asyncHandler(adminController.listOrders),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/audit-logs')
    .get(
      ...guard,
      validate({ query: adminListAuditLogsQuerySchema }),
      asyncHandler(adminController.listAuditLogs),
    )
    .all(methodNotAllowed(['GET']));

  router
    .route('/suspicious')
    .get(...guard, asyncHandler(adminController.getSuspiciousActivity))
    .all(methodNotAllowed(['GET']));

  router
    .route('/settings')
    .get(...guard, asyncHandler(adminController.getSettings))
    .patch(
      ...guard,
      validate({ body: adminUpdateSettingsSchema }),
      asyncHandler(adminController.updateSettings),
    )
    .all(methodNotAllowed(['GET', 'PATCH']));

  return router;
}

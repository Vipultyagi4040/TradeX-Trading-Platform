import { Router } from 'express';
import { methodNotAllowed } from '../../middlewares/notFound.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  estimateOrderSchema,
  listOrdersQuerySchema,
  orderIdParamsSchema,
  placeOrderSchema,
} from '../../validators/order.validator.js';

export function createOrderRoutes({ orderController, authenticate, rateLimiters }) {
  const router = Router();

  router
    .route('/')
    .get(
      authenticate,
      validate({ query: listOrdersQuerySchema }),
      asyncHandler(orderController.listOrders),
    )
    .post(
      authenticate,
      rateLimiters.orderLimiter,
      validate({ body: placeOrderSchema }),
      asyncHandler(orderController.placeOrder),
    )
    .all(methodNotAllowed(['GET', 'POST']));

  router
    .route('/estimate')
    .post(
      authenticate,
      validate({ body: estimateOrderSchema }),
      asyncHandler(orderController.estimateOrder),
    )
    .all(methodNotAllowed(['POST']));

  router
    .route('/:id')
    .get(
      authenticate,
      validate({ params: orderIdParamsSchema }),
      asyncHandler(orderController.getOrder),
    )
    .delete(
      authenticate,
      validate({ params: orderIdParamsSchema }),
      asyncHandler(orderController.cancelOrder),
    )
    .all(methodNotAllowed(['GET', 'DELETE']));

  return router;
}

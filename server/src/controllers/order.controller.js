import { z } from 'zod';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';

const idempotencyKeySchema = z
  .string({ required_error: 'Idempotency-Key header is required' })
  .trim()
  .min(8, 'Idempotency-Key must be 8-64 characters')
  .max(64, 'Idempotency-Key must be 8-64 characters');

export function createOrderController({ tradingService }) {
  return {
    async placeOrder(req, res) {
      const keyResult = idempotencyKeySchema.safeParse(req.get('idempotency-key'));
      if (!keyResult.success) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          400,
          'Invalid or missing Idempotency-Key header',
          [{ field: 'Idempotency-Key', message: keyResult.error.issues[0]?.message || 'Required' }],
        );
      }

      const { order, idempotentReplay } = await tradingService.placeOrder({
        userId: req.auth.userId,
        role: req.auth.role,
        emailVerified: req.auth.emailVerified,
        allowAfterHoursSimulation: req.auth.afterHoursSimulation !== false,
        idempotencyKey: keyResult.data,
        input: req.body,
        context: {
          requestId: req.requestId,
          ip: req.ip,
          userAgent: req.get('user-agent') || '',
        },
      });

      return sendSuccess(res, idempotentReplay ? 200 : 201, { order });
    },

    async estimateOrder(req, res) {
      const estimate = await tradingService.estimateOrder({
        userId: req.auth.userId,
        allowAfterHoursSimulation: req.auth.afterHoursSimulation !== false,
        input: req.body,
      });
      return sendSuccess(res, 200, { estimate });
    },

    async listOrders(req, res) {
      const { orders, meta } = await tradingService.listOrders(req.auth.userId, req.query);
      return sendSuccess(res, 200, { orders }, meta);
    },

    async getOrder(req, res) {
      const order = await tradingService.getOrder(req.auth.userId, req.params.id);
      return sendSuccess(res, 200, { order });
    },

    async cancelOrder(req, res) {
      const order = await tradingService.cancelOrder(
        req.auth.userId,
        req.params.id,
        req.auth.role,
        {
          requestId: req.requestId,
          ip: req.ip,
          userAgent: req.get('user-agent') || '',
        },
      );
      return sendSuccess(res, 200, { order });
    },
  };
}

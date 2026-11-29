import { z } from 'zod';
import {
  ORDER_SIDE_VALUES,
  ORDER_STATUS_VALUES,
  ORDER_TYPE_VALUES,
  TIME_IN_FORCE,
  TIME_IN_FORCE_VALUES,
} from '../constants/orderStatus.js';
import { SYMBOL_PARAM_RE } from './market.validator.js';

const LIMIT_PRICE_RE = /^(?:\d+|\d+\.\d{1,4})$/;

const baseOrderFields = {
  symbol: z
    .string({ required_error: 'Symbol is required' })
    .trim()
    .regex(SYMBOL_PARAM_RE, 'Symbol must be 1-10 letters, dots, or hyphens')
    .transform((s) => s.toUpperCase()),
  side: z.enum(ORDER_SIDE_VALUES),
  type: z.enum(ORDER_TYPE_VALUES),
  quantity: z
    .number({
      required_error: 'Quantity is required',
      invalid_type_error: 'Quantity must be a whole integer',
    })
    .int('Quantity must be a whole integer')
    .min(1, 'Quantity must be at least 1')
    .max(1_000_000, 'Quantity must be at most 1,000,000'),
  limitPrice: z
    .string()
    .trim()
    .regex(LIMIT_PRICE_RE, 'limitPrice must be a positive decimal string with up to 4 decimals')
    .refine((v) => Number(v) > 0, 'limitPrice must be greater than 0')
    .optional(),
  timeInForce: z.enum(TIME_IN_FORCE_VALUES).default(TIME_IN_FORCE.DAY),
};

function refineOrderType(data, ctx) {
  if (data.type === 'LIMIT' && !data.limitPrice) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['limitPrice'],
      message: 'limitPrice is required for LIMIT orders',
    });
  }
  if (data.type === 'MARKET' && data.limitPrice !== undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['limitPrice'],
      message: 'limitPrice must not be provided for MARKET orders',
    });
  }
}

export const placeOrderSchema = z.object(baseOrderFields).strict().superRefine(refineOrderType);

export const estimateOrderSchema = z
  .object({
    symbol: baseOrderFields.symbol,
    side: baseOrderFields.side,
    type: baseOrderFields.type,
    quantity: baseOrderFields.quantity,
    limitPrice: baseOrderFields.limitPrice,
  })
  .strict()
  .superRefine(refineOrderType);

export const listOrdersQuerySchema = z
  .object({
    status: z.enum(ORDER_STATUS_VALUES).optional(),
    symbol: z
      .string()
      .trim()
      .regex(SYMBOL_PARAM_RE, 'Invalid symbol')
      .transform((s) => s.toUpperCase())
      .optional(),
    side: z.enum(ORDER_SIDE_VALUES).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const orderIdParamsSchema = z
  .object({
    id: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{24}$/, 'Invalid order ID'),
  })
  .strict();

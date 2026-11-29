import { z } from 'zod';
import { ORDER_SIDE_VALUES, TRANSACTION_TYPE_VALUES } from '../constants/orderStatus.js';
import { SYMBOL_PARAM_RE } from './market.validator.js';

export const PERFORMANCE_RANGES = Object.freeze(['1D', '1W', '1M', '3M', '6M', '1Y', 'ALL']);

export const portfolioPerformanceQuerySchema = z
  .object({
    range: z.enum(PERFORMANCE_RANGES).default('1M'),
  })
  .strict();

const TRANSACTION_FILTER_VALUES = Object.freeze([
  ...TRANSACTION_TYPE_VALUES,
  'DEPOSIT',
  'WITHDRAWAL',
]);

export const listTransactionsQuerySchema = z
  .object({
    type: z.enum(TRANSACTION_FILTER_VALUES).optional(),
    q: z.string().trim().min(1).max(60).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const listTradesQuerySchema = z
  .object({
    symbol: z
      .string()
      .trim()
      .regex(SYMBOL_PARAM_RE, 'Invalid symbol')
      .transform((s) => s.toUpperCase())
      .optional(),
    side: z.enum(ORDER_SIDE_VALUES).optional(),
    q: z.string().trim().min(1).max(40).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

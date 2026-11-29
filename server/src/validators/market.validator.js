import { z } from 'zod';

export const SYMBOL_PARAM_RE = /^[A-Za-z.-]{1,10}$/;

export const symbolParamsSchema = z
  .object({
    symbol: z
      .string({ required_error: 'Symbol is required' })
      .trim()
      .regex(SYMBOL_PARAM_RE, 'Symbol must be 1-10 letters, dots, or hyphens')
      .transform((s) => s.toUpperCase()),
  })
  .strict();

export const listStocksQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(50).optional(),
    sector: z.string().trim().min(1).max(60).optional(),
    exchange: z
      .string()
      .trim()
      .min(1)
      .max(30)
      .transform((s) => s.toUpperCase())
      .optional(),
    sort: z
      .enum([
        'symbol',
        '-symbol',
        'name',
        '-name',
        'lastQuote.changePercent',
        '-lastQuote.changePercent',
        'lastQuote.price',
        '-lastQuote.price',
      ])
      .optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const historyQuerySchema = z
  .object({
    range: z.enum(['1D', '1W', '1M', '3M', '6M', '1Y', '5Y']).default('1M'),
  })
  .strict();

export const moversQuerySchema = z
  .object({
    type: z.enum(['gainers', 'losers']).default('gainers'),
  })
  .strict();

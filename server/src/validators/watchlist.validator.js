import { z } from 'zod';
import { SYMBOL_PARAM_RE } from './market.validator.js';

export const addWatchlistSchema = z
  .object({
    symbol: z
      .string({ required_error: 'Symbol is required' })
      .trim()
      .regex(SYMBOL_PARAM_RE, 'Symbol must be 1-10 letters, dots, or hyphens')
      .transform((s) => s.toUpperCase()),
  })
  .strict();

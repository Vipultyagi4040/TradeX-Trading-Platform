import { z } from 'zod';
import { PRICE_SOURCE_VALUES } from '../../constants/orderStatus.js';

const DECIMAL_STR_RE = /^-?(?:\d+\.\d+|\d+)$/;

export const providerQuoteSchema = z
  .object({
    symbol: z.string().min(1).max(10),
    price: z.string().regex(DECIMAL_STR_RE),
    previousClose: z.string().regex(DECIMAL_STR_RE).nullable(),
    change: z.string().regex(DECIMAL_STR_RE).nullable(),
    changePercent: z.string().regex(DECIMAL_STR_RE).nullable(),
    open: z.string().regex(DECIMAL_STR_RE).nullable(),
    high: z.string().regex(DECIMAL_STR_RE).nullable(),
    low: z.string().regex(DECIMAL_STR_RE).nullable(),
    volume: z.number().int().nonnegative().nullable(),
    marketCap: z.string().regex(DECIMAL_STR_RE).nullable(),
    asOf: z.string().datetime(),
    source: z.enum(PRICE_SOURCE_VALUES),
  })
  .strict();

export const providerCandleSchema = z
  .object({
    time: z.string().datetime(),
    open: z.string().regex(DECIMAL_STR_RE),
    high: z.string().regex(DECIMAL_STR_RE),
    low: z.string().regex(DECIMAL_STR_RE),
    close: z.string().regex(DECIMAL_STR_RE),
    volume: z.number().int().nonnegative(),
  })
  .strict();

export const providerProfileSchema = z
  .object({
    symbol: z.string().min(1).max(10),
    name: z.string().min(1),
    exchange: z.string().nullable(),
    sector: z.string().nullable(),
    industry: z.string().nullable(),
    currency: z.string().default('USD'),
    marketCap: z.string().regex(DECIMAL_STR_RE).nullable(),
    description: z.string().nullable(),
    website: z.string().nullable(),
  })
  .strict();

export const providerMarketStatusSchema = z
  .object({
    isOpen: z.boolean(),
    session: z.enum(['OPEN', 'CLOSED']),
    timezone: z.string(),
    source: z.enum(PRICE_SOURCE_VALUES),
    asOf: z.string().datetime(),
  })
  .strict();

/**
 * Validates that a provider object implements the required MarketDataProvider interface.
 * @param {object} provider
 */
export function assertMarketProviderInterface(provider) {
  const requiredMethods = [
    'getQuote',
    'getQuotes',
    'getHistory',
    'getCompanyProfile',
    'getMarketStatus',
    'search',
  ];
  for (const method of requiredMethods) {
    if (typeof provider?.[method] !== 'function') {
      throw new TypeError(`MarketDataProvider must implement ${method}()`);
    }
  }
}

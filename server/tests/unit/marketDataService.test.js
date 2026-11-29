import { describe, expect, jest, test } from '@jest/globals';
import { PRICE_SOURCES } from '../../src/constants/orderStatus.js';
import { createMarketDataService } from '../../src/services/marketData.service.js';

describe('MarketDataService Unit Tests: Circuit Breaker, Rate Limiter, Coalescing & Staleness', () => {
  const mockStockRepo = {
    findBySymbol: async (sym) => ({ symbol: sym.toUpperCase(), isTradable: true, isActive: true }),
  };

  function makeValidQuote(symbol, price, asOf = new Date().toISOString()) {
    return {
      symbol: symbol.toUpperCase(),
      price,
      previousClose: price,
      change: '0.00',
      changePercent: '0.00',
      open: price,
      high: price,
      low: price,
      volume: 1000,
      marketCap: '1000000.00',
      asOf,
      source: PRICE_SOURCES.SIMULATED,
    };
  }

  test('token-bucket rate limiter throws rate-limit error when budget is exhausted', async () => {
    let now = 1000;
    const mockProvider = {
      getQuote: jest.fn(async (sym) => makeValidQuote(sym, '100.00', new Date(now).toISOString())),
      getQuotes: jest.fn(async () => []),
      getHistory: jest.fn(async () => []),
      getCompanyProfile: jest.fn(async () => ({})),
      getMarketStatus: jest.fn(async () => ({ isOpen: true })),
      search: jest.fn(async () => []),
    };

    const service = createMarketDataService({
      env: { MARKET_RATE_LIMIT_PER_MIN: 2 },
      provider: mockProvider,
      stockRepo: mockStockRepo,
      sleepFn: async () => {},
      nowFn: () => now,
    });

    // Request 1 and 2 succeed
    await service.getQuote('AAPL');
    await service.getQuote('MSFT');

    // Request 3 exceeds budget of 2 per min
    await expect(service.getQuote('GOOGL')).rejects.toMatchObject({
      httpStatus: 503,
      message: 'Market data provider is currently unavailable',
    });
  });

  test('circuit breaker trips to OPEN on 5 consecutive failures, cools down to HALF_OPEN, then resets to CLOSED on success', async () => {
    let now = 10_000;
    let shouldFail = true;

    const mockProvider = {
      getQuote: jest.fn(async (sym) => {
        if (shouldFail) {
          const err = new Error('Gateway Timeout');
          err.status = 504;
          throw err;
        }
        return makeValidQuote(sym, '150.00', new Date(now).toISOString());
      }),
      getQuotes: jest.fn(async () => []),
      getHistory: jest.fn(async () => []),
      getCompanyProfile: jest.fn(async () => ({})),
      getMarketStatus: jest.fn(async () => ({ isOpen: true })),
      search: jest.fn(async () => []),
    };

    const service = createMarketDataService({
      env: { MARKET_RATE_LIMIT_PER_MIN: 100 },
      provider: mockProvider,
      stockRepo: mockStockRepo,
      sleepFn: async () => {},
      nowFn: () => now,
      maxRetries: 0,
    });

    // 5 failures
    for (let i = 0; i < 5; i++) {
      await expect(service.getQuote('AAPL')).rejects.toThrow();
    }

    // Circuit should now be OPEN
    await expect(service.getQuote('AAPL')).rejects.toMatchObject({
      httpStatus: 503,
      message: 'Market data provider is currently unavailable',
    });

    // Advance past 30s cooldown -> enters HALF_OPEN
    now += 35_000;
    shouldFail = false;

    // Successful request in HALF_OPEN resets circuit to CLOSED
    const quote = await service.getQuote('AAPL');
    expect(quote.price).toBe('150.00');

    // Subsequent request succeeds normally
    const nextQuote = await service.getQuote('AAPL');
    expect(nextQuote.price).toBe('150.00');
  });

  test('falls back to cached quote labelled STALE when provider fails', async () => {
    let now = 10_000;
    let shouldFail = false;

    const mockProvider = {
      getQuote: jest.fn(async (sym) => {
        if (shouldFail) {
          const err = new Error('Network error');
          err.code = 'ECONNRESET';
          throw err;
        }
        return makeValidQuote(sym, '200.00', new Date(now).toISOString());
      }),
      getQuotes: jest.fn(async () => []),
      getHistory: jest.fn(async () => []),
      getCompanyProfile: jest.fn(async () => ({})),
      getMarketStatus: jest.fn(async () => ({ isOpen: true })),
      search: jest.fn(async () => []),
    };

    const service = createMarketDataService({
      env: { MARKET_RATE_LIMIT_PER_MIN: 100, STALE_QUOTE_SECONDS: 5 },
      provider: mockProvider,
      stockRepo: mockStockRepo,
      sleepFn: async () => {},
      nowFn: () => now,
      maxRetries: 0,
    });

    // Seed cache with fresh quote
    const fresh = await service.getQuote('MSFT');
    expect(fresh.price).toBe('200.00');
    expect(fresh.isStale).toBeFalsy();

    // Advance time past TTL (10s) and trigger provider failure
    now += 15_000;
    shouldFail = true;

    // Must return cached quote marked as STALE
    const staleQuote = await service.getQuote('MSFT');
    expect(staleQuote.price).toBe('200.00');
    expect(staleQuote.isStale).toBe(true);
    expect(staleQuote.source).toBe(PRICE_SOURCES.STALE);
  });

  test('coalesces concurrent requests for the same symbol into a single provider call', async () => {
    let callCount = 0;
    const mockProvider = {
      getQuote: jest.fn(async (sym) => {
        callCount++;
        await new Promise((resolve) => setTimeout(resolve, 30));
        return makeValidQuote(sym, '300.00');
      }),
      getQuotes: jest.fn(async () => []),
      getHistory: jest.fn(async () => []),
      getCompanyProfile: jest.fn(async () => ({})),
      getMarketStatus: jest.fn(async () => ({ isOpen: true })),
      search: jest.fn(async () => []),
    };

    const service = createMarketDataService({
      env: { MARKET_RATE_LIMIT_PER_MIN: 100 },
      provider: mockProvider,
      stockRepo: mockStockRepo,
      sleepFn: async () => {},
    });

    const [q1, q2, q3] = await Promise.all([
      service.getQuote('NVDA'),
      service.getQuote('NVDA'),
      service.getQuote('NVDA'),
    ]);

    expect(q1.price).toBe('300.00');
    expect(q2.price).toBe('300.00');
    expect(q3.price).toBe('300.00');
    expect(callCount).toBe(1);
  });
});

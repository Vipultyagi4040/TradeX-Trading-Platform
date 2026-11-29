import { PRICE_SOURCES } from '../../src/constants/orderStatus.js';
import { assertMarketProviderInterface } from '../../src/providers/market/MarketDataProvider.interface.js';
import { MockProvider } from '../../src/providers/market/MockProvider.js';
import { createMarketDataService } from '../../src/services/marketData.service.js';
import { buildTestEnv } from '../setup/testEnv.js';

const emptyStockRepo = {
  findBySymbol: async () => null,
};

describe('Phase 5: MockProvider & MarketDataService Resilience', () => {
  test('MockProvider produces deterministic SIMULATED quotes, history, profile, and market hours', async () => {
    // 2026-11-25 15:00:00Z = Wednesday 10:00 America/New_York (market OPEN)
    const openMs = Date.parse('2026-11-25T15:00:00.000Z');
    const p1 = new MockProvider({ nowFn: () => openMs });
    const p2 = new MockProvider({ nowFn: () => openMs });

    const q1 = await p1.getQuote('AAPL');
    const q2 = await p2.getQuote('AAPL');
    expect(q1).toEqual(q2);
    expect(q1.source).toBe(PRICE_SOURCES.SIMULATED);
    expect(q1.price).toMatch(/^\d+\.\d{4}$/);
    expect(q1.asOf).toBe('2026-11-25T15:00:00.000Z');

    const statusOpen = await p1.getMarketStatus();
    expect(statusOpen.isOpen).toBe(true);
    expect(statusOpen.session).toBe('OPEN');

    // Saturday = market CLOSED
    const closedMs = Date.parse('2026-11-28T15:00:00.000Z');
    const pClosed = new MockProvider({ nowFn: () => closedMs });
    expect((await pClosed.getMarketStatus()).isOpen).toBe(false);

    const candles = await p1.getHistory('MSFT', '1D');
    expect(candles).toHaveLength(39);
    expect(candles[0].open).toMatch(/^\d+\.\d{4}$/);

    const profile = await p1.getCompanyProfile('NVDA');
    expect(profile.symbol).toBe('NVDA');

    const searchHits = await p1.search('aa');
    expect(searchHits.some((h) => h.symbol === 'AAPL')).toBe(true);
  });

  test('assertMarketProviderInterface rejects incomplete providers', () => {
    expect(() => assertMarketProviderInterface({})).toThrow(/must implement/);
  });

  test('coalesces concurrent getQuote calls and caches within TTL', async () => {
    let now = 1_700_000_000_000;
    let calls = 0;
    const base = new MockProvider({ nowFn: () => now });
    const spyProvider = {
      getQuote: async (sym) => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return base.getQuote(sym);
      },
      getQuotes: (syms) => base.getQuotes(syms),
      getHistory: (sym, range) => base.getHistory(sym, range),
      getCompanyProfile: (sym) => base.getCompanyProfile(sym),
      getMarketStatus: () => base.getMarketStatus(),
      search: (q) => base.search(q),
    };

    const svc = createMarketDataService({
      env: buildTestEnv(),
      provider: spyProvider,
      nowFn: () => now,
    });

    const results = await Promise.all(Array.from({ length: 15 }, () => svc.getQuote('AAPL')));
    expect(calls).toBe(1);
    expect(results).toHaveLength(15);

    // Within 10s TTL -> cached
    now += 4000;
    await svc.getQuote('AAPL');
    expect(calls).toBe(1);

    // Beyond 10s TTL -> refreshes
    now += 7000;
    await svc.getQuote('AAPL');
    expect(calls).toBe(2);
  });

  test('retries transient 429/5xx errors with backoff and marks stale quotes', async () => {
    let now = Date.parse('2026-11-25T15:00:00.000Z');
    const base = new MockProvider({ nowFn: () => now });
    let attempt = 0;

    const flakyProvider = {
      getQuote: async (sym) => {
        attempt += 1;
        if (attempt < 3) {
          const err = new Error('Rate limited');
          err.status = 429;
          throw err;
        }
        return base.getQuote(sym);
      },
      getQuotes: (s) => base.getQuotes(s),
      getHistory: (s, r) => base.getHistory(s, r),
      getCompanyProfile: (s) => base.getCompanyProfile(s),
      getMarketStatus: () => base.getMarketStatus(),
      search: (q) => base.search(q),
    };

    const svc = createMarketDataService({
      env: buildTestEnv({ STALE_QUOTE_SECONDS: 5 }),
      provider: flakyProvider,
      nowFn: () => now,
      sleepFn: async () => {},
      retryBaseDelayMs: 1,
    });

    const quote = await svc.getQuote('AAPL');
    expect(attempt).toBe(3);
    expect(quote.isStale).toBe(false);

    // Advance clock past STALE_QUOTE_SECONDS (5s) while still inside 10s cache TTL
    now += 6_000;
    const staleQuote = await svc.getQuote('AAPL');
    expect(staleQuote.isStale).toBe(true);
    expect(staleQuote.source).toBe(PRICE_SOURCES.STALE);
  });

  test('AC-MKT-1 & Circuit Breaker: opens after 5 failures, serves STALE cache or 503, recovers after cooldown', async () => {
    let now = Date.parse('2026-11-25T15:00:00.000Z');
    const base = new MockProvider({ nowFn: () => now });
    let shouldFail = false;

    const toggleProvider = {
      getQuote: async (sym) => {
        if (shouldFail) {
          const err = new Error('Upstream 503');
          err.status = 503;
          throw err;
        }
        return base.getQuote(sym);
      },
      getQuotes: (s) => base.getQuotes(s),
      getHistory: (s, r) => base.getHistory(s, r),
      getCompanyProfile: (s) => base.getCompanyProfile(s),
      getMarketStatus: () => base.getMarketStatus(),
      search: (q) => base.search(q),
    };

    const svc = createMarketDataService({
      env: buildTestEnv(),
      provider: toggleProvider,
      stockRepo: emptyStockRepo,
      nowFn: () => now,
      sleepFn: async () => {},
      maxRetries: 0,
    });

    // Populate cache for AAPL
    const fresh = await svc.getQuote('AAPL');
    expect(fresh.source).toBe(PRICE_SOURCES.SIMULATED);

    // Trigger 5 failures on uncached symbols to open circuit breaker
    shouldFail = true;
    for (const sym of ['S1', 'S2', 'S3', 'S4', 'S5']) {
      await expect(svc.getQuote(sym)).rejects.toMatchObject({
        httpStatus: 503,
        code: 'PROVIDER_UNAVAILABLE',
      });
    }
    expect(svc.getCircuitState()).toBe('OPEN');

    // Cached AAPL past TTL falls back to STALE even while circuit is OPEN
    now += 15_000;
    const fallback = await svc.getQuote('AAPL');
    expect(fallback.source).toBe(PRICE_SOURCES.STALE);
    expect(fallback.isStale).toBe(true);

    // Advance past 30s cooldown and restore provider -> HALF_OPEN probe recovers to CLOSED
    now += 31_000;
    shouldFail = false;
    const recovered = await svc.getQuote('MSFT');
    expect(recovered.source).toBe(PRICE_SOURCES.SIMULATED);
    expect(svc.getCircuitState()).toBe('CLOSED');
  });
});

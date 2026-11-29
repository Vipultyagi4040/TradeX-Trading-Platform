import {
  MAX_WATCHLIST_SYMBOLS,
  createWatchlistService,
} from '../../src/services/watchlist.service.js';

describe('Phase 6: Watchlist Service Unit Tests', () => {
  test('enforces 100-symbol cap per user', async () => {
    const svc = createWatchlistService({
      marketDataService: { getQuote: async () => null },
      stockRepo: {
        findBySymbol: async (sym) => ({
          symbol: sym,
          name: 'Apple Inc.',
          sector: 'Technology',
          isTradable: true,
        }),
      },
      watchlistRepo: {
        findOneByUserAndSymbol: async () => null,
        countByUser: async () => MAX_WATCHLIST_SYMBOLS,
        createEntry: async () => {
          throw new Error('Should not create beyond cap');
        },
      },
    });

    await expect(svc.add('user-1', 'AAPL')).rejects.toMatchObject({
      httpStatus: 422,
      code: 'VALIDATION_ERROR',
    });
  });

  test('handles concurrent duplicate 11000 race idempotently', async () => {
    const existingRow = { symbol: 'AAPL', addedAt: new Date('2026-11-25T10:00:00Z') };
    let findCalls = 0;

    const svc = createWatchlistService({
      marketDataService: { getQuote: async () => null },
      stockRepo: {
        findBySymbol: async () => ({
          symbol: 'AAPL',
          name: 'Apple Inc.',
          sector: 'Technology',
          isTradable: true,
        }),
      },
      watchlistRepo: {
        findOneByUserAndSymbol: async () => {
          findCalls += 1;
          return findCalls === 1 ? null : existingRow;
        },
        countByUser: async () => 5,
        createEntry: async () => {
          const dupErr = new Error('Duplicate key');
          dupErr.code = 11000;
          throw dupErr;
        },
      },
    });

    const result = await svc.add('user-1', 'AAPL');
    expect(result.created).toBe(false);
    expect(result.item.symbol).toBe('AAPL');
  });

  test('returns 404 when adding unknown/inactive symbol', async () => {
    const svc = createWatchlistService({
      marketDataService: { getQuote: async () => null },
      stockRepo: { findBySymbol: async () => null },
      watchlistRepo: {},
    });

    await expect(svc.add('user-1', 'ZZZZ')).rejects.toMatchObject({
      httpStatus: 404,
      code: 'NOT_FOUND',
    });
  });
});

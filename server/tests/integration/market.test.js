import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { PRICE_SOURCES } from '../../src/constants/orderStatus.js';
import { MockProvider } from '../../src/providers/market/MockProvider.js';
import { Setting, Stock } from '../../src/models/index.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

const STRONG_PW = 'CorrectHorse!BatteryStaple99';

describe('Phase 5: Stock Market Endpoints, Caching, ETag, Search Sanitization, and Outage Fallback', () => {
  let app;
  let env;
  let accessToken;

  beforeAll(async () => {
    await startTestDb('tradex_market_test');
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await seedStocksAndSettings();
    env = buildTestEnv();
    app = createApp(env, {
      rateLimitOverrides: { searchMax: 200 },
    });

    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'mkt@example.com',
      username: 'mkt_trader',
      displayName: 'Market User',
      password: STRONG_PW,
    });
    accessToken = reg.body.data.accessToken;
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  test('requires authentication on all stock and market routes', async () => {
    expect((await request(app).get('/api/v1/stocks')).status).toBe(401);
    expect((await request(app).get('/api/v1/stocks/AAPL')).status).toBe(401);
    expect((await request(app).get('/api/v1/market/overview')).status).toBe(401);
  });

  test('FR-MKT: lists, paginates, filters, and safely searches stocks (escaping regex metacharacters)', async () => {
    const page1 = await request(app)
      .get('/api/v1/stocks?page=1&limit=5&sort=symbol')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.stocks).toHaveLength(5);
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 5, total: 30, totalPages: 6 });

    // Search with dot (BRK.B) and regex metacharacters that must be escaped safely
    const dotSearch = await request(app)
      .get('/api/v1/stocks?q=BRK.B')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(dotSearch.status).toBe(200);
    expect(dotSearch.body.data.stocks.map((s) => s.symbol)).toEqual(['BRK.B']);

    const regexChars = await request(app)
      .get('/api/v1/stocks?q=' + encodeURIComponent('([invalid.*+?^${}|'))
      .set('Authorization', `Bearer ${accessToken}`);
    expect(regexChars.status).toBe(200);
    expect(regexChars.body.data.stocks).toEqual([]);

    const badQuery = await request(app)
      .get('/api/v1/stocks?limit=500')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(badQuery.status).toBe(400);
  });

  test('FR-MKT: stock details, history with ETag/304, profile, movers, trending, overview, and status', async () => {
    const details = await request(app)
      .get('/api/v1/stocks/aapl')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(details.status).toBe(200);
    expect(details.body.data.stock.symbol).toBe('AAPL');
    expect(details.body.data.stock.quote.source).toBe(PRICE_SOURCES.SIMULATED);
    expect(details.body.data.stock.quote.isStale).toBe(false);

    // Invalid symbol param & unknown symbol
    expect(
      (
        await request(app)
          .get('/api/v1/stocks/BAD$SYM')
          .set('Authorization', `Bearer ${accessToken}`)
      ).status,
    ).toBe(400);
    expect(
      (await request(app).get('/api/v1/stocks/ZZZZ').set('Authorization', `Bearer ${accessToken}`))
        .status,
    ).toBe(404);

    // History + ETag / 304
    const hist1 = await request(app)
      .get('/api/v1/stocks/AAPL/history?range=1W')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(hist1.status).toBe(200);
    expect(hist1.body.data.candles).toHaveLength(35);
    const etag = hist1.headers.etag;
    expect(etag).toBeDefined();

    const hist304 = await request(app)
      .get('/api/v1/stocks/AAPL/history?range=1W')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('If-None-Match', etag);
    expect(hist304.status).toBe(304);

    const profile = await request(app)
      .get('/api/v1/stocks/MSFT/profile')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(profile.status).toBe(200);
    expect(profile.body.data.profile.symbol).toBe('MSFT');

    const movers = await request(app)
      .get('/api/v1/market/movers?type=gainers')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(movers.status).toBe(200);
    expect(movers.body.data.stocks.length).toBeLessThanOrEqual(10);

    const trending = await request(app)
      .get('/api/v1/market/trending')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(trending.status).toBe(200);
    expect(trending.body.data.stocks.length).toBeLessThanOrEqual(10);

    const overview = await request(app)
      .get('/api/v1/market/overview')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.marketStatus).toBeDefined();

    // Admin marketHoursOverride respected by /market/status
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_open' } });
    const statusRes = await request(app)
      .get('/api/v1/market/status')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.marketStatus.isOpen).toBe(true);
  });

  test('AC-MKT-1: returns 200 STALE when DB/cache fallback exists, and 503 PROVIDER_UNAVAILABLE with no cache', async () => {
    const base = new MockProvider();
    let failMode = false;
    let clockMs = Date.parse('2026-11-25T15:00:00.000Z');

    const flakyProvider = {
      getQuote: async (sym) => {
        if (failMode) {
          const e = new Error('Provider down');
          e.status = 503;
          throw e;
        }
        return base.getQuote(sym);
      },
      getQuotes: (s) => base.getQuotes(s),
      getHistory: (s, r) => base.getHistory(s, r),
      getCompanyProfile: (s) => base.getCompanyProfile(s),
      getMarketStatus: () => base.getMarketStatus(),
      search: (q) => base.search(q),
    };

    const outageApp = createApp(env, {
      marketProvider: flakyProvider,
      marketServiceOptions: {
        nowFn: () => clockMs,
        sleepFn: async () => {},
        maxRetries: 0,
      },
    });

    // Warm AAPL into cache
    const warm = await request(outageApp)
      .get('/api/v1/stocks/AAPL')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(warm.status).toBe(200);

    // Trigger provider outage & advance beyond 10s cache TTL
    failMode = true;
    clockMs += 15_000;

    const staleRes = await request(outageApp)
      .get('/api/v1/stocks/AAPL')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(staleRes.status).toBe(200);
    expect(staleRes.body.data.stock.quote.source).toBe(PRICE_SOURCES.STALE);
    expect(staleRes.body.data.stock.quote.isStale).toBe(true);

    // Uncached symbol with no DB lastQuote returns 503 PROVIDER_UNAVAILABLE
    await Stock.updateOne({ symbol: 'NVDA' }, { $unset: { lastQuote: 1 } });
    const uncachedRes = await request(outageApp)
      .get('/api/v1/stocks/NVDA')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(uncachedRes.status).toBe(503);
    expect(uncachedRes.body.error.code).toBe('PROVIDER_UNAVAILABLE');
  });

  test('supports exchange filter on GET /api/v1/stocks cleanly', async () => {
    await Stock.updateOne({ symbol: 'AAPL' }, { $set: { exchange: 'NASDAQ' } });
    await Stock.updateOne({ symbol: 'JPM' }, { $set: { exchange: 'NYSE' } });

    const nasdaqRes = await request(app)
      .get('/api/v1/stocks?exchange=nasdaq')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(nasdaqRes.status).toBe(200);
    expect(nasdaqRes.body.data.stocks.length).toBeGreaterThanOrEqual(1);
    expect(nasdaqRes.body.data.stocks.every((s) => s.exchange === 'NASDAQ')).toBe(true);

    const nyseRes = await request(app)
      .get('/api/v1/stocks?exchange=NYSE')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(nyseRes.status).toBe(200);
    expect(nyseRes.body.data.stocks.some((s) => s.symbol === 'JPM')).toBe(true);
    expect(nyseRes.body.data.stocks.every((s) => s.exchange === 'NYSE')).toBe(true);
  });
});

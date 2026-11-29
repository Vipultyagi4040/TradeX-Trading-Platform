import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORDER_SIDES, PRICE_SOURCES, TRANSACTION_TYPES } from '../../src/constants/orderStatus.js';
import { runReconciliation } from '../../src/jobs/reconciliation.job.js';
import { Holding, Portfolio, Setting, Stock, Trade, Transaction } from '../../src/models/index.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { getTradingDayStart } from '../../src/services/portfolio.service.js';
import { formatCash, sumMoney } from '../../src/utils/money.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

const STRONG_PW = 'CorrectHorse!BatteryStaple99';

function makePortfolioTestProvider({ initialPrices = {}, previousCloses = {} } = {}) {
  const state = {
    prices: { AAPL: '190.1234', MSFT: '200.0000', GOOGL: '150.0000', ...initialPrices },
    previousCloses: { AAPL: '190.1234', MSFT: '200.0000', GOOGL: '150.0000', ...previousCloses },
    failSymbols: new Set(),
    includeHistory: true,
  };

  const provider = {
    async getQuote(symbol) {
      const upper = symbol.toUpperCase();
      if (state.failSymbols.has(upper)) {
        const err = new Error('Simulated provider outage');
        err.status = 503;
        throw err;
      }
      const price = state.prices[upper] || '100.0000';
      const prevClose = upper in state.previousCloses ? state.previousCloses[upper] : price;
      return {
        symbol: upper,
        price,
        previousClose: prevClose,
        change: prevClose ? '0.0000' : null,
        changePercent: prevClose ? '0.00' : null,
        open: price,
        high: price,
        low: price,
        volume: 1_000_000,
        marketCap: '1000000000.00',
        asOf: new Date().toISOString(),
        source: PRICE_SOURCES.SIMULATED,
      };
    },
    async getQuotes(symbols) {
      return Promise.all(symbols.map((s) => provider.getQuote(s)));
    },
    async getHistory(symbol) {
      const price = state.prices[symbol.toUpperCase()] || '100.0000';
      const now = Date.now();
      return [
        {
          time: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
          open: price,
          high: price,
          low: price,
          close: price,
          volume: 1000,
        },
        {
          time: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
          open: price,
          high: price,
          low: price,
          close: price,
          volume: 1000,
        },
      ];
    },
    async getCompanyProfile(symbol) {
      return {
        symbol,
        name: symbol,
        exchange: 'NASDAQ',
        sector: 'Technology',
        industry: 'Software',
        currency: 'USD',
        marketCap: '1000000000.00',
        description: null,
        website: null,
      };
    },
    async getMarketStatus() {
      return {
        isOpen: true,
        session: 'OPEN',
        timezone: 'America/New_York',
        source: PRICE_SOURCES.SIMULATED,
        asOf: new Date().toISOString(),
      };
    },
    async search() {
      return [];
    },
  };

  return { provider, state };
}

async function placeMarketOrder(app, token, key, payload) {
  return request(app)
    .post('/api/v1/orders')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', key)
    .send({ ...payload, type: 'MARKET' });
}

describe('Phase 8: Portfolio Management, Formulas, Ledger & Trade History', () => {
  let app;
  let controllable;
  let tokenA;
  let userIdA;
  let tokenB;

  beforeAll(async () => {
    await startTestDb('tradex_portfolio_test');
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await seedStocksAndSettings();
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_open' } });

    controllable = makePortfolioTestProvider();
    app = createApp(buildTestEnv(), {
      marketProvider: controllable.provider,
      marketServiceOptions: { maxRetries: 0, retryBaseDelayMs: 1 },
      rateLimitOverrides: { orderMax: 500, globalMax: 1000 },
    });

    const regA = await request(app).post('/api/v1/auth/register').send({
      email: 'pfa@example.com',
      username: 'pf_user_a',
      displayName: 'Portfolio A',
      password: STRONG_PW,
    });
    tokenA = regA.body.data.accessToken;
    userIdA = regA.body.data.user._id;

    const regB = await request(app).post('/api/v1/auth/register').send({
      email: 'pfb@example.com',
      username: 'pf_user_b',
      displayName: 'Portfolio B',
      password: STRONG_PW,
    });
    tokenB = regB.body.data.accessToken;
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  test('new user portfolio starts with 100000.00 cash, 0 holdings, 100.00% cash allocation, and INITIAL_CREDIT ledger', async () => {
    const [summaryRes, holdingsRes, allocRes, txRes, tradesRes] = await Promise.all([
      request(app).get('/api/v1/portfolio/summary').set('Authorization', `Bearer ${tokenA}`),
      request(app).get('/api/v1/portfolio/holdings').set('Authorization', `Bearer ${tokenA}`),
      request(app).get('/api/v1/portfolio/allocation').set('Authorization', `Bearer ${tokenA}`),
      request(app).get('/api/v1/transactions').set('Authorization', `Bearer ${tokenA}`),
      request(app).get('/api/v1/trades').set('Authorization', `Bearer ${tokenA}`),
    ]);

    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.summary).toMatchObject({
      cash: '100000.00',
      availableCash: '100000.00',
      reservedCash: '0.00',
      invested: '0.00',
      marketValue: '0.00',
      totalValue: '100000.00',
      totalPnl: '0.00',
      totalPnlPct: '0.00',
      dailyPnl: '0.00',
      dailyPnlPct: '0.00',
      dailyPnlReason: null,
      positionsCount: 0,
      isStale: false,
    });
    expect(summaryRes.body.data.summary.disclaimer).toContain('paper-trading simulator');

    expect(holdingsRes.status).toBe(200);
    expect(holdingsRes.body.data.holdings).toEqual([]);

    expect(allocRes.status).toBe(200);
    expect(allocRes.body.data.allocation.slices).toEqual([
      expect.objectContaining({ symbol: 'CASH', value: '100000.00', percentage: '100.00' }),
    ]);

    expect(txRes.status).toBe(200);
    expect(txRes.body.data.transactions).toHaveLength(1);
    expect(txRes.body.data.transactions[0].type).toBe(TRANSACTION_TYPES.INITIAL_CREDIT);

    expect(tradesRes.status).toBe(200);
    expect(tradesRes.body.data.trades).toEqual([]);
  });

  test('AC-PF-1 & PRD 20.10 Scenarios 1 & 2 fixture: summary, holdings, allocation, dailyPnl, and ledger reconciliation', async () => {
    // Trade 1: Buy 10 AAPL @ 190.1234 -> cash 98098.77
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-pf-b1', {
          symbol: 'AAPL',
          side: 'BUY',
          quantity: 10,
        })
      ).status,
    ).toBe(201);

    // Trade 2: Buy 10 AAPL @ 200.0000 -> cash 96098.77, avgCost 195.0617
    controllable.state.prices.AAPL = '200.0000';
    app.locals.marketDataService.clearCaches();
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-pf-b2', {
          symbol: 'AAPL',
          side: 'BUY',
          quantity: 10,
        })
      ).status,
    ).toBe(201);

    // Trade 3: Sell 5 AAPL @ 210.0000 -> cash 97148.77, realizedPnl = 74.69, qty = 15, totalCost = 2925.9255
    controllable.state.prices.AAPL = '210.0000';
    app.locals.marketDataService.clearCaches();
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-pf-s1', {
          symbol: 'AAPL',
          side: 'SELL',
          quantity: 5,
        })
      ).status,
    ).toBe(201);

    // Reserve $1500.00 in an OPEN BUY LIMIT order -> cash unchanged, availableCash reduces by 1500.00
    controllable.state.prices.AAPL = '220.0000';
    controllable.state.previousCloses.AAPL = '205.0000';
    app.locals.marketDataService.clearCaches();
    const limitRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-pf-lim-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 10, limitPrice: '150.00' });
    expect(limitRes.status).toBe(201);

    const [summaryRes, holdingsRes, allocRes] = await Promise.all([
      request(app).get('/api/v1/portfolio/summary').set('Authorization', `Bearer ${tokenA}`),
      request(app).get('/api/v1/portfolio/holdings').set('Authorization', `Bearer ${tokenA}`),
      request(app).get('/api/v1/portfolio/allocation').set('Authorization', `Bearer ${tokenA}`),
    ]);

    expect(summaryRes.status).toBe(200);
    // Remaining 15 AAPL @ 220.00 = 3300.00; cash = 97148.77; totalValue = 100448.77
    // totalPnl = 100448.77 - 100000.00 = 448.77
    // dailyPnl: 10*(220-190.1234) + 10*(220-200) - 5*(220-210) = 298.766 + 200 - 50 = 448.766 -> 448.77
    expect(summaryRes.body.data.summary).toMatchObject({
      cash: '97148.77',
      reservedCash: '1500.00',
      availableCash: '95648.77',
      invested: '2925.93',
      marketValue: '3300.00',
      totalValue: '100448.77',
      realizedPnl: '74.69',
      unrealizedPnl: '374.07',
      totalPnl: '448.77',
      dailyPnl: '448.77',
      dailyPnlReason: null,
      positionsCount: 1,
      isStale: false,
    });

    expect(holdingsRes.status).toBe(200);
    expect(holdingsRes.body.data.holdings).toHaveLength(1);
    expect(holdingsRes.body.data.holdings[0]).toMatchObject({
      symbol: 'AAPL',
      quantity: 15,
      lockedQuantity: 0,
      availableQuantity: 15,
      avgCost: '195.0617',
      totalCost: '2925.9255',
      lastPrice: '220.0000',
      previousClose: '205.0000',
      marketValue: '3300.00',
      unrealizedPnl: '374.07',
      dailyChange: '225.00',
      priceSource: PRICE_SOURCES.SIMULATED,
      isStale: false,
    });

    expect(allocRes.status).toBe(200);
    const slices = allocRes.body.data.allocation.slices;
    expect(slices).toHaveLength(2);
    expect(formatCash(sumMoney(slices.map((s) => s.percentage)))).toBe('100.00');

    const recon = await runReconciliation({ userId: userIdA });
    expect(recon.ok).toBe(true);
  });

  test('netAdjustments excluded from totalPnl and allocation sums to 100.00 across multiple holdings', async () => {
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-multi-1', {
          symbol: 'AAPL',
          side: 'BUY',
          quantity: 10,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-multi-2', {
          symbol: 'MSFT',
          side: 'BUY',
          quantity: 10,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-multi-3', {
          symbol: 'GOOGL',
          side: 'BUY',
          quantity: 10,
        })
      ).status,
    ).toBe(201);

    // Apply simulated admin adjustment (+5000.00) with matching ledger entry
    const updatedPf = await Portfolio.findOneAndUpdate(
      { userId: userIdA },
      {
        $inc: {
          cash: mongoose.Types.Decimal128.fromString('5000.00'),
          netAdjustments: mongoose.Types.Decimal128.fromString('5000.00'),
        },
      },
      { new: true },
    );
    const seq = (await Transaction.countDocuments({ userId: userIdA })) + 1;
    await Transaction.create({
      userId: userIdA,
      type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
      amount: '5000.00',
      balanceAfter: updatedPf.cash,
      reservedAfter: updatedPf.reservedCash,
      refType: 'ADMIN',
      description: 'Test credit',
      sequence: seq,
    });

    const [summaryRes, allocRes] = await Promise.all([
      request(app).get('/api/v1/portfolio/summary').set('Authorization', `Bearer ${tokenA}`),
      request(app).get('/api/v1/portfolio/allocation').set('Authorization', `Bearer ${tokenA}`),
    ]);
    expect(summaryRes.status).toBe(200);
    // Buying 10 AAPL @ 190.1234 rounds cash debit to 1901.23 (+0.004 diff vs exact 4dp valuation)
    expect(summaryRes.body.data.summary.netAdjustments).toBe('5000.00');
    expect(summaryRes.body.data.summary.totalPnl).toBe('0.00');

    expect(allocRes.status).toBe(200);
    expect(allocRes.body.data.allocation.slices).toHaveLength(4);
    expect(
      formatCash(sumMoney(allocRes.body.data.allocation.slices.map((s) => s.percentage))),
    ).toBe('100.00');
    expect((await runReconciliation({ userId: userIdA })).ok).toBe(true);
  });

  test('dailyPnl uses prior-close baseline for yesterday trades and returns null with reason when previousClose missing', async () => {
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-day-b1', {
          symbol: 'MSFT',
          side: 'BUY',
          quantity: 10,
        })
      ).status,
    ).toBe(201);

    // Backdate the trade to yesterday so it counts as prior-close position
    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
    await mongoose.connection.collections.trades.updateMany(
      { userId: new mongoose.Types.ObjectId(userIdA) },
      { $set: { executedAt: twoDaysAgo } },
    );

    controllable.state.previousCloses.MSFT = '200.0000';
    controllable.state.prices.MSFT = '212.5000';
    app.locals.marketDataService.clearCaches();

    const okSummary = await request(app)
      .get('/api/v1/portfolio/summary')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(okSummary.status).toBe(200);
    expect(okSummary.body.data.summary.dailyPnl).toBe('125.00');
    expect(okSummary.body.data.summary.dailyPnlReason).toBeNull();

    // Remove previousClose -> dailyPnl must return null + explicit reason
    controllable.state.previousCloses.MSFT = null;
    app.locals.marketDataService.clearCaches();

    const missingPrevSummary = await request(app)
      .get('/api/v1/portfolio/summary')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(missingPrevSummary.status).toBe(200);
    expect(missingPrevSummary.body.data.summary.dailyPnl).toBeNull();
    expect(missingPrevSummary.body.data.summary.dailyPnlPct).toBeNull();
    expect(missingPrevSummary.body.data.summary.dailyPnlReason).toContain('Previous close');
  });

  test('falls back honestly with isStale: true when quote provider fails (cached Stock.lastQuote or avgCost)', async () => {
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-stale-b1', {
          symbol: 'AAPL',
          side: 'BUY',
          quantity: 5,
        })
      ).status,
    ).toBe(201);

    // Case 1: Provider fails after Stock.lastQuote exists
    await Stock.updateOne(
      { symbol: 'AAPL' },
      {
        $set: {
          'lastQuote.price': '195.0000',
          'lastQuote.previousClose': '190.0000',
          'lastQuote.asOf': new Date(Date.now() - 300_000),
          'lastQuote.source': PRICE_SOURCES.SIMULATED,
        },
      },
    );
    controllable.state.failSymbols.add('AAPL');
    app.locals.marketDataService.clearCaches();

    const cachedFallback = await request(app)
      .get('/api/v1/portfolio/holdings')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cachedFallback.status).toBe(200);
    expect(cachedFallback.body.data.holdings[0].isStale).toBe(true);
    expect(cachedFallback.body.data.holdings[0].priceSource).toBe(PRICE_SOURCES.STALE);
    expect(cachedFallback.body.data.holdings[0].lastPrice).toBe('195.0000');

    // Case 2: No cached Stock.lastQuote either -> falls back to holding.avgCost
    await Stock.updateOne({ symbol: 'AAPL' }, { $unset: { lastQuote: 1 } });
    const avgCostFallback = await request(app)
      .get('/api/v1/portfolio/summary')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(avgCostFallback.status).toBe(200);
    expect(avgCostFallback.body.data.summary.isStale).toBe(true);
    expect(avgCostFallback.body.data.summary.dailyPnl).toBeNull();
  });

  test('performance series, transaction/trade filters, strict query validation, 405, IDOR, and index usage', async () => {
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-hist-1', {
          symbol: 'AAPL',
          side: 'BUY',
          quantity: 4,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-hist-2', {
          symbol: 'MSFT',
          side: 'BUY',
          quantity: 2,
        })
      ).status,
    ).toBe(201);

    const perf1M = await request(app)
      .get('/api/v1/portfolio/performance?range=1M')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(perf1M.status).toBe(200);
    expect(perf1M.body.data.performance.range).toBe('1M');
    expect(perf1M.body.data.performance.points.length).toBeGreaterThanOrEqual(2);
    const lastPt = perf1M.body.data.performance.points.at(-1);
    expect(lastPt.totalValue).toBe(perf1M.body.data.performance.currentValue);

    const badPerfRange = await request(app)
      .get('/api/v1/portfolio/performance?range=99Y')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(badPerfRange.status).toBe(400);

    // Filter transactions by type
    const buyTx = await request(app)
      .get('/api/v1/transactions?type=BUY&page=1&limit=10')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(buyTx.status).toBe(200);
    expect(buyTx.body.data.transactions).toHaveLength(2);
    expect(buyTx.body.meta.total).toBe(2);

    // Filter trades by symbol & side
    const aaplTrades = await request(app)
      .get('/api/v1/trades?symbol=AAPL&side=BUY')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(aaplTrades.status).toBe(200);
    expect(aaplTrades.body.data.trades).toHaveLength(1);
    expect(aaplTrades.body.data.trades[0].side).toBe(ORDER_SIDES.BUY);

    // Reject unknown query param / NoSQL operator
    const badQuery = await request(app)
      .get('/api/v1/transactions?unknown=1')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(badQuery.status).toBe(400);

    // 405 Method Not Allowed & 401 Unauthenticated
    const method405 = await request(app)
      .post('/api/v1/portfolio/summary')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(method405.status).toBe(405);
    expect(method405.headers.allow).toBe('GET');

    const unauth = await request(app).get('/api/v1/portfolio/summary');
    expect(unauth.status).toBe(401);

    // Strict ownership isolation: User B only sees User B's untouched 100000.00 portfolio & empty trades
    const [bSummary, bHoldings, bTrades, bTxs] = await Promise.all([
      request(app).get('/api/v1/portfolio/summary').set('Authorization', `Bearer ${tokenB}`),
      request(app).get('/api/v1/portfolio/holdings').set('Authorization', `Bearer ${tokenB}`),
      request(app).get('/api/v1/trades').set('Authorization', `Bearer ${tokenB}`),
      request(app).get('/api/v1/transactions').set('Authorization', `Bearer ${tokenB}`),
    ]);
    expect(bSummary.body.data.summary.totalValue).toBe('100000.00');
    expect(bHoldings.body.data.holdings).toEqual([]);
    expect(bTrades.body.data.trades).toEqual([]);
    expect(bTxs.body.data.transactions).toHaveLength(1);

    // PRD Section 25: verify indexed queries (IXSCAN, no collection scans) on transactions & trades
    const txExplain = await Transaction.find({ userId: userIdA })
      .sort({ sequence: -1 })
      .limit(20)
      .explain('executionStats');
    const tradeExplain = await Trade.find({ userId: userIdA })
      .sort({ executedAt: -1 })
      .limit(20)
      .explain('executionStats');
    expect(JSON.stringify(txExplain.queryPlanner.winningPlan)).toContain('IXSCAN');
    expect(JSON.stringify(tradeExplain.queryPlanner.winningPlan)).toContain('IXSCAN');
    expect(await Holding.countDocuments({ userId: userIdA })).toBe(2);
  });

  test('covers multi-day performance replay, date-range filters, DST day start, history fallback, and missing portfolio 404', async () => {
    // DST & standard midnight checks in America/New_York
    const springForward = getTradingDayStart(Date.parse('2026-03-08T12:00:00Z'));
    expect(springForward.toISOString()).toBe('2026-03-08T05:00:00.000Z');
    const fallBack = getTradingDayStart(Date.parse('2026-11-01T12:00:00Z'));
    expect(fallBack.toISOString()).toBe('2026-11-01T04:00:00.000Z');
    const standardDay = getTradingDayStart(Date.parse('2026-01-15T15:30:00Z'));
    expect(standardDay.toISOString()).toBe('2026-01-15T05:00:00.000Z');

    // Execute buy then full sell + open buy for multi-symbol replay across backdated timestamps
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-edge-buy-1', {
          symbol: 'AAPL',
          side: 'BUY',
          quantity: 5,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-edge-sell-1', {
          symbol: 'AAPL',
          side: 'SELL',
          quantity: 5,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-edge-buy-2', {
          symbol: 'MSFT',
          side: 'BUY',
          quantity: 4,
        })
      ).status,
    ).toBe(201);

    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    await mongoose.connection.collections.transactions.updateMany(
      { userId: new mongoose.Types.ObjectId(userIdA) },
      { $set: { createdAt: threeDaysAgo } },
    );
    await mongoose.connection.collections.trades.updateMany(
      { userId: new mongoose.Types.ObjectId(userIdA) },
      { $set: { executedAt: threeDaysAgo } },
    );

    const perfAll = await request(app)
      .get('/api/v1/portfolio/performance?range=ALL')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(perfAll.status).toBe(200);
    expect(perfAll.body.data.performance.points.length).toBeGreaterThan(2);

    // Trigger getHistory failure fallback during range=1D
    controllable.state.failSymbols.add('MSFT');
    const origGetHistory = controllable.provider.getHistory;
    controllable.provider.getHistory = async () => {
      throw new Error('History down');
    };
    const perf1D = await request(app)
      .get('/api/v1/portfolio/performance?range=1D')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(perf1D.status).toBe(200);
    controllable.provider.getHistory = origGetHistory;
    controllable.state.failSymbols.delete('MSFT');

    // Date-range filtering on transactions & trades
    const fromIso = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const toIso = new Date(Date.now() + 60_000).toISOString();
    const txRange = await request(app)
      .get(
        `/api/v1/transactions?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
      )
      .set('Authorization', `Bearer ${tokenA}`);
    expect(txRange.status).toBe(200);
    expect(txRange.body.meta.total).toBeGreaterThanOrEqual(4);

    const tradesRange = await request(app)
      .get(`/api/v1/trades?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(tradesRange.status).toBe(200);
    expect(tradesRange.body.meta.total).toBe(3);

    // No cached Stock.lastQuote & closed intraday AAPL quote outage (tests holding=undefined fallback)
    await Stock.updateOne({ symbol: 'MSFT' }, { $unset: { sector: 1 } });
    controllable.state.failSymbols.add('AAPL');
    app.locals.marketDataService.clearCaches();
    const mixedSummary = await request(app)
      .get('/api/v1/portfolio/summary')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(mixedSummary.status).toBe(200);

    const msftHoldings = await request(app)
      .get('/api/v1/portfolio/holdings')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(msftHoldings.status).toBe(200);
    expect(msftHoldings.body.data.holdings[0].sector).toBeNull();

    const msftAlloc = await request(app)
      .get('/api/v1/portfolio/allocation')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(msftAlloc.status).toBe(200);
    expect(msftAlloc.body.data.allocation.slices[0].sector).toBe('Unclassified');

    controllable.state.failSymbols.delete('AAPL');
    app.locals.marketDataService.clearCaches();

    // Missing portfolio yields 404 NOT_FOUND
    await Portfolio.deleteOne({ userId: userIdA });
    const missingPf = await request(app)
      .get('/api/v1/portfolio/summary')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(missingPf.status).toBe(404);
  });

  test('supports DEPOSIT, WITHDRAWAL, and q search filters on transactions and q search on trades', async () => {
    expect(
      (
        await placeMarketOrder(app, tokenA, 'idem-ledger-q-1', {
          symbol: 'AAPL',
          side: 'BUY',
          quantity: 2,
        })
      ).status,
    ).toBe(201);

    const pf = await Portfolio.findOne({ userId: userIdA });
    await Transaction.create({
      userId: userIdA,
      type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
      amount: '500.00',
      balanceAfter: formatCash(sumMoney([pf.cash, '500.00'])),
      reservedAfter: pf.reservedCash,
      description: 'Cash deposit bonus',
      sequence: 100,
    });
    await Transaction.create({
      userId: userIdA,
      type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
      amount: '-200.00',
      balanceAfter: formatCash(sumMoney([pf.cash, '300.00'])),
      reservedAfter: pf.reservedCash,
      description: 'Bank withdrawal test',
      sequence: 101,
    });

    const depositsRes = await request(app)
      .get('/api/v1/transactions?type=DEPOSIT')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(depositsRes.status).toBe(200);
    expect(
      depositsRes.body.data.transactions.some((t) => t.type === TRANSACTION_TYPES.INITIAL_CREDIT),
    ).toBe(true);
    expect(
      depositsRes.body.data.transactions.some((t) => t.description === 'Cash deposit bonus'),
    ).toBe(true);
    expect(
      depositsRes.body.data.transactions.some((t) => t.description === 'Bank withdrawal test'),
    ).toBe(false);

    const withdrawalsRes = await request(app)
      .get('/api/v1/transactions?type=WITHDRAWAL')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(withdrawalsRes.status).toBe(200);
    expect(withdrawalsRes.body.data.transactions).toHaveLength(1);
    expect(withdrawalsRes.body.data.transactions[0].description).toBe('Bank withdrawal test');

    const txSearchRes = await request(app)
      .get('/api/v1/transactions?q=withdrawal')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(txSearchRes.status).toBe(200);
    expect(txSearchRes.body.data.transactions).toHaveLength(1);
    expect(txSearchRes.body.data.transactions[0].description).toBe('Bank withdrawal test');

    const tradesSearchRes = await request(app)
      .get('/api/v1/trades?q=aap')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(tradesSearchRes.status).toBe(200);
    expect(tradesSearchRes.body.data.trades).toHaveLength(1);
    expect(tradesSearchRes.body.data.trades[0].symbol).toBe('AAPL');
  });
});

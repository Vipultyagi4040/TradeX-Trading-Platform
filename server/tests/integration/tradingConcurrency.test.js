import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORDER_STATUSES, PRICE_SOURCES } from '../../src/constants/orderStatus.js';
import { runReconciliation } from '../../src/jobs/reconciliation.job.js';
import { Holding, Order, Portfolio, Setting, Trade, Transaction } from '../../src/models/index.js';
import { tradeRepository } from '../../src/repositories/trade.repository.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

const STRONG_PW = 'CorrectHorse!BatteryStaple99';

function makeStaticProvider(price = '100.0000') {
  const quote = {
    symbol: 'AAPL',
    price,
    previousClose: price,
    change: '0.0000',
    changePercent: '0.00',
    open: price,
    high: price,
    low: price,
    volume: 1_000_000,
    marketCap: '1000000000.00',
    asOf: new Date().toISOString(),
    source: PRICE_SOURCES.SIMULATED,
  };
  return {
    getQuote: async (sym) => ({ ...quote, symbol: sym, asOf: new Date().toISOString() }),
    getQuotes: async (syms) =>
      syms.map((s) => ({ ...quote, symbol: s, asOf: new Date().toISOString() })),
    getHistory: async () => [],
    getCompanyProfile: async (sym) => ({
      symbol: sym,
      name: sym,
      exchange: 'NASDAQ',
      sector: 'Technology',
      industry: 'Software',
      currency: 'USD',
      marketCap: '1000000000.00',
      description: null,
      website: null,
    }),
    getMarketStatus: async () => ({
      isOpen: true,
      session: 'OPEN',
      timezone: 'America/New_York',
      source: PRICE_SOURCES.SIMULATED,
      asOf: new Date().toISOString(),
    }),
    search: async () => [],
  };
}

describe('Phase 7: Concurrency (>=200 parallel ops) & Transaction Rollback Tests', () => {
  let app;
  let accessToken;
  let userId;

  beforeAll(async () => {
    await startTestDb('tradex_trading_concurrency_test');
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await seedStocksAndSettings();
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_open' } });
    app = createApp(buildTestEnv(), {
      marketProvider: makeStaticProvider('100.0000'),
      rateLimitOverrides: { orderMax: 1000, globalMax: 1000 },
    });

    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'conc@example.com',
      username: 'conc_trader',
      displayName: 'Concurrency',
      password: STRONG_PW,
    });
    accessToken = reg.body.data.accessToken;
    userId = reg.body.data.user._id;
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  test('AC-TRD-4 & PRD Phase 7: 200 parallel conflicting BUY requests never violate cash >= 0 or ledger invariants', async () => {
    // 10,000.00 cash @ 100.00/share, each request buys 10 shares (1,000.00) -> max 10 fills
    await Portfolio.updateOne({ userId }, { $set: { cash: '10000.00' } });
    await mongoose.connection.db
      .collection('transactions')
      .deleteMany({ userId: new mongoose.Types.ObjectId(userId) });
    await Transaction.create({
      userId,
      type: 'INITIAL_CREDIT',
      amount: '10000.00',
      balanceAfter: '10000.00',
      reservedAfter: '0.00',
      sequence: 1,
    });

    const ops = Array.from({ length: 200 }, (_, idx) =>
      app.locals.tradingService
        .placeOrder({
          userId,
          role: 'USER',
          emailVerified: true,
          idempotencyKey: `conc-buy-${idx.toString().padStart(4, '0')}`,
          input: { symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10, timeInForce: 'DAY' },
          context: { requestId: `req-${idx}`, ip: '127.0.0.1', userAgent: 'test' },
        })
        .then((res) => ({ ok: true, res }))
        .catch((err) => ({ ok: false, code: err.code })),
    );

    const outcomes = await Promise.all(ops);
    const succeeded = outcomes.filter((o) => o.ok);
    const failed = outcomes.filter((o) => !o.ok);

    expect(succeeded).toHaveLength(10);
    expect(failed).toHaveLength(190);
    expect(failed.every((f) => f.code === 'INSUFFICIENT_FUNDS')).toBe(true);

    const portfolio = await Portfolio.findOne({ userId });
    expect(portfolio.toJSON().cash).toBe('0.00');
    const holding = await Holding.findOne({ userId, symbol: 'AAPL' });
    expect(holding.quantity).toBe(100);
    expect((await runReconciliation({ userId })).ok).toBe(true);
  }, 60000);

  test('PRD 20.10 Scenario 4: concurrent SELL 8 on 10-share holding executes once and rejects rest', async () => {
    await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Idempotency-Key', 'seed-10-shares')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });

    const sellOps = Array.from({ length: 10 }, (_, idx) =>
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Idempotency-Key', `conc-sell-${idx}`)
        .send({ symbol: 'AAPL', side: 'SELL', type: 'MARKET', quantity: 8 }),
    );

    const responses = await Promise.all(sellOps);
    const executed = responses.filter((r) => r.status === 201);
    const rejected = responses.filter((r) => r.status === 422);

    expect(executed).toHaveLength(1);
    expect(rejected).toHaveLength(9);
    expect(rejected.every((r) => r.body.error.code === 'INSUFFICIENT_SHARES')).toBe(true);

    const holding = await Holding.findOne({ userId, symbol: 'AAPL' });
    expect(holding.quantity).toBe(2);
    expect((await runReconciliation({ userId })).ok).toBe(true);
  });

  test('Concurrent identical Idempotency-Key requests execute at most once', async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Idempotency-Key', 'idem-parallel-same')
        .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 5 }),
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Idempotency-Key', 'idem-parallel-same')
        .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 5 }),
    ]);

    expect([200, 201]).toContain(r1.status);
    expect([200, 201]).toContain(r2.status);
    expect(r1.body.data.order._id).toBe(r2.body.data.order._id);
    expect(await Trade.countDocuments({ userId })).toBe(1);
    expect((await Holding.findOne({ userId, symbol: 'AAPL' })).quantity).toBe(5);
  });

  test('Transaction rollback leaves zero partial state on mid-transaction failure', async () => {
    const originalCreate = tradeRepository.create;
    let calls = 0;
    tradeRepository.create = async () => {
      calls += 1;
      throw new Error('DB crash');
    };

    try {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Idempotency-Key', 'rollback-test-1')
        .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });

      expect(res.status).toBe(500);
      expect(calls).toBeGreaterThanOrEqual(1);
    } finally {
      tradeRepository.create = originalCreate;
    }

    const portfolio = await Portfolio.findOne({ userId });
    expect(portfolio.toJSON().cash).toBe('100000.00');
    expect(await Holding.countDocuments({ userId })).toBe(0);
    expect(await Order.countDocuments({ userId, status: ORDER_STATUSES.EXECUTED })).toBe(0);
    expect(await Trade.countDocuments({ userId })).toBe(0);
    expect(await Transaction.countDocuments({ userId })).toBe(1);
  });
});

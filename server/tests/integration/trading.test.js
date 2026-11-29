import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import {
  AUDIT_ACTIONS,
  ORDER_STATUSES,
  PRICE_SOURCES,
  TRANSACTION_TYPES,
} from '../../src/constants/orderStatus.js';
import { runLimitMatcherCycle } from '../../src/jobs/limitOrderMatcher.job.js';
import { runOrderExpirerCycle } from '../../src/jobs/orderExpirer.job.js';
import { runReconciliation } from '../../src/jobs/reconciliation.job.js';
import {
  AuditLog,
  Holding,
  Order,
  Portfolio,
  Setting,
  Stock,
  Trade,
  Transaction,
} from '../../src/models/index.js';
import { auditService } from '../../src/services/audit.service.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

const STRONG_PW = 'CorrectHorse!BatteryStaple99';

function makeControllableProvider({ initialPrices = {}, isOpen = true, isStale = false } = {}) {
  const prices = { AAPL: '100.0000', MSFT: '200.0000', ...initialPrices };
  const state = { prices, isOpen, isStale };

  const provider = {
    async getQuote(symbol) {
      const upper = symbol.toUpperCase();
      const p = state.prices[upper] || '100.0000';
      const asOf = state.isStale
        ? new Date(Date.now() - 120_000).toISOString()
        : new Date().toISOString();
      return {
        symbol: upper,
        price: p,
        previousClose: p,
        change: '0.0000',
        changePercent: '0.00',
        open: p,
        high: p,
        low: p,
        volume: 1_000_000,
        marketCap: '1000000000.00',
        asOf,
        source: PRICE_SOURCES.SIMULATED,
      };
    },
    async getQuotes(symbols) {
      return Promise.all(symbols.map((s) => provider.getQuote(s)));
    },
    async getHistory() {
      return [];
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
        isOpen: state.isOpen,
        session: state.isOpen ? 'OPEN' : 'CLOSED',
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

describe('Phase 7: Trading Engine (Market, Limit, Cancel, Expiry, Idempotency, Validation, IDOR)', () => {
  let controllable;
  let app;
  let tokenA;
  let userIdA;
  let tokenB;

  beforeAll(async () => {
    await startTestDb('tradex_trading_test');
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await seedStocksAndSettings();
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_open' } });
    controllable = makeControllableProvider({ initialPrices: { AAPL: '190.1234' }, isOpen: true });
    app = createApp(buildTestEnv(), {
      marketProvider: controllable.provider,
      rateLimitOverrides: { orderMax: 500, globalMax: 1000 },
    });

    const regA = await request(app).post('/api/v1/auth/register').send({
      email: 'trda@example.com',
      username: 'trd_a',
      displayName: 'Trader A',
      password: STRONG_PW,
    });
    tokenA = regA.body.data.accessToken;
    userIdA = regA.body.data.user._id;

    const regB = await request(app).post('/api/v1/auth/register').send({
      email: 'trdb@example.com',
      username: 'trd_b',
      displayName: 'Trader B',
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

  test('PRD 20.10 Scenarios 1 & 2 (AC-TRD-1): exact decimal buy, average cost, sell realized PnL, estimate, and reconciliation', async () => {
    // Pre-trade estimate produces no side effects
    const estRes = await request(app)
      .post('/api/v1/orders/estimate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });
    expect(estRes.status).toBe(200);
    expect(estRes.body.data.estimate.notional).toBe('1901.23');
    expect(estRes.body.data.estimate.canExecute).toBe(true);
    expect(await Order.countDocuments({ userId: userIdA })).toBe(0);

    // Buy 10 AAPL @ 190.1234 -> cash = 100000 - 1901.23 = 98098.77, avgCost = 190.1234
    const buy1 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-buy-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });
    expect(buy1.status).toBe(201);
    expect(buy1.body.data.order.status).toBe(ORDER_STATUSES.EXECUTED);
    expect(buy1.body.data.order.avgFillPrice).toBe('190.1234');

    let portfolio = await Portfolio.findOne({ userId: userIdA });
    expect(portfolio.toJSON().cash).toBe('98098.77');
    let holding = await Holding.findOne({ userId: userIdA, symbol: 'AAPL' });
    expect(holding.quantity).toBe(10);
    expect(holding.toJSON().avgCost).toBe('190.1234');

    // Buy 10 more @ 200.0000 -> avgCost = 195.0617
    controllable.state.prices.AAPL = '200.0000';
    app.locals.marketDataService.clearCaches();
    const buy2 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-buy-2')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });
    expect(buy2.status).toBe(201);

    holding = await Holding.findOne({ userId: userIdA, symbol: 'AAPL' });
    expect(holding.quantity).toBe(20);
    expect(holding.toJSON().avgCost).toBe('195.0617');

    // Sell 5 @ 210.0000 -> realized PnL = 74.69
    controllable.state.prices.AAPL = '210.0000';
    app.locals.marketDataService.clearCaches();
    const sell1 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-sell-1')
      .send({ symbol: 'AAPL', side: 'SELL', type: 'MARKET', quantity: 5 });
    expect(sell1.status).toBe(201);

    const sellTrade = await Trade.findOne({ orderId: sell1.body.data.order._id });
    expect(sellTrade.toJSON().realizedPnl).toBe('74.69');
    portfolio = await Portfolio.findOne({ userId: userIdA });
    expect(portfolio.toJSON().realizedPnl).toBe('74.69');

    const recon = await runReconciliation({ userId: userIdA, auditService });
    expect(recon.ok).toBe(true);
    expect(recon.mismatches).toEqual([]);
  });

  test('AC-TRD-2 & AC-TRD-3: rejects insufficient funds/shares without altering ledger or cash', async () => {
    await Portfolio.updateOne({ userId: userIdA }, { $set: { cash: '999.99' } });
    await mongoose.connection.db
      .collection('transactions')
      .deleteMany({ userId: new mongoose.Types.ObjectId(userIdA) });
    await Transaction.create({
      userId: userIdA,
      type: TRANSACTION_TYPES.INITIAL_CREDIT,
      amount: '999.99',
      balanceAfter: '999.99',
      reservedAfter: '0.00',
      sequence: 1,
    });

    controllable.state.prices.AAPL = '10.0000';
    app.locals.marketDataService.clearCaches();

    const failBuy = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-insuff-cash')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 100 });
    expect(failBuy.status).toBe(422);
    expect(failBuy.body.error.code).toBe('INSUFFICIENT_FUNDS');

    expect(await Transaction.countDocuments({ userId: userIdA })).toBe(1);
    expect((await Portfolio.findOne({ userId: userIdA })).toJSON().cash).toBe('999.99');
    expect(
      await Order.findOne({ userId: userIdA, status: ORDER_STATUSES.REJECTED }),
    ).not.toBeNull();
    expect(await AuditLog.findOne({ action: AUDIT_ACTIONS.ORDER_REJECTED })).not.toBeNull();

    const failSell = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-insuff-shares')
      .send({ symbol: 'AAPL', side: 'SELL', type: 'MARKET', quantity: 6 });
    expect(failSell.status).toBe(422);
    expect(failSell.body.error.code).toBe('INSUFFICIENT_SHARES');
  });

  test('AC-TRD-6 & PRD 20.10 Scenarios 3 & 6: limit order placement, stale skip, price-improved execution, and exactly-once', async () => {
    controllable.state.prices.AAPL = '100.0000';
    app.locals.marketDataService.clearCaches();

    const limitRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-limit-buy')
      .send({
        symbol: 'AAPL',
        side: 'BUY',
        type: 'LIMIT',
        quantity: 100,
        limitPrice: '95.0000',
        timeInForce: 'GTC',
      });
    expect(limitRes.status).toBe(201);
    expect(limitRes.body.data.order.status).toBe(ORDER_STATUSES.OPEN);
    expect(limitRes.body.data.order.reservedAmount).toBe('9500.00');

    let portfolio = await Portfolio.findOne({ userId: userIdA });
    expect(portfolio.toJSON().reservedCash).toBe('9500.00');
    expect((await runReconciliation({ userId: userIdA })).ok).toBe(true);

    // Price still above limit (98.00) -> stays OPEN
    controllable.state.prices.AAPL = '98.0000';
    app.locals.marketDataService.clearCaches();
    await runLimitMatcherCycle({ marketDataService: app.locals.marketDataService });
    expect((await Order.findById(limitRes.body.data.order._id)).status).toBe(ORDER_STATUSES.OPEN);

    // Price drops to 94.20 BUT feed is STALE -> must NOT execute (TR-STALE)
    controllable.state.prices.AAPL = '94.2000';
    controllable.state.isStale = true;
    app.locals.marketDataService.clearCaches();
    await runLimitMatcherCycle({ marketDataService: app.locals.marketDataService });
    expect((await Order.findById(limitRes.body.data.order._id)).status).toBe(ORDER_STATUSES.OPEN);

    // Fresh price 94.20 arrives; run TWO parallel matcher cycles -> executes ONCE at 94.20
    controllable.state.isStale = false;
    app.locals.marketDataService.clearCaches();
    await Promise.all([
      runLimitMatcherCycle({ marketDataService: app.locals.marketDataService, workerId: 'w1' }),
      runLimitMatcherCycle({ marketDataService: app.locals.marketDataService, workerId: 'w2' }),
    ]);

    const filled = await Order.findById(limitRes.body.data.order._id);
    expect(filled.status).toBe(ORDER_STATUSES.EXECUTED);
    expect(filled.toJSON().avgFillPrice).toBe('94.2000');
    expect(await Trade.countDocuments({ orderId: filled._id })).toBe(1);

    portfolio = await Portfolio.findOne({ userId: userIdA });
    expect(portfolio.toJSON().cash).toBe('90580.00');
    expect(portfolio.toJSON().reservedCash).toBe('0.00');
    expect((await runReconciliation({ userId: userIdA })).ok).toBe(true);

    // Cancelling already EXECUTED order returns 409
    const cancelFilled = await request(app)
      .delete(`/api/v1/orders/${filled._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cancelFilled.status).toBe(409);
    expect(cancelFilled.body.error.code).toBe('INVALID_STATE_TRANSITION');
  });

  test('Cancel, Expiry, Sell Limit, Idempotency (AC-TRD-5), Validation, and IDOR (AC-AZ-1)', async () => {
    controllable.state.prices.AAPL = '100.0000';
    app.locals.marketDataService.clearCaches();

    // Idempotency replay & conflict
    const first = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-key-same-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 10, limitPrice: '90.00' });
    expect(first.status).toBe(201);

    const replay = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-key-same-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 10, limitPrice: '90.00' });
    expect(replay.status).toBe(200);
    expect(replay.body.data.order._id).toBe(first.body.data.order._id);

    const conflict = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-key-same-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 20, limitPrice: '90.00' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // IDOR: User B cannot read or cancel User A's order (404)
    expect(
      (
        await request(app)
          .get(`/api/v1/orders/${first.body.data.order._id}`)
          .set('Authorization', `Bearer ${tokenB}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .delete(`/api/v1/orders/${first.body.data.order._id}`)
          .set('Authorization', `Bearer ${tokenB}`)
      ).status,
    ).toBe(404);

    // Cancel releases reservedCash
    const cancelRes = await request(app)
      .delete(`/api/v1/orders/${first.body.data.order._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order.status).toBe(ORDER_STATUSES.CANCELLED);
    expect((await Portfolio.findOne({ userId: userIdA })).toJSON().reservedCash).toBe('0.00');

    // Expiry job expires overdue order and releases reservation
    const expOrder = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-exp-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 5, limitPrice: '90.00' });
    await Order.updateOne(
      { _id: expOrder.body.data.order._id },
      { $set: { expiresAt: new Date(Date.now() - 60_000) } },
    );
    const expResult = await runOrderExpirerCycle({ tradingService: app.locals.tradingService });
    expect(expResult.expiredCount).toBe(1);
    expect((await Order.findById(expOrder.body.data.order._id)).status).toBe(
      ORDER_STATUSES.EXPIRED,
    );
    expect((await Portfolio.findOne({ userId: userIdA })).toJSON().reservedCash).toBe('0.00');

    // Validation & business rejection checks
    expect(
      (
        await request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${tokenA}`)
          .set('Idempotency-Key', 'idem-bad-qty')
          .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1.5 })
      ).status,
    ).toBe(400);

    // Fat-finger limit (> 50% away)
    const fatFinger = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-fat-finger')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 1, limitPrice: '10.00' });
    expect(fatFinger.status).toBe(422);
    expect(fatFinger.body.error.code).toBe('INVALID_LIMIT_PRICE');

    // Market closed rejection
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_closed' } });
    const closedRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-closed-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1 });
    expect(closedRes.status).toBe(422);
    expect(closedRes.body.error.code).toBe('MARKET_CLOSED');

    // Non-tradable symbol rejection
    await Stock.updateOne({ symbol: 'AAPL' }, { $set: { isTradable: false } });
    const notTradable = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-nontradable')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 1, limitPrice: '95.00' });
    expect(notTradable.status).toBe(422);
    expect(notTradable.body.error.code).toBe('SYMBOL_NOT_TRADABLE');
  });

  test('covers SELL LIMIT lock/cancel/execute, GET /orders filters, estimate states, max notional, and 50 open orders cap', async () => {
    controllable.state.prices.AAPL = '100.0000';
    app.locals.marketDataService.clearCaches();

    // Missing Idempotency-Key -> 400
    const missingKey = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1 });
    expect(missingKey.status).toBe(400);

    // Seed 10 AAPL shares
    await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'seed-sell-limit')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });

    // Place SELL LIMIT 4 @ 110.00 -> locks 4 shares
    const sellLimit1 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'sell-lim-1')
      .send({ symbol: 'AAPL', side: 'SELL', type: 'LIMIT', quantity: 4, limitPrice: '110.00' });
    expect(sellLimit1.status).toBe(201);
    expect((await Holding.findOne({ userId: userIdA, symbol: 'AAPL' })).lockedQuantity).toBe(4);

    // Cancel SELL LIMIT unlocks shares
    await request(app)
      .delete(`/api/v1/orders/${sellLimit1.body.data.order._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect((await Holding.findOne({ userId: userIdA, symbol: 'AAPL' })).lockedQuantity).toBe(0);

    // Place SELL LIMIT 10 @ 105.00 -> executes when price rises to 106.00 (deletes 0-qty holding)
    const sellLimit2 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'sell-lim-2')
      .send({ symbol: 'AAPL', side: 'SELL', type: 'LIMIT', quantity: 10, limitPrice: '105.00' });
    expect(sellLimit2.status).toBe(201);

    controllable.state.prices.AAPL = '106.0000';
    app.locals.marketDataService.clearCaches();
    await runLimitMatcherCycle({ marketDataService: app.locals.marketDataService });
    expect((await Order.findById(sellLimit2.body.data.order._id)).status).toBe(
      ORDER_STATUSES.EXECUTED,
    );
    expect(await Holding.findOne({ userId: userIdA, symbol: 'AAPL' })).toBeNull();

    // List orders with filters & getOrder
    const listRes = await request(app)
      .get('/api/v1/orders?status=EXECUTED&symbol=AAPL&side=SELL')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.orders.length).toBeGreaterThanOrEqual(1);

    const getRes = await request(app)
      .get(`/api/v1/orders/${sellLimit2.body.data.order._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(getRes.status).toBe(200);

    // Stale quote rejects MARKET order & reports PRICE_UNAVAILABLE on estimate
    controllable.state.isStale = true;
    app.locals.marketDataService.clearCaches();
    const staleEst = await request(app)
      .post('/api/v1/orders/estimate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1 });
    expect(staleEst.status).toBe(200);
    expect(staleEst.body.data.estimate.canExecute).toBe(false);
    expect(staleEst.body.data.estimate.reason).toBe('PRICE_UNAVAILABLE');

    const staleOrder = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-stale-mkt')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1 });
    expect(staleOrder.status).toBe(422);
    expect(staleOrder.body.error.code).toBe('PRICE_UNAVAILABLE');
    controllable.state.isStale = false;
    app.locals.marketDataService.clearCaches();

    // Max notional rejection (MARKET and LIMIT)
    const maxNotionalRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-max-notional')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 20000 });
    expect(maxNotionalRes.status).toBe(422);

    const maxNotionalLimitRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-max-notional-lim')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 20000, limitPrice: '100.00' });
    expect(maxNotionalLimitRes.status).toBe(422);

    // 50 open orders cap
    const openBatch = Array.from({ length: 50 }, () => ({
      userId: userIdA,
      symbol: 'AAPL',
      side: 'BUY',
      type: 'LIMIT',
      quantity: 1,
      limitPrice: '100.0000',
      status: ORDER_STATUSES.OPEN,
    }));
    await Order.insertMany(openBatch);

    const capRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-cap-51')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 1, limitPrice: '100.00' });
    expect(capRes.status).toBe(422);
    expect(capRes.body.error.code).toBe('TOO_MANY_OPEN_ORDERS');
  });

  test('covers estimate branches, limit rejections, rejected idempotency replay, date filters, and unverified account guard', async () => {
    controllable.state.prices.AAPL = '100.0000';
    app.locals.marketDataService.clearCaches();

    // Unknown symbol on order and estimate -> 404
    expect(
      (
        await request(app)
          .post('/api/v1/orders/estimate')
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ symbol: 'ZZZZ', side: 'BUY', type: 'MARKET', quantity: 1 })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${tokenA}`)
          .set('Idempotency-Key', 'idem-unknown-sym')
          .send({ symbol: 'ZZZZ', side: 'BUY', type: 'MARKET', quantity: 1 })
      ).status,
    ).toBe(404);

    // Estimate LIMIT order, SELL insufficient shares, BUY insufficient funds
    const estLimit = await request(app)
      .post('/api/v1/orders/estimate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 5000, limitPrice: '100.00' });
    expect(estLimit.status).toBe(200);
    expect(estLimit.body.data.estimate.canExecute).toBe(false);
    expect(estLimit.body.data.estimate.reason).toBe('INSUFFICIENT_FUNDS');

    const estSellNoShares = await request(app)
      .post('/api/v1/orders/estimate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'SELL', type: 'MARKET', quantity: 5 });
    expect(estSellNoShares.status).toBe(200);
    expect(estSellNoShares.body.data.estimate.reason).toBe('INSUFFICIENT_SHARES');

    // BUY LIMIT insufficient funds + SELL LIMIT insufficient shares
    const buyLimInsuff = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-buylim-insuff')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 5000, limitPrice: '100.00' });
    expect(buyLimInsuff.status).toBe(422);
    expect(buyLimInsuff.body.error.code).toBe('INSUFFICIENT_FUNDS');

    // Replaying same idempotencyKey of a REJECTED order returns 422 without duplicating
    const replayRejected = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-buylim-insuff')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 5000, limitPrice: '100.00' });
    expect(replayRejected.status).toBe(422);
    expect(replayRejected.body.error.code).toBe('INSUFFICIENT_FUNDS');

    const sellLimInsuff = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-selllim-insuff')
      .send({ symbol: 'AAPL', side: 'SELL', type: 'LIMIT', quantity: 5, limitPrice: '100.00' });
    expect(sellLimInsuff.status).toBe(422);
    expect(sellLimInsuff.body.error.code).toBe('INSUFFICIENT_SHARES');

    // Date range filter on GET /orders
    const nowIso = new Date().toISOString();
    const listDates = await request(app)
      .get(
        `/api/v1/orders?from=${encodeURIComponent('2020-01-01T00:00:00.000Z')}&to=${encodeURIComponent(nowIso)}`,
      )
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listDates.status).toBe(200);

    // Estimate MARKET_CLOSED and SYMBOL_NOT_TRADABLE
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_closed' } });
    const estClosed = await request(app)
      .post('/api/v1/orders/estimate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1 });
    expect(estClosed.body.data.estimate.reason).toBe('MARKET_CLOSED');

    await Stock.updateOne({ symbol: 'AAPL' }, { $set: { isTradable: false } });
    const estNotTradable = await request(app)
      .post('/api/v1/orders/estimate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1 });
    expect(estNotTradable.body.data.estimate.reason).toBe('SYMBOL_NOT_TRADABLE');

    // Unverified user blocked when REQUIRE_EMAIL_VERIFICATION=true
    const verifyApp = createApp(buildTestEnv({ REQUIRE_EMAIL_VERIFICATION: true }), {
      marketProvider: controllable.provider,
    });
    await expect(
      verifyApp.locals.tradingService.placeOrder({
        userId: userIdA,
        role: 'USER',
        emailVerified: false,
        idempotencyKey: 'idem-unverified-1',
        input: { symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1, timeInForce: 'DAY' },
        context: { requestId: 'r1', ip: '127.0.0.1', userAgent: 'ua' },
      }),
    ).rejects.toMatchObject({ httpStatus: 422, code: 'ACCOUNT_NOT_ACTIVE' });
  });

  test('Paper Trading Simulation Mode: preserves real market status, rejects when disabled, executes BUY/SELL labeled SIMULATED when enabled, validates funds/shares, and prevents duplicates', async () => {
    controllable.state.prices.AAPL = '150.0000';
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_closed' } });
    await Setting.updateOne(
      { key: 'paperTradingSimulationMode' },
      { $set: { value: false } },
      { upsert: true },
    );
    app.locals.marketDataService.clearCaches();

    // 1. Simulation mode disabled + Market closed -> preserves isOpen:false and rejects MARKET order
    const statusDisabled = await request(app)
      .get('/api/v1/market/status')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(statusDisabled.status).toBe(200);
    expect(statusDisabled.body.data.marketStatus.isOpen).toBe(false);
    expect(statusDisabled.body.data.marketStatus.session).toBe('CLOSED');
    expect(statusDisabled.body.data.marketStatus.simulationMode).toBe(false);

    const closedEst = await request(app)
      .post('/api/v1/orders/estimate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 5 });
    expect(closedEst.status).toBe(200);
    expect(closedEst.body.data.estimate.canExecute).toBe(false);
    expect(closedEst.body.data.estimate.reason).toBe('MARKET_CLOSED');

    const rejectedClosed = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-sim-disabled-closed')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 5 });
    expect(rejectedClosed.status).toBe(422);
    expect(rejectedClosed.body.error.code).toBe('MARKET_CLOSED');

    // 2. Enable simulation mode -> real market status STILL reports CLOSED while after-hours trading is enabled
    await Setting.updateOne(
      { key: 'paperTradingSimulationMode' },
      { $set: { value: true } },
      { upsert: true },
    );
    app.locals.marketDataService.clearCaches();

    const statusEnabled = await request(app)
      .get('/api/v1/market/status')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(statusEnabled.status).toBe(200);
    expect(statusEnabled.body.data.marketStatus.isOpen).toBe(false);
    expect(statusEnabled.body.data.marketStatus.session).toBe('CLOSED');
    expect(statusEnabled.body.data.marketStatus.simulationMode).toBe(true);

    const openEst = await request(app)
      .post('/api/v1/orders/estimate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });
    expect(openEst.status).toBe(200);
    expect(openEst.body.data.estimate.canExecute).toBe(true);
    expect(openEst.body.data.estimate.simulationMode).toBe(true);
    expect(openEst.body.data.estimate.priceSnapshot.source).toBe(PRICE_SOURCES.SIMULATED);

    // 3. Buying power validation still enforced in simulation mode
    const overBuy = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-sim-overbuy')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1000 });
    expect(overBuy.status).toBe(422);
    expect(overBuy.body.error.code).toBe('INSUFFICIENT_FUNDS');

    // 4. Execute BUY 10 AAPL @ 150.0000 after hours -> cash 98500.00, SIMULATED labeled
    const simBuy = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-sim-buy-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });
    expect(simBuy.status).toBe(201);
    expect(simBuy.body.data.order.status).toBe(ORDER_STATUSES.EXECUTED);
    expect(simBuy.body.data.order.executionSession).toBe('SIMULATED_AFTER_HOURS');
    expect(simBuy.body.data.order.priceSnapshot.source).toBe(PRICE_SOURCES.SIMULATED);

    // 5. Idempotency duplicate prevention replays original order without double debit
    const replayBuy = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-sim-buy-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 });
    expect(replayBuy.status).toBe(200);
    expect(replayBuy.body.data.order._id).toBe(simBuy.body.data.order._id);
    expect(await Trade.countDocuments({ userId: userIdA })).toBe(1);

    let portfolio = await Portfolio.findOne({ userId: userIdA });
    expect(portfolio.toJSON().cash).toBe('98500.00');
    let holding = await Holding.findOne({ userId: userIdA, symbol: 'AAPL' });
    expect(holding.quantity).toBe(10);
    expect(holding.toJSON().avgCost).toBe('150.0000');

    // 6. Insufficient shares validation still enforced in simulation mode
    const overSell = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-sim-oversell')
      .send({ symbol: 'AAPL', side: 'SELL', type: 'MARKET', quantity: 25 });
    expect(overSell.status).toBe(422);
    expect(overSell.body.error.code).toBe('INSUFFICIENT_SHARES');

    // 7. Execute SELL 4 AAPL @ 160.0000 after hours -> credits cash + realized PnL + reconciles cleanly
    controllable.state.prices.AAPL = '160.0000';
    app.locals.marketDataService.clearCaches();
    const simSell = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-sim-sell-1')
      .send({ symbol: 'AAPL', side: 'SELL', type: 'MARKET', quantity: 4 });
    expect(simSell.status).toBe(201);
    expect(simSell.body.data.order.status).toBe(ORDER_STATUSES.EXECUTED);
    expect(simSell.body.data.order.executionSession).toBe('SIMULATED_AFTER_HOURS');

    const trades = await Trade.find({ userId: userIdA }).sort({ executedAt: 1 });
    expect(trades).toHaveLength(2);
    expect(trades.every((t) => t.priceSource === PRICE_SOURCES.SIMULATED)).toBe(true);
    expect(trades.every((t) => t.executionSession === 'SIMULATED_AFTER_HOURS')).toBe(true);

    const txRows = await Transaction.find({ userId: userIdA }).sort({ sequence: 1 });
    expect(txRows[txRows.length - 1].description).toContain('[SIMULATED AFTER-HOURS]');

    portfolio = await Portfolio.findOne({ userId: userIdA });
    expect(portfolio.toJSON().cash).toBe('99140.00');
    expect(portfolio.toJSON().realizedPnl).toBe('40.00');
    expect((await runReconciliation({ userId: userIdA, auditService })).ok).toBe(true);

    // 8. Disabling simulation preference per user re-enforces MARKET_CLOSED restriction
    const optOut = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ preferences: { afterHoursSimulation: false } });
    expect(optOut.status).toBe(200);
    expect(optOut.body.data.user.preferences.afterHoursSimulation).toBe(false);

    const blockedByPref = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'idem-sim-pref-off')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 1 });
    expect(blockedByPref.status).toBe(422);
    expect(blockedByPref.body.error.code).toBe('MARKET_CLOSED');
  });
});

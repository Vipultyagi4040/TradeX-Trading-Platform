import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORDER_STATUSES } from '../../src/constants/orderStatus.js';
import { runReconciliation } from '../../src/jobs/reconciliation.job.js';
import {
  Holding,
  Order,
  Portfolio,
  Trade,
  Transaction,
  Watchlist,
} from '../../src/models/index.js';
import { seedDemoTraderIfMissing } from '../../src/scripts/seedAdmin.js';
import {
  DEMO_WATCHLIST_SYMBOLS,
  seedDemoPortfolioActivity,
} from '../../src/scripts/seedDemoData.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

describe('Demo Trader Idempotent Seeding & Portfolio Reconciliation', () => {
  let app;

  beforeAll(async () => {
    await startTestDb();
    await seedStocksAndSettings();
    const env = buildTestEnv({ MARKET_PROVIDER: 'mock' });
    app = createApp(env);
  });

  afterAll(async () => {
    await stopTestDb();
  });

  test('seeds 10 NSE watchlist items, 14 reconciled orders, 8 trades, 6 holdings, and 18 ledger entries idempotently', async () => {
    const first = await seedDemoTraderIfMissing({
      argon2Options: { memoryCost: 4096, timeCost: 2, parallelism: 1 },
    });
    expect(first.existed).toBe(false);

    const [orders1, trades1, holdings1, watch1, txs1] = await Promise.all([
      Order.find({ userId: first.userId }).lean(),
      Trade.find({ userId: first.userId }).lean(),
      Holding.find({ userId: first.userId }).lean(),
      Watchlist.find({ userId: first.userId }).lean(),
      Transaction.countDocuments({ userId: first.userId }),
    ]);

    expect(orders1).toHaveLength(14);
    expect(orders1.filter((o) => o.status === ORDER_STATUSES.EXECUTED)).toHaveLength(8);
    expect(orders1.filter((o) => o.status === ORDER_STATUSES.OPEN)).toHaveLength(3);
    expect(orders1.filter((o) => o.status === ORDER_STATUSES.CANCELLED)).toHaveLength(2);
    expect(orders1.filter((o) => o.status === ORDER_STATUSES.REJECTED)).toHaveLength(1);

    expect(trades1).toHaveLength(8);
    expect(trades1.filter((t) => t.side === 'BUY')).toHaveLength(6);
    expect(trades1.filter((t) => t.side === 'SELL')).toHaveLength(2);

    expect(holdings1).toHaveLength(6);
    expect(watch1).toHaveLength(10);
    expect(watch1.map((w) => w.symbol).sort()).toEqual([...DEMO_WATCHLIST_SYMBOLS].sort());
    expect(txs1).toBe(18);

    const portfolioDoc = await Portfolio.findOne({ userId: first.userId });
    expect(portfolioDoc.cash).toBe('102165.00');
    expect(portfolioDoc.reservedCash).toBe('218.50');

    // Calling seeder again must be idempotent without creating duplicate records
    const second = await seedDemoTraderIfMissing({
      argon2Options: { memoryCost: 4096, timeCost: 2, parallelism: 1 },
    });
    const third = await seedDemoPortfolioActivity(first.userId);
    expect(second.existed).toBe(true);
    expect(third.seeded).toBe(false);

    expect(await Transaction.countDocuments({ userId: first.userId })).toBe(18);
    expect(await Watchlist.countDocuments({ userId: first.userId })).toBe(10);

    // Reconciliation invariant check: portfolio.cash === sum(transactions.amount)
    const recon = await runReconciliation({ userId: first.userId });
    expect(recon.ok).toBe(true);
    expect(recon.mismatches).toEqual([]);

    // Login as demo trader and verify watchlist exchange + 6M performance & preferences persistence
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'trader@example.com', password: 'TraderPassword123!' });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.accessToken;

    const watchRes = await request(app)
      .get('/api/v1/watchlist')
      .set('Authorization', `Bearer ${token}`);
    expect(watchRes.status).toBe(200);
    expect(watchRes.body.data.items).toHaveLength(10);
    expect(watchRes.body.data.items[0].exchange).toBe('NSE');

    const perfRes = await request(app)
      .get('/api/v1/portfolio/performance?range=6M')
      .set('Authorization', `Bearer ${token}`);
    expect(perfRes.status).toBe(200);
    expect(perfRes.body.data.performance.points.length).toBeGreaterThanOrEqual(2);

    const prefRes = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        preferences: {
          theme: 'light',
          defaultOrderType: 'LIMIT',
          notifications: { orderFills: true, priceAlerts: false, sessionUpdates: true },
        },
      });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.data.user.preferences.defaultOrderType).toBe('LIMIT');
    expect(prefRes.body.data.user.preferences.notifications.priceAlerts).toBe(false);
  });

  test('does not overwrite existing real user activity', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'realuser@example.com',
      username: 'real_trader',
      displayName: 'Real Trader',
      password: 'TraderPassword123!',
    });
    expect(reg.status).toBe(201);
    const uid = reg.body.data.user._id;

    await Order.create({
      userId: uid,
      symbol: 'RELIANCE',
      side: 'BUY',
      type: 'MARKET',
      quantity: 2,
      filledQuantity: 2,
      status: ORDER_STATUSES.EXECUTED,
      avgFillPrice: '36.4000',
      idempotencyKey: 'user-real-order-1234',
    });

    const res = await seedDemoPortfolioActivity(uid);
    expect(res.seeded).toBe(false);
    expect(res.reason).toBe('real_activity_exists');
    expect(await Order.countDocuments({ userId: uid })).toBe(1);
    expect(await Watchlist.countDocuments({ userId: uid })).toBe(0);
  });
});

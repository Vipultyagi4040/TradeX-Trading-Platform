import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import {
  AUDIT_ACTIONS,
  ORDER_SIDES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PRICE_SOURCES,
} from '../../src/constants/orderStatus.js';
import { ROLES, USER_STATUSES } from '../../src/constants/roles.js';
import { runReconciliation } from '../../src/jobs/reconciliation.job.js';
import { AuditLog, Holding, Order, Setting, Trade, User } from '../../src/models/index.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { hashPassword, signAdminReauthToken } from '../../src/utils/crypto.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

const STRONG_PW = 'CorrectHorse!BatteryStaple99';

function makeAdminTestProvider() {
  const state = { price: '100.0000' };
  const provider = {
    async getQuote(symbol) {
      return {
        symbol: symbol.toUpperCase(),
        price: state.price,
        previousClose: state.price,
        change: '0.0000',
        changePercent: '0.00',
        open: state.price,
        high: state.price,
        low: state.price,
        volume: 1_000_000,
        marketCap: '1000000000.00',
        asOf: new Date().toISOString(),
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

describe('Phase 9: Admin RBAC Matrix, User/Stock/Order/Settings Mgmt, Suspicious Activity & Audit', () => {
  let app;
  let env;
  let adminToken;
  let adminId;
  let userToken;
  let userId;
  let userRefreshCookie;
  let probeToken;
  let probeUserId;

  beforeAll(async () => {
    await startTestDb('tradex_admin_test');
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await seedStocksAndSettings();
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_open' } });

    env = buildTestEnv();
    const { provider } = makeAdminTestProvider();
    app = createApp(env, {
      marketProvider: provider,
      rateLimitOverrides: { adminMax: 500, orderMax: 500, globalMax: 2000 },
    });

    const passwordHash = await hashPassword(STRONG_PW, env);
    const adminDoc = await User.create({
      email: 'admin@tradex.test',
      username: 'tradex_admin',
      displayName: 'Platform Admin',
      passwordHash,
      role: ROLES.ADMIN,
      status: USER_STATUSES.ACTIVE,
      emailVerifiedAt: new Date(),
    });
    adminId = adminDoc._id.toString();

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@tradex.test',
      password: STRONG_PW,
    });
    adminToken = adminLogin.body.data.accessToken;

    const regUser = await request(app).post('/api/v1/auth/register').send({
      email: 'trader@tradex.test',
      username: 'trader_one',
      displayName: 'Trader One',
      password: STRONG_PW,
    });
    userToken = regUser.body.data.accessToken;
    userId = regUser.body.data.user._id;
    userRefreshCookie = regUser.headers['set-cookie']?.[0];

    const regProbe = await request(app).post('/api/v1/auth/register').send({
      email: 'probe@tradex.test',
      username: 'probe_user',
      displayName: 'Probe User',
      password: STRONG_PW,
    });
    probeToken = regProbe.body.data.accessToken;
    probeUserId = regProbe.body.data.user._id;
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  test('AC-AZ-2: admin authz matrix denies unauth (401) and USER (403 + ACCESS_DENIED) across every admin route, and enforces 405', async () => {
    const adminRoutes = [
      {
        method: 'post',
        path: '/api/v1/admin/reauth',
        body: { password: STRONG_PW },
        badMethod: 'get',
      },
      { method: 'get', path: '/api/v1/admin/stats', badMethod: 'post' },
      { method: 'get', path: '/api/v1/admin/users', badMethod: 'post' },
      { method: 'get', path: `/api/v1/admin/users/${userId}`, badMethod: 'delete' },
      {
        method: 'patch',
        path: `/api/v1/admin/users/${userId}/status`,
        body: { status: 'SUSPENDED', reason: 'Matrix check' },
        badMethod: 'get',
      },
      {
        method: 'patch',
        path: `/api/v1/admin/users/${userId}/role`,
        body: { role: 'USER', password: STRONG_PW },
        badMethod: 'get',
      },
      { method: 'post', path: `/api/v1/admin/users/${userId}/revoke-sessions`, badMethod: 'get' },
      { method: 'get', path: `/api/v1/admin/users/${userId}/portfolio`, badMethod: 'post' },
      { method: 'get', path: `/api/v1/admin/users/${userId}/orders`, badMethod: 'post' },
      {
        method: 'post',
        path: `/api/v1/admin/users/${userId}/adjust-balance`,
        body: { amount: '100.00', reason: 'Bonus credit' },
        badMethod: 'get',
      },
      { method: 'get', path: '/api/v1/admin/stocks', badMethod: 'delete' },
      {
        method: 'post',
        path: '/api/v1/admin/stocks',
        body: { symbol: 'PLTR', name: 'Palantir Technologies', sector: 'Technology' },
        badMethod: 'delete',
      },
      {
        method: 'patch',
        path: '/api/v1/admin/stocks/AAPL',
        body: { sector: 'Consumer Tech' },
        badMethod: 'get',
      },
      {
        method: 'patch',
        path: '/api/v1/admin/stocks/MSFT/trading',
        body: { isTradable: false, reason: 'Maintenance halt' },
        badMethod: 'get',
      },
      { method: 'get', path: '/api/v1/admin/orders', badMethod: 'post' },
      { method: 'get', path: '/api/v1/admin/audit-logs', badMethod: 'post' },
      { method: 'get', path: '/api/v1/admin/suspicious', badMethod: 'post' },
      { method: 'get', path: '/api/v1/admin/settings', badMethod: 'delete' },
      {
        method: 'patch',
        path: '/api/v1/admin/settings',
        body: { commission: '1.00', password: STRONG_PW },
        badMethod: 'delete',
      },
    ];

    for (const route of adminRoutes) {
      const agent = request(app);
      const unauthRes = await agent[route.method](route.path).send(route.body);
      expect(unauthRes.status).toBe(401);

      const userReq = agent[route.method](route.path).set('Authorization', `Bearer ${probeToken}`);
      const userRes = await userReq.send(route.body);
      expect(userRes.status).toBe(403);

      const badMethodReq = agent[route.badMethod](route.path);
      const method405 = await badMethodReq.set('Authorization', `Bearer ${adminToken}`);
      expect(method405.status).toBe(405);
      expect(method405.headers.allow).toBeDefined();

      const adminReq = agent[route.method](route.path).set('Authorization', `Bearer ${adminToken}`);
      const adminRes = await adminReq.send(route.body);
      expect(adminRes.status).toBeGreaterThanOrEqual(200);
      expect(adminRes.status).toBeLessThan(300);
    }

    const deniedCount = await AuditLog.countDocuments({
      actorId: probeUserId,
      action: AUDIT_ACTIONS.ACCESS_DENIED,
    });
    expect(deniedCount).toBe(adminRoutes.length);
  });

  test('PRD 20.10 Scenario 5 & SEC-AZ-6: suspend user cancels OPEN orders, releases reservations, revokes sessions, prevents self/last-admin actions', async () => {
    // 1. Trader buys 10 AAPL @ 100.00 (cost 1000, cash 99000), then places BUY LIMIT + SELL LIMIT
    expect(
      (
        await request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${userToken}`)
          .set('Idempotency-Key', 'idem-adm-buy-1')
          .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 10 })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${userToken}`)
          .set('Idempotency-Key', 'idem-adm-lim-buy')
          .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 5, limitPrice: '80.00' })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${userToken}`)
          .set('Idempotency-Key', 'idem-adm-lim-sell')
          .send({ symbol: 'AAPL', side: 'SELL', type: 'LIMIT', quantity: 4, limitPrice: '120.00' })
      ).status,
    ).toBe(201);

    // 2. SEC-AZ-6 self-suspension & self-demotion forbidden
    const selfSuspend = await request(app)
      .patch(`/api/v1/admin/users/${adminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', reason: 'Self test' });
    expect(selfSuspend.status).toBe(409);

    const selfDemote = await request(app)
      .patch(`/api/v1/admin/users/${adminId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'USER', password: STRONG_PW });
    expect(selfDemote.status).toBe(409);

    // Also test last-remaining-active-admin service guard directly
    const actorAltId = new mongoose.Types.ObjectId().toString();
    const altReauth = signAdminReauthToken(actorAltId, env).token;
    await expect(
      app.locals.adminService.updateUserStatus(
        actorAltId,
        ROLES.ADMIN,
        adminId,
        { status: USER_STATUSES.SUSPENDED, reason: 'Force guard check' },
        {},
      ),
    ).rejects.toMatchObject({ httpStatus: 409 });

    await expect(
      app.locals.adminService.updateUserRole(
        actorAltId,
        ROLES.ADMIN,
        adminId,
        { role: ROLES.USER },
        altReauth,
        {},
      ),
    ).rejects.toMatchObject({ httpStatus: 409 });

    // 3. Suspend trader -> OPEN orders cancelled, reservations released, tokens revoked, USER_SUSPENDED logged
    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${userId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', reason: 'Policy violation review' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.user.status).toBe(USER_STATUSES.SUSPENDED);

    expect(await Order.countDocuments({ userId, status: ORDER_STATUSES.OPEN })).toBe(0);
    expect(await Order.countDocuments({ userId, status: ORDER_STATUSES.CANCELLED })).toBe(2);

    const holding = await Holding.findOne({ userId, symbol: 'AAPL' });
    expect(holding.lockedQuantity).toBe(0);
    expect((await runReconciliation({ userId })).ok).toBe(true);

    // Existing access token fails immediately (401) and refresh fails
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${userToken}`))
        .status,
    ).toBe(401);
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Cookie', userRefreshCookie);
    expect(refreshRes.status).toBe(401);

    // 4. Reactivate trader -> USER_REACTIVATED logged
    const reactivateRes = await request(app)
      .patch(`/api/v1/admin/users/${userId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE', reason: 'Cleared review' });
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.data.user.status).toBe(USER_STATUSES.ACTIVE);

    // Deactivated user status modification returns 409
    await User.updateOne({ _id: userId }, { $set: { status: USER_STATUSES.DEACTIVATED } });
    const deactivatedEdit = await request(app)
      .patch(`/api/v1/admin/users/${userId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE', reason: 'Should fail' });
    expect(deactivatedEdit.status).toBe(409);
  });

  test('re-auth, role promotion/demotion, user inspection audit logs, session revocation, and balance adjustments', async () => {
    // Missing/wrong re-auth fails cleanly
    expect(
      (
        await request(app)
          .post('/api/v1/admin/reauth')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ password: 'WrongPassword!123456' })
      ).status,
    ).toBe(401);

    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/users/${userId}/role`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ role: 'ADMIN' })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/users/${userId}/role`)
          .set('Authorization', `Bearer ${adminToken}`)
          .set('X-Admin-Reauth', 'forged.invalid.token')
          .send({ role: 'ADMIN' })
      ).status,
    ).toBe(403);

    const reauthRes = await request(app)
      .post('/api/v1/admin/reauth')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ password: STRONG_PW });
    expect(reauthRes.status).toBe(200);
    const { reauthToken } = reauthRes.body.data;

    const promoteRes = await request(app)
      .patch(`/api/v1/admin/users/${userId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-Admin-Reauth', reauthToken)
      .send({ role: 'ADMIN' });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.data.user.role).toBe(ROLES.ADMIN);

    // Search users, view detail/portfolio/orders (all audited)
    const searchRes = await request(app)
      .get('/api/v1/admin/users?q=trader&role=ADMIN&status=ACTIVE')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.users).toHaveLength(1);

    expect(
      (
        await request(app)
          .get(`/api/v1/admin/users/${userId}`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/v1/admin/users/${userId}/portfolio`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/v1/admin/users/${userId}/orders`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);

    const viewAudits = await AuditLog.countDocuments({
      actorId: adminId,
      action: AUDIT_ACTIONS.ADMIN_VIEW_USER_DATA,
      targetId: userId,
    });
    expect(viewAudits).toBe(3);

    // Virtual balance adjustment + negative over-debit guard + reconciliation
    const adjCredit = await request(app)
      .post(`/api/v1/admin/users/${userId}/adjust-balance`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: '5000.00', reason: 'Contest prize credit' });
    expect(adjCredit.status).toBe(200);
    expect(adjCredit.body.data.portfolio.cash).toBe('105000.00');
    expect(adjCredit.body.data.portfolio.netAdjustments).toBe('5000.00');

    const overDebit = await request(app)
      .post(`/api/v1/admin/users/${userId}/adjust-balance`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: '-200000.00', reason: 'Should reject negative balance' });
    expect(overDebit.status).toBe(422);

    expect((await runReconciliation({ userId })).ok).toBe(true);

    // Revoke user sessions + audit
    const revokeRes = await request(app)
      .post(`/api/v1/admin/users/${userId}/revoke-sessions`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revokeRes.status).toBe(204);
    expect(
      await AuditLog.findOne({ action: AUDIT_ACTIONS.SESSIONS_REVOKED, targetId: userId }),
    ).not.toBeNull();
  });

  test('stock management, disabling trading cancels OPEN orders (with re-auth), settings, audit filters & suspicious activity', async () => {
    // 1. Create stock & duplicate check
    const createStock = await request(app)
      .post('/api/v1/admin/stocks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ symbol: 'COIN', name: 'Coinbase Global', sector: 'Financials' });
    expect(createStock.status).toBe(201);

    const dupStock = await request(app)
      .post('/api/v1/admin/stocks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ symbol: 'COIN', name: 'Coinbase Global' });
    expect(dupStock.status).toBe(409);

    expect(
      (
        await request(app)
          .get('/api/v1/admin/stocks?q=COIN&isActive=true&isTradable=true')
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);

    // 2. User places OPEN BUY LIMIT on AAPL -> disabling AAPL trading requires re-auth and cancels OPEN order
    expect(
      (
        await request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${userToken}`)
          .set('Idempotency-Key', 'idem-halt-lim-1')
          .send({ symbol: 'AAPL', side: 'BUY', type: 'LIMIT', quantity: 10, limitPrice: '80.00' })
      ).status,
    ).toBe(201);

    const haltNoReauth = await request(app)
      .patch('/api/v1/admin/stocks/AAPL/trading')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isTradable: false, reason: 'Regulatory halt' });
    expect(haltNoReauth.status).toBe(403);

    const haltWithReauth = await request(app)
      .patch('/api/v1/admin/stocks/AAPL/trading')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isTradable: false, reason: 'Regulatory halt', password: STRONG_PW });
    expect(haltWithReauth.status).toBe(200);
    expect(haltWithReauth.body.data.cancelledOrdersCount).toBe(1);
    expect(haltWithReauth.body.data.stock.isTradable).toBe(false);
    expect((await runReconciliation({ userId })).ok).toBe(true);

    // Re-enable trading (no open orders -> succeeds without reauth)
    const resumeTrading = await request(app)
      .patch('/api/v1/admin/stocks/AAPL/trading')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isTradable: true, reason: 'Halt lifted' });
    expect(resumeTrading.status).toBe(200);
    expect(resumeTrading.body.data.stock.isTradable).toBe(true);

    // 3. System settings update with re-auth + audit log diff
    const settingsRes = await request(app)
      .patch('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        commission: '1.50',
        registrationEnabled: false,
        suspiciousNotionalThreshold: '25000.00',
        password: STRONG_PW,
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.settings.commission).toBe('1.50');
    expect(settingsRes.body.data.settings.registrationEnabled).toBe(false);

    // 4. Seed suspicious patterns (high order rate >30, high reject >20, large notional >25000, churn >10 pairs)
    const now = new Date();
    const uid = new mongoose.Types.ObjectId(userId);
    const rateOrders = Array.from({ length: 32 }, (_, idx) => ({
      userId: uid,
      symbol: 'MSFT',
      side: ORDER_SIDES.BUY,
      type: ORDER_TYPES.MARKET,
      quantity: idx === 0 ? 400 : 1,
      filledQuantity: idx === 0 ? 400 : 1,
      avgFillPrice: '100.0000',
      status: ORDER_STATUSES.EXECUTED,
      idempotencyKey: `susp-rate-${idx}-${Date.now()}`,
      createdAt: now,
    }));
    const rejectOrders = Array.from({ length: 21 }, (_, idx) => ({
      userId: uid,
      symbol: 'MSFT',
      side: ORDER_SIDES.BUY,
      type: ORDER_TYPES.MARKET,
      quantity: 1,
      status: ORDER_STATUSES.REJECTED,
      rejectReason: 'INSUFFICIENT_FUNDS',
      idempotencyKey: `susp-rej-${idx}-${Date.now()}`,
      createdAt: now,
    }));
    await Order.insertMany([...rateOrders, ...rejectOrders]);

    const dummyOrderId = new mongoose.Types.ObjectId();
    const churnTrades = [];
    for (let i = 0; i < 11; i += 1) {
      churnTrades.push(
        {
          orderId: dummyOrderId,
          userId: uid,
          symbol: 'NVDA',
          side: ORDER_SIDES.BUY,
          quantity: 1,
          price: '100.0000',
          notional: '100.00',
          executedAt: now,
          priceSource: PRICE_SOURCES.SIMULATED,
          executionId: `churn-b-${i}-${Date.now()}`,
        },
        {
          orderId: dummyOrderId,
          userId: uid,
          symbol: 'NVDA',
          side: ORDER_SIDES.SELL,
          quantity: 1,
          price: '100.0000',
          notional: '100.00',
          executedAt: now,
          priceSource: PRICE_SOURCES.SIMULATED,
          executionId: `churn-s-${i}-${Date.now()}`,
        },
      );
    }
    await Trade.insertMany(churnTrades);

    const suspRes = await request(app)
      .get('/api/v1/admin/suspicious')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(suspRes.status).toBe(200);
    const rules = new Set(suspRes.body.data.flags.map((f) => f.rule));
    expect(rules.has('HIGH_ORDER_RATE')).toBe(true);
    expect(rules.has('HIGH_REJECT_RATE')).toBe(true);
    expect(rules.has('LARGE_NOTIONAL_ORDER')).toBe(true);
    expect(rules.has('RAPID_CHURN')).toBe(true);

    // Second scan verifies persisted SUSPICIOUS_ACTIVITY audit entries are returned
    const suspSecond = await request(app)
      .get('/api/v1/admin/suspicious')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(suspSecond.status).toBe(200);
    expect(suspSecond.body.data.auditEntries.length).toBeGreaterThanOrEqual(1);

    // Stats, order filters, and audit log filters
    const statsRes = await request(app)
      .get('/api/v1/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.stats.orders.executed).toBeGreaterThanOrEqual(32);

    const ordersFilter = await request(app)
      .get(`/api/v1/admin/orders?userId=${userId}&symbol=MSFT&side=BUY&status=EXECUTED`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ordersFilter.status).toBe(200);
    expect(ordersFilter.body.meta.total).toBe(32);

    const auditsRes = await request(app)
      .get(`/api/v1/admin/audit-logs?actorId=${adminId}&action=SETTINGS_CHANGED`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditsRes.status).toBe(200);
    expect(auditsRes.body.meta.total).toBe(1);
    expect(auditsRes.body.data.auditLogs[0].metadata.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'commission', oldValue: '0.00', newValue: '1.50' }),
      ]),
    );
  });

  test('404 handling across missing users/stocks/portfolios in admin endpoints', async () => {
    const missingId = new mongoose.Types.ObjectId().toString();
    expect(
      (
        await request(app)
          .get(`/api/v1/admin/users/${missingId}`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/users/${missingId}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: 'SUSPENDED', reason: 'Missing user test' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/users/${missingId}/role`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ role: 'ADMIN', password: STRONG_PW })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/admin/users/${missingId}/revoke-sessions`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/v1/admin/users/${missingId}/portfolio`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/v1/admin/users/${missingId}/orders`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/admin/users/${missingId}/adjust-balance`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ amount: '10.00', reason: 'Missing portfolio test' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch('/api/v1/admin/stocks/ZZZZ')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ name: 'Missing' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch('/api/v1/admin/stocks/ZZZZ/trading')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ isTradable: false, reason: 'Missing symbol' })
      ).status,
    ).toBe(404);
  });
});

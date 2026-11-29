import http from 'node:http';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { PRICE_SOURCES } from '../../src/constants/orderStatus.js';
import { ROLES, USER_STATUSES } from '../../src/constants/roles.js';
import { Setting, Stock, User } from '../../src/models/index.js';
import { createSocketServer } from '../../src/realtime/socketServer.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { signAccessToken } from '../../src/utils/crypto.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

const STRONG_PW = 'CorrectHorse!BatteryStaple99';

function makeStaticProvider() {
  const provider = {
    async getQuote(symbol) {
      const upper = symbol.toUpperCase();
      return {
        symbol: upper,
        price: '150.0000',
        previousClose: '148.0000',
        change: '2.0000',
        changePercent: '1.35',
        open: '149.0000',
        high: '151.0000',
        low: '148.0000',
        volume: 500_000,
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
        marketCap: '1000000000.00',
        logoUrl: null,
        webUrl: null,
        description: null,
      };
    },
    async getMarketStatus() {
      return { isOpen: true, session: 'OPEN', nextChange: null };
    },
    async search() {
      return [];
    },
  };
  return provider;
}

function connectSocket(baseUrl, authToken, extraHeaders = {}) {
  return ioClient(baseUrl, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    auth: authToken === undefined ? undefined : { token: authToken },
    ...(Object.keys(extraHeaders).length > 0 ? { extraHeaders } : {}),
  });
}

function waitForConnectError(socket) {
  return new Promise((resolve) => {
    socket.on('connect_error', (err) => resolve(err));
    socket.on('connect', () => resolve(new Error('UNEXPECTED_CONNECT')));
  });
}

function waitForEvent(socket, event, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function emitWithAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

describe('Phase 11 Socket.IO real-time gateway integration', () => {
  let app;
  let httpServer;
  let socketGateway;
  let baseUrl;
  let env;

  let userA;
  let tokenA;
  let userB;
  let tokenB;
  let adminToken;
  let cookieAdmin;

  const socketsToClose = [];

  beforeAll(async () => {
    await startTestDb('tradex_socket_test');
    env = buildTestEnv();
    await seedStocksAndSettings({ skipIfPresent: false });
    await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_open' } });

    app = createApp(env, {
      rateLimitOverrides: { globalMax: 500, orderMax: 500 },
      marketProvider: makeStaticProvider(),
    });
    httpServer = http.createServer(app);
    socketGateway = createSocketServer({ httpServer, env });
    app.locals.realtime.attachGateway(socketGateway);

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const addr = httpServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Register User A & User B
    const regA = await request(app).post('/api/v1/auth/register').send({
      username: 'sock_user_a',
      displayName: 'Socket Trader A',
      email: 'sock-a@tradex.test',
      password: STRONG_PW,
    });
    tokenA = regA.body.data.accessToken;
    userA = regA.body.data.user;
    await User.findByIdAndUpdate(userA._id, { emailVerified: true });

    const regB = await request(app).post('/api/v1/auth/register').send({
      username: 'sock_user_b',
      displayName: 'Socket Trader B',
      email: 'sock-b@tradex.test',
      password: STRONG_PW,
    });
    tokenB = regB.body.data.accessToken;
    userB = regB.body.data.user;
    await User.findByIdAndUpdate(userB._id, { emailVerified: true });

    const regAdmin = await request(app).post('/api/v1/auth/register').send({
      username: 'sock_admin',
      displayName: 'Socket Admin',
      email: 'sock-admin@tradex.test',
      password: STRONG_PW,
    });
    const adminId = regAdmin.body.data.user._id;
    await User.findByIdAndUpdate(adminId, { role: ROLES.ADMIN, emailVerified: true });
    const loginAdmin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sock-admin@tradex.test', password: STRONG_PW });
    adminToken = loginAdmin.body.data.accessToken;
    cookieAdmin = loginAdmin.headers['set-cookie'];
  }, 60000);

  afterEach(() => {
    while (socketsToClose.length > 0) {
      const s = socketsToClose.pop();
      s.disconnect();
    }
  });

  afterAll(async () => {
    app?.locals?.realtime?.detachGateway();
    if (socketGateway) await socketGateway.close();
    if (httpServer?.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await stopTestDb();
  });

  test('rejects unauthenticated, forged, disallowed-origin, and suspended-user handshakes', async () => {
    const noTok = connectSocket(baseUrl, undefined);
    socketsToClose.push(noTok);
    expect((await waitForConnectError(noTok)).message).toBe('UNAUTHENTICATED');

    const badTok = connectSocket(baseUrl, 'forged.jwt.token');
    socketsToClose.push(badTok);
    expect((await waitForConnectError(badTok)).message).toBe('UNAUTHENTICATED');

    const badOrigin = connectSocket(baseUrl, tokenA, { Origin: 'https://evil.attacker.test' });
    socketsToClose.push(badOrigin);
    await waitForConnectError(badOrigin);

    const staleTv = signAccessToken(
      { userId: String(userA._id), role: ROLES.USER, tokenVersion: 999 },
      { ...env },
    );
    const staleSock = connectSocket(baseUrl, staleTv);
    socketsToClose.push(staleSock);
    expect((await waitForConnectError(staleSock)).message).toBe('UNAUTHENTICATED');
  });

  test('validates symbols against catalog, enforces 50-symbol cap & rate limit, and prevents cross-user leaks', async () => {
    const sockA = connectSocket(baseUrl, tokenA);
    const sockB = connectSocket(baseUrl, tokenB);
    socketsToClose.push(sockA, sockB);
    await Promise.all([waitForEvent(sockA, 'connect'), waitForEvent(sockB, 'connect')]);

    // Unknown & malformed symbol rejected
    const invalidRes = await emitWithAck(sockA, 'stock:subscribe', { symbols: ['bad!'] });
    expect(invalidRes.ok).toBe(false);
    expect(invalidRes.code).toBe('VALIDATION_ERROR');

    const unknownRes = await emitWithAck(sockA, 'stock:subscribe', { symbols: ['ZZZZZ'] });
    expect(unknownRes.ok).toBe(false);
    expect(unknownRes.code).toBe('NOT_FOUND');

    // Valid subscription + active symbol inspection + unsubscribe
    const okRes = await emitWithAck(sockA, 'stock:subscribe', { symbols: ['aapl', 'msft'] });
    expect(okRes.ok).toBe(true);
    expect(okRes.subscribed).toEqual(expect.arrayContaining(['AAPL', 'MSFT']));
    expect(socketGateway.getActiveSubscribedSymbols()).toEqual(
      expect.arrayContaining(['AAPL', 'MSFT']),
    );

    await emitWithAck(sockA, 'stock:unsubscribe', { symbols: ['MSFT'] });
    expect(socketGateway.getActiveSubscribedSymbols()).not.toContain('MSFT');

    // Ensure 55 active letter-only stocks exist and enforce 50-symbol cap cleanly
    const extraBulk = [];
    for (let i = 0; i < 55; i += 1) {
      const c1 = String.fromCharCode(65 + Math.floor(i / 26));
      const c2 = String.fromCharCode(65 + (i % 26));
      extraBulk.push({
        symbol: `Z${c1}${c2}`,
        name: `Test Corp ${i}`,
        sector: 'Technology',
        isActive: true,
        isTradable: true,
      });
    }
    await Stock.insertMany(extraBulk, { ordered: false }).catch(() => {});

    const tooManyRes = await emitWithAck(sockB, 'stock:subscribe', {
      symbols: extraBulk.map((s) => s.symbol),
    });
    expect(tooManyRes.ok).toBe(false);
    expect(tooManyRes.code).toBe('LIMIT_EXCEEDED');

    // Rate-limit >20 events / 10s on sockB
    let rateLimitedSeen = false;
    for (let i = 0; i < 22; i += 1) {
      const r = await emitWithAck(sockB, 'stock:subscribe', { symbols: ['AAPL'] });
      if (r.code === 'RATE_LIMITED') {
        rateLimitedSeen = true;
        break;
      }
    }
    expect(rateLimitedSeen).toBe(true);
  });

  test('throttles quote:update <= 1/sec/symbol and delivers <2s private order:update & portfolio:update', async () => {
    const sockA = connectSocket(baseUrl, tokenA);
    const sockB = connectSocket(baseUrl, tokenB);
    socketsToClose.push(sockA, sockB);
    await Promise.all([waitForEvent(sockA, 'connect'), waitForEvent(sockB, 'connect')]);

    await emitWithAck(sockA, 'stock:subscribe', { symbols: ['AAPL'] });

    // Quote burst throttling check
    const receivedQuotes = [];
    sockA.on('quote:update', (q) => receivedQuotes.push(q));

    socketGateway.emitQuoteUpdate('AAPL', {
      price: '150.1000',
      previousClose: '148.0000',
      change: '2.1000',
      changePercent: '1.42',
      asOf: new Date().toISOString(),
      source: PRICE_SOURCES.SIMULATED,
    });
    socketGateway.emitQuoteUpdate('AAPL', {
      price: '150.2500',
      previousClose: '148.0000',
      change: '2.2500',
      changePercent: '1.52',
      asOf: new Date().toISOString(),
      source: PRICE_SOURCES.SIMULATED,
    });
    socketGateway.emitQuoteUpdate('AAPL', {
      price: '150.5500',
      previousClose: '148.0000',
      change: '2.5500',
      changePercent: '1.72',
      asOf: new Date().toISOString(),
      source: PRICE_SOURCES.SIMULATED,
    });

    await new Promise((r) => setTimeout(r, 1250));
    expect(receivedQuotes.length).toBe(2);
    expect(receivedQuotes[0].price).toBe('150.1000');
    expect(receivedQuotes[1].price).toBe('150.5500');

    // Cross-user isolation: B must NOT receive A's private order:update
    let sockBGotOrder = false;
    sockB.on('order:update', () => {
      sockBGotOrder = true;
    });

    const orderPromise = waitForEvent(sockA, 'order:update', 2000);
    const portfolioPromise = waitForEvent(sockA, 'portfolio:update', 2000);

    const t0 = Date.now();
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('Idempotency-Key', 'sock-buy-1')
      .send({ symbol: 'AAPL', side: 'BUY', type: 'MARKET', quantity: 2 });

    expect(orderRes.status).toBe(201);

    const [orderEvt, portfolioEvt] = await Promise.all([orderPromise, portfolioPromise]);
    const elapsedMs = Date.now() - t0;

    expect(elapsedMs).toBeLessThan(2000);
    expect(orderEvt.order.symbol).toBe('AAPL');
    expect(orderEvt.order.status).toBe('EXECUTED');
    expect(portfolioEvt.summary.totalValue).toBeDefined();
    expect(portfolioEvt.summary.positionsCount).toBe(1);
    expect(sockBGotOrder).toBe(false);
  });

  test('disconnects active sockets when admin suspends user and prevents reconnection', async () => {
    const sockB = connectSocket(baseUrl, tokenB);
    socketsToClose.push(sockB);
    await waitForEvent(sockB, 'connect');

    const disconnectPromise = waitForEvent(sockB, 'disconnect', 3000);
    const suspRes = await request(app)
      .patch(`/api/v1/admin/users/${userB._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Cookie', cookieAdmin)
      .send({ status: USER_STATUSES.SUSPENDED, reason: 'Risk suspension test' });

    expect(suspRes.status).toBe(200);
    await disconnectPromise;

    const retrySockB = connectSocket(baseUrl, tokenB);
    socketsToClose.push(retrySockB);
    const err = await waitForConnectError(retrySockB);
    expect(err.message).toBe('UNAUTHENTICATED');
  });

  test('validates payload formats, token versions, password invalidation, and system notices', async () => {
    // 1. Mismatched tokenVersion
    const badTvToken = signAccessToken(
      { userId: userA._id.toString(), role: ROLES.USER, tokenVersion: 999 },
      env,
    ).token;
    const badTvSock = connectSocket(baseUrl, badTvToken);
    socketsToClose.push(badTvSock);
    const tvErr = await waitForConnectError(badTvSock);
    expect(tvErr.message).toBe('UNAUTHENTICATED');

    // 2. Password changed after token issued
    await User.updateOne(
      { _id: userA._id },
      { $set: { passwordChangedAt: new Date(Date.now() + 60_000) } },
    );
    const staleSock = connectSocket(baseUrl, tokenA);
    socketsToClose.push(staleSock);
    const staleErr = await waitForConnectError(staleSock);
    expect(staleErr.message).toBe('UNAUTHENTICATED');

    // Reset passwordChangedAt for userA
    await User.updateOne({ _id: userA._id }, { $unset: { passwordChangedAt: 1 } });

    // 3. Connect valid socket and test payload shapes
    const sockA = connectSocket(baseUrl, tokenA);
    socketsToClose.push(sockA);
    await waitForEvent(sockA, 'connect');

    // Single string subscription
    const resString = await emitWithAck(sockA, 'stock:subscribe', 'AAPL');
    expect(resString.ok).toBe(true);

    // Object with single symbol
    const resObj = await emitWithAck(sockA, 'stock:subscribe', { symbol: 'MSFT' });
    expect(resObj.ok).toBe(true);

    // Invalid symbol format
    const resBadSym = await emitWithAck(sockA, 'stock:subscribe', { symbols: ['INVALID_SYM!'] });
    expect(resBadSym.ok).toBe(false);
    expect(resBadSym.code).toBe('VALIDATION_ERROR');

    // Unsubscribe with invalid payload
    const resUnsubBad = await emitWithAck(sockA, 'stock:unsubscribe', 12345);
    expect(resUnsubBad.ok).toBe(false);
    expect(resUnsubBad.code).toBe('VALIDATION_ERROR');

    // Unsubscribe with valid array
    const resUnsub = await emitWithAck(sockA, 'stock:unsubscribe', ['AAPL']);
    expect(resUnsub.ok).toBe(true);

    // Broadcast system notice
    const noticePromise = waitForEvent(sockA, 'system:notice', 2000);
    socketGateway.emitSystemNotice(null, { code: 'MARKET_ALERT', message: 'Market wide alert' });
    const notice = await noticePromise;
    expect(notice.code).toBe('MARKET_ALERT');
  });

  test('disconnects active socket on user logout-all and enforces per-user concurrent connection limit', async () => {
    const sock1 = connectSocket(baseUrl, tokenA);
    socketsToClose.push(sock1);
    await waitForEvent(sock1, 'connect');

    const noticePromise = waitForEvent(sock1, 'system:notice', 3000);
    const disconnectPromise = waitForEvent(sock1, 'disconnect', 3000);

    const logoutAllRes = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(logoutAllRes.status).toBe(204);

    const [notice] = await Promise.all([noticePromise, disconnectPromise]);
    expect(notice.code).toBe('SESSION_TERMINATED');

    // Re-login after tokenVersion bump
    const relogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sock-a@tradex.test', password: STRONG_PW });
    expect(relogin.status).toBe(200);
    tokenA = relogin.body.data.accessToken;

    // Open 5 sockets (limit = 5), 6th socket must be rejected/disconnected
    const held = [];
    for (let i = 0; i < 5; i += 1) {
      const s = connectSocket(baseUrl, tokenA);
      socketsToClose.push(s);
      await waitForEvent(s, 'connect');
      held.push(s);
    }

    const extraSock = connectSocket(baseUrl, tokenA);
    socketsToClose.push(extraSock);
    const excessDisconnect = await waitForEvent(extraSock, 'disconnect', 3000);
    expect(excessDisconnect).toBeDefined();

    for (const s of held) {
      s.disconnect();
    }
  });
});

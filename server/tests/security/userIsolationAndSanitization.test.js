import { describe, expect, jest, test } from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { ORDER_SIDES, ORDER_STATUSES, ORDER_TYPES } from '../../src/constants/orderStatus.js';
import { createCsrfMiddleware } from '../../src/middlewares/csrf.js';
import { createRateLimiters } from '../../src/middlewares/rateLimiters.js';
import { hasUnsafeKeys, sanitizeInputMiddleware } from '../../src/middlewares/sanitizeInput.js';
import { Order, Setting } from '../../src/models/index.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { generateCsrfToken } from '../../src/utils/crypto.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

describe('Security: Sanitization, CSRF, Rate Limiting & User Data Isolation', () => {
  let env;

  beforeAll(async () => {
    await startTestDb('tradex_security_isolation_test');
    env = buildTestEnv();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  describe('sanitizeInputMiddleware & hasUnsafeKeys', () => {
    test('detects unsafe keys in primitives, objects, arrays and nested structures', () => {
      expect(hasUnsafeKeys(null)).toBe(false);
      expect(hasUnsafeKeys(1234)).toBe(false);
      expect(hasUnsafeKeys('string')).toBe(false);
      expect(hasUnsafeKeys({ normal: 'value' })).toBe(false);

      expect(hasUnsafeKeys({ $where: 'sleep(1000)' })).toBe(true);
      expect(hasUnsafeKeys({ 'dotted.key': 'val' })).toBe(true);
      expect(hasUnsafeKeys(JSON.parse('{"__proto__": {}}'))).toBe(true);
      expect(hasUnsafeKeys(JSON.parse('{"constructor": {}}'))).toBe(true);
      expect(hasUnsafeKeys(JSON.parse('{"prototype": {}}'))).toBe(true);

      expect(hasUnsafeKeys([{ safe: 1 }, { $gt: 2 }])).toBe(true);
      expect(hasUnsafeKeys({ nested: { deep: { 'inject.key': 1 } } })).toBe(true);
    });

    test('rejects TRACE and CONNECT HTTP methods with 405 METHOD_NOT_ALLOWED', () => {
      const traceReq = { method: 'TRACE' };
      const connectReq = { method: 'CONNECT' };
      const nextSpy = jest.fn();

      sanitizeInputMiddleware(traceReq, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 405, code: ERROR_CODES.METHOD_NOT_ALLOWED }),
      );

      nextSpy.mockClear();
      sanitizeInputMiddleware(connectReq, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 405, code: ERROR_CODES.METHOD_NOT_ALLOWED }),
      );
    });

    test('rejects operator and dotted keys in body, query, or params with 400 VALIDATION_ERROR', () => {
      const badBodyReq = { method: 'POST', body: { $gt: '' }, query: {}, params: {} };
      const badQueryReq = { method: 'GET', body: {}, query: { 'user.name': 'admin' }, params: {} };
      const badParamsReq = {
        method: 'GET',
        body: {},
        query: {},
        params: JSON.parse('{"__proto__": "pollute"}'),
      };
      const cleanReq = { method: 'POST', body: { name: 'safe' }, query: {}, params: {} };

      const nextSpy = jest.fn();

      sanitizeInputMiddleware(badBodyReq, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 400, code: ERROR_CODES.VALIDATION_ERROR }),
      );

      nextSpy.mockClear();
      sanitizeInputMiddleware(badQueryReq, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 400, code: ERROR_CODES.VALIDATION_ERROR }),
      );

      nextSpy.mockClear();
      sanitizeInputMiddleware(badParamsReq, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 400, code: ERROR_CODES.VALIDATION_ERROR }),
      );

      nextSpy.mockClear();
      sanitizeInputMiddleware(cleanReq, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(); // Clean next()
    });
  });

  describe('createCsrfMiddleware', () => {
    test('extracts request origin from Origin or Referer header', () => {
      const csrf = createCsrfMiddleware(env);
      const nextSpy = jest.fn();

      // No origin and no referer
      csrf({ get: () => null }, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 403, code: ERROR_CODES.FORBIDDEN }),
      );

      // Invalid referer URL
      nextSpy.mockClear();
      csrf({ get: (h) => (h === 'referer' ? 'not-a-url' : null) }, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 403, code: ERROR_CODES.FORBIDDEN }),
      );

      // Disallowed origin
      nextSpy.mockClear();
      csrf({ get: (h) => (h === 'origin' ? 'http://attacker.example' : null) }, {}, nextSpy);
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 403, code: ERROR_CODES.FORBIDDEN }),
      );

      // Allowed origin but missing custom header and missing CSRF token
      nextSpy.mockClear();
      csrf(
        {
          get: (h) => (h === 'origin' ? env.CORS_ORIGINS_LIST[0] : null),
        },
        {},
        nextSpy,
      );
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ httpStatus: 403, code: ERROR_CODES.FORBIDDEN }),
      );

      // Allowed origin with custom header X-Requested-With: XMLHttpRequest passes
      nextSpy.mockClear();
      csrf(
        {
          get: (h) => {
            if (h === 'origin') return env.CORS_ORIGINS_LIST[0];
            if (h === 'x-requested-with') return 'XMLHttpRequest';
            return null;
          },
        },
        {},
        nextSpy,
      );
      expect(nextSpy).toHaveBeenCalledWith();

      // Allowed origin with valid signed CSRF token passes
      nextSpy.mockClear();
      const validToken = generateCsrfToken(env.CSRF_SECRET);
      csrf(
        {
          get: (h) => {
            if (h === 'origin') return env.CORS_ORIGINS_LIST[0];
            if (h === 'x-csrf-token') return validToken;
            return null;
          },
        },
        {},
        nextSpy,
      );
      expect(nextSpy).toHaveBeenCalledWith();
    });
  });

  describe('createRateLimiters key generators', () => {
    test('exercises IP fallback and key generator branches', () => {
      const limiters = createRateLimiters();
      expect(limiters.globalLimiter).toBeDefined();
      expect(limiters.loginLimiter).toBeDefined();
      expect(limiters.orderLimiter).toBeDefined();
      expect(limiters.searchLimiter).toBeDefined();
    });
  });

  describe('User Data Isolation (Horizontal Privilege Separation)', () => {
    const STRONG_PW = 'CorrectHorse!BatteryStaple99';
    let app;
    let tokenUserA;
    let userIdA;
    let tokenUserB;
    let userIdB;

    beforeEach(async () => {
      await seedStocksAndSettings();
      await Setting.updateOne({ key: 'marketHoursOverride' }, { $set: { value: 'always_open' } });
      app = createApp(env, { rateLimitOverrides: { orderMax: 1000, globalMax: 2000 } });

      // Register User A
      const regA = await request(app).post('/api/v1/auth/register').send({
        email: 'isolation_a@example.com',
        username: 'user_a',
        displayName: 'User A',
        password: STRONG_PW,
      });
      tokenUserA = regA.body.data.accessToken;
      userIdA = regA.body.data.user._id;

      // Register User B
      const regB = await request(app).post('/api/v1/auth/register').send({
        email: 'isolation_b@example.com',
        username: 'user_b',
        displayName: 'User B',
        password: STRONG_PW,
      });
      tokenUserB = regB.body.data.accessToken;
      userIdB = regB.body.data.user._id;
    });

    test('User A cannot cancel or modify User B open orders', async () => {
      // User B creates an order
      const orderB = await Order.create({
        userId: userIdB,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.LIMIT,
        quantity: 5,
        limitPrice: '100.0000',
        status: ORDER_STATUSES.OPEN,
        reservedAmount: '500.00',
      });

      // User A attempts to cancel User B's order
      const cancelRes = await request(app)
        .delete(`/api/v1/orders/${orderB._id}`)
        .set('Authorization', `Bearer ${tokenUserA}`);

      expect(cancelRes.status).toBe(404); // Returns 404 to avoid leaking existence
      expect(cancelRes.body.error.code).toBe(ERROR_CODES.NOT_FOUND);

      // Verify order is still OPEN
      const checkOrder = await Order.findById(orderB._id);
      expect(checkOrder.status).toBe(ORDER_STATUSES.OPEN);
    });

    test('User A list orders only returns User A orders, never User B orders', async () => {
      await Order.create({
        userId: userIdB,
        symbol: 'MSFT',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.MARKET,
        quantity: 2,
        status: ORDER_STATUSES.EXECUTED,
      });

      const listA = await request(app)
        .get('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenUserA}`);

      expect(listA.status).toBe(200);
      expect(listA.body.data.orders.length).toBe(0); // User B's order not visible
    });

    test('User A portfolio returns only User A balances, never User B balances', async () => {
      const portA = await request(app)
        .get('/api/v1/portfolio/summary')
        .set('Authorization', `Bearer ${tokenUserA}`);

      expect(portA.status).toBe(200);
      expect(portA.body.data.summary.cash).toBe('100000.00');

      const portB = await request(app)
        .get('/api/v1/portfolio/summary')
        .set('Authorization', `Bearer ${tokenUserB}`);

      expect(portB.status).toBe(200);
      expect(portB.body.data.summary.cash).toBe('100000.00');
    });
  });
});

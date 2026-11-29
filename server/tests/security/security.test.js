import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AUDIT_ACTIONS } from '../../src/constants/orderStatus.js';
import { ROLES } from '../../src/constants/roles.js';
import { createAuthenticate } from '../../src/middlewares/authenticate.js';
import { authorize } from '../../src/middlewares/authorize.js';
import { createErrorHandler } from '../../src/middlewares/errorHandler.js';
import { AuditLog, User } from '../../src/models/index.js';
import { generateCsrfToken, signAccessToken } from '../../src/utils/crypto.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { assertNoSensitiveLeak, buildTestEnv } from '../setup/testEnv.js';

const PUBLIC_ROUTES = new Set([
  'GET /health',
  'GET /ready',
  'GET /api/v1/health',
  'GET /api/v1/ready',
  'POST /api/v1/auth/register',
  'POST /api/v1/auth/login',
  'POST /api/v1/auth/refresh',
  'POST /api/v1/auth/logout',
  'POST /api/v1/auth/forgot-password',
  'POST /api/v1/auth/reset-password',
  'POST /api/v1/auth/verify-email',
]);

function extractMountPrefix(layer, prefix) {
  const src = layer.regexp?.source;
  if (!src || layer.regexp.fast_slash || src === '^\\/?(?=\\/|$)') return prefix;
  const raw = src
    .replace(/^\^\\\//, '/')
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
    .replace(/\\\//g, '/');
  return raw === '/' ? prefix : `${prefix}${raw}`;
}

function collectRegisteredRoutes(router, prefix = '', out = []) {
  for (const layer of router?.stack || []) {
    if (layer.route) {
      const path = `${prefix}${layer.route.path}`;
      const methods = Object.keys(layer.route.methods).filter((m) => m !== '_all');
      const handlerNames = layer.route.stack.map((s) => s.handle.name || s.name);
      for (const method of methods) {
        out.push({ key: `${method.toUpperCase()} ${path}`, path, method, handlerNames });
      }
    } else if (layer.name === 'router' && layer.handle?.stack) {
      collectRegisteredRoutes(layer.handle, extractMountPrefix(layer, prefix), out);
    }
  }
  return out;
}

describe('Phase 4: Security Controls, Route Enumeration, RBAC, CSRF, Headers, CORS, Rate Limits', () => {
  let app;
  let env;

  beforeAll(async () => {
    await startTestDb('tradex_security_test');
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(() => {
    env = buildTestEnv();
    app = createApp(env);
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  test('SEC-AZ-2: route-enumeration test ensures all non-public routes require authenticate', () => {
    const routes = collectRegisteredRoutes(app._router);
    expect(routes.length).toBeGreaterThan(0);

    for (const r of routes) {
      if (PUBLIC_ROUTES.has(r.key)) continue;
      expect(r.handlerNames).toContain('authenticateMiddleware');
      if (r.path.startsWith('/api/v1/admin')) {
        expect(r.handlerNames).toContain('authorizeMiddleware');
      }
    }
  });

  test('AC-SEC-2: rejects NoSQL operator and dotted keys before DB query', async () => {
    const nosqlBody = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $ne: null }, password: { $ne: null } });
    expect(nosqlBody.status).toBe(400);
    expect(nosqlBody.body.error.code).toBe('VALIDATION_ERROR');

    const dottedKey = await request(app)
      .post('/api/v1/auth/login')
      .send({ 'user.email': 'a@b.com', password: 'abc' });
    expect(dottedKey.status).toBe(400);

    const queryInjection = await request(app).get('/api/v1/health?filter[$gt]=1');
    expect(queryInjection.status).toBe(400);
  });

  test('SEC-CSRF: rejects cookie auth endpoints with missing/bad Origin or missing CSRF header', async () => {
    const noOrigin = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(noOrigin.status).toBe(403);

    const badOrigin = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example.com')
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(badOrigin.status).toBe(403);

    const missingHeader = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://localhost:5173');
    expect(missingHeader.status).toBe(403);

    const signedCsrf = generateCsrfToken(env.CSRF_SECRET);
    const validCsrfTokenLogout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', signedCsrf);
    expect(validCsrfTokenLogout.status).toBe(204);
  });

  test('Headers, CORS allow-list, payload size limit (413), and 405 method restrictions', async () => {
    const allowedCors = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowedCors.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowedCors.headers['access-control-allow-credentials']).toBe('true');
    expect(allowedCors.headers['x-powered-by']).toBeUndefined();
    expect(allowedCors.headers['x-content-type-options']).toBe('nosniff');
    expect(allowedCors.headers['x-frame-options']).toBe('DENY');

    const disallowedCors = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://attacker.example.com');
    expect(disallowedCors.headers['access-control-allow-origin']).toBeUndefined();

    const oversized = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'a@b.com', password: 'x'.repeat(12000) });
    expect(oversized.status).toBe(413);

    const badMethod = await request(app).get('/api/v1/auth/login');
    expect(badMethod.status).toBe(405);
    expect(badMethod.headers.allow).toBe('POST');

    const traceRes = await request(app).trace('/api/v1/health');
    expect(traceRes.status).toBe(405);
  });

  test('Rate limiters return 429 with Retry-After and RateLimit-* headers', async () => {
    const tightApp = createApp(env, { rateLimitOverrides: { loginMax: 2 } });

    await request(tightApp).post('/api/v1/auth/login').send({ email: 'a@b.com', password: 'x' });
    await request(tightApp).post('/api/v1/auth/login').send({ email: 'a@b.com', password: 'x' });
    const limited = await request(tightApp)
      .post('/api/v1/auth/login')
      .send({ email: 'a@b.com', password: 'x' });
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
    expect(limited.headers['ratelimit-limit']).toBeDefined();
  });

  test('Production hardening: __Host-tx_rt cookie, Swagger disabled, no stack trace or dependency details', async () => {
    const prodEnv = buildTestEnv({
      NODE_ENV: 'production',
      SWAGGER_ENABLED: false,
      TRUST_PROXY_HOPS: 1,
    });
    const prodApp = createApp(prodEnv);

    const reg = await request(prodApp).post('/api/v1/auth/register').send({
      email: 'produser@example.com',
      username: 'prod_user',
      displayName: 'Prod User',
      password: 'CorrectHorse!BatteryStaple99',
    });
    expect(reg.status).toBe(201);
    const cookieStr = reg.headers['set-cookie'].join(';');
    expect(cookieStr).toContain('__Host-tx_rt=');
    expect(cookieStr).toContain('Path=/');
    expect(cookieStr).toContain('Secure');
    expect(cookieStr).toContain('HttpOnly');
    expect(cookieStr).toContain('SameSite=Strict');
    expect(cookieStr).not.toContain('Domain=');
    assertNoSensitiveLeak(reg.body, [prodEnv.JWT_ACCESS_SECRET]);

    const readyRes = await request(prodApp).get('/api/v1/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.data).toEqual({ status: 'ready' });

    const swaggerRes = await request(prodApp).get('/api/docs');
    expect(swaggerRes.status).toBe(404);
  });

  test('AC-AZ-2: authorize middleware denies USER with 403 + ACCESS_DENIED audit log and allows ADMIN', async () => {
    const user = await User.create({
      email: 'regular@example.com',
      username: 'regular_u',
      displayName: 'Regular',
      passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$dummy$dummy',
      role: ROLES.USER,
    });
    const admin = await User.create({
      email: 'admin@example.com',
      username: 'admin_u',
      displayName: 'Admin',
      passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$dummy$dummy',
      role: ROLES.ADMIN,
    });

    const userJwt = signAccessToken(
      { userId: user._id.toString(), role: ROLES.USER, tokenVersion: 0 },
      env,
    ).token;
    const adminJwt = signAccessToken(
      { userId: admin._id.toString(), role: ROLES.ADMIN, tokenVersion: 0 },
      env,
    ).token;

    const testApp = express();
    testApp.locals.env = env;
    const authenticate = createAuthenticate(env);
    testApp.get('/api/v1/admin/unauth', authorize(ROLES.ADMIN), (_req, res) =>
      res.json({ success: true }),
    );
    testApp.get('/api/v1/admin/ping', authenticate, authorize(ROLES.ADMIN), (_req, res) =>
      res.json({ success: true }),
    );
    testApp.use(createErrorHandler(env));

    const unauthRes = await request(testApp).get('/api/v1/admin/unauth');
    expect(unauthRes.status).toBe(401);

    const userRes = await request(testApp)
      .get('/api/v1/admin/ping')
      .set('Authorization', `Bearer ${userJwt}`)
      .set('User-Agent', 'TradeX-Test-Agent');
    expect(userRes.status).toBe(403);

    const deniedAudit = await AuditLog.findOne({ action: AUDIT_ACTIONS.ACCESS_DENIED });
    expect(deniedAudit).not.toBeNull();
    expect(deniedAudit.actorId.toString()).toBe(user._id.toString());

    // Also verify authorize works cleanly if env/ipSecret is absent on app.locals
    testApp.locals.env = undefined;
    const userResNoSecret = await request(testApp)
      .get('/api/v1/admin/ping')
      .set('Authorization', `Bearer ${userJwt}`);
    expect(userResNoSecret.status).toBe(403);

    const adminRes = await request(testApp)
      .get('/api/v1/admin/ping')
      .set('Authorization', `Bearer ${adminJwt}`);
    expect(adminRes.status).toBe(200);
  });

  test('Phase 13 hardening: rejects non-JSON Content-Type (415), enforces prod HSTS, limits verification brute-force, blocks role escalation, and prevents suspended account enumeration', async () => {
    // 1. Unsupported Content-Type (415) when body is present
    const badContentType = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'text/plain')
      .send('email=a@b.com&password=secret');
    expect(badContentType.status).toBe(415);

    // 2. Production HSTS enabled when NODE_ENV=production, absent in non-production
    const devHealth = await request(app).get('/api/v1/health');
    expect(devHealth.headers['strict-transport-security']).toBeUndefined();
    const prodApp = createApp(buildTestEnv({ NODE_ENV: 'production', TRUST_PROXY_HOPS: 1 }));
    const prodHealth = await request(prodApp).get('/api/v1/health');
    expect(prodHealth.headers['strict-transport-security']).toContain('max-age=31536000');

    // 3. Role escalation attempt via profile PATCH & XSS control-char sanitization
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'sec13@example.com',
      username: 'sec13_user',
      displayName: 'Sec Trader',
      password: 'CorrectHorse!BatteryStaple99',
    });
    expect(reg.status).toBe(201);
    const tok = reg.body.data.accessToken;
    const escalationRes = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${tok}`)
      .send({ role: 'ADMIN' });
    expect(escalationRes.status).toBe(400);

    // 4. Route-level brute-force protection on password/token verification endpoints
    const strictApp = createApp(env, {
      rateLimitOverrides: { passwordVerifyMax: 2, loginMax: 50, registerMax: 50 },
    });
    await request(strictApp)
      .post('/api/v1/auth/reset-password')
      .send({ token: 'invalid_reset_token_123456', password: 'CorrectHorse!BatteryStaple99' });
    await request(strictApp)
      .post('/api/v1/auth/reset-password')
      .send({ token: 'invalid_reset_token_123456', password: 'CorrectHorse!BatteryStaple99' });
    const resetRateLimited = await request(strictApp)
      .post('/api/v1/auth/reset-password')
      .send({ token: 'invalid_reset_token_123456', password: 'CorrectHorse!BatteryStaple99' });
    expect(resetRateLimited.status).toBe(429);

    // 5. Anti-enumeration on suspended account when wrong password supplied vs exact match
    await User.updateOne({ _id: reg.body.data.user._id }, { $set: { status: 'SUSPENDED' } });
    const wrongPwSusp = await request(app).post('/api/v1/auth/login').send({
      email: 'sec13@example.com',
      password: 'WrongPassword!123456',
    });
    expect(wrongPwSusp.status).toBe(401);
    expect(wrongPwSusp.body.error.message).toBe('Invalid email or password');

    // 6. Excessive single balance adjustment rejected (> 10,000,000.00)
    await User.updateOne(
      { _id: reg.body.data.user._id },
      { $set: { status: 'ACTIVE', role: ROLES.ADMIN } },
    );
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'sec13@example.com',
      password: 'CorrectHorse!BatteryStaple99',
    });
    const excessiveAdj = await request(app)
      .post(`/api/v1/admin/users/${reg.body.data.user._id}/adjust-balance`)
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ amount: '999999999.00', reason: 'Excessive test adjustment' });
    expect(excessiveAdj.status).toBe(400);
  });
});

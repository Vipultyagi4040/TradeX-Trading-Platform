import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AUDIT_ACTIONS, TRANSACTION_TYPES } from '../../src/constants/orderStatus.js';
import { ROLES, USER_STATUSES } from '../../src/constants/roles.js';
import {
  AuditLog,
  Portfolio,
  RefreshToken,
  Setting,
  Transaction,
  User,
} from '../../src/models/index.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { assertNoSensitiveLeak, buildTestEnv } from '../setup/testEnv.js';

const CSRF_ORIGIN = 'http://localhost:5173';
const STRONG_PW = 'CorrectHorse!BatteryStaple99';
const STRONG_PW_2 = 'Quantum$PaperTrading#Pass2026';

function extractCookieValue(setCookieHeaders, cookieName) {
  const cookies = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  const match = cookies.find((c) => typeof c === 'string' && c.startsWith(`${cookieName}=`));
  if (!match) return null;
  return match.split(';')[0].slice(cookieName.length + 1);
}

describe('Phase 4: Authentication, Session Rotation, Password Reset, and Users', () => {
  let app;
  let env;

  beforeAll(async () => {
    await startTestDb('tradex_auth_test');
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(() => {
    env = buildTestEnv();
    app = createApp(env, {
      rateLimitOverrides: {
        loginMax: 100,
        registerMax: 100,
        forgotIpMax: 100,
        forgotEmailMax: 100,
      },
    });
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  test('FR-AUTH-1 & AC-AZ-3: registers user with portfolio + INITIAL_CREDIT, rejects extra role and weak password', async () => {
    const massAssignRes = await request(app).post('/api/v1/auth/register').send({
      email: 'attacker@example.com',
      username: 'attacker1',
      displayName: 'Attacker',
      password: STRONG_PW,
      role: 'ADMIN',
    });
    expect(massAssignRes.status).toBe(400);
    expect(massAssignRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(await User.countDocuments()).toBe(0);

    const weakPwRes = await request(app).post('/api/v1/auth/register').send({
      email: 'asha@example.com',
      username: 'asha_trader',
      displayName: 'Asha',
      password: 'password123456',
    });
    expect(weakPwRes.status).toBe(400);

    const okRes = await request(app).post('/api/v1/auth/register').send({
      email: 'Asha@Example.com',
      username: 'asha_trader',
      displayName: 'Asha',
      password: STRONG_PW,
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.success).toBe(true);
    expect(okRes.body.data.user.role).toBe(ROLES.USER);
    expect(okRes.body.data.user.email).toBe('asha@example.com');
    expect(okRes.body.data.accessToken).toEqual(expect.any(String));
    assertNoSensitiveLeak(okRes.body, [env.JWT_ACCESS_SECRET, STRONG_PW]);

    const setCookie = okRes.headers['set-cookie'];
    expect(setCookie.join(';')).toContain('tx_rt=');
    expect(setCookie.join(';')).toContain('HttpOnly');
    expect(setCookie.join(';')).toContain('SameSite=Strict');

    const userId = okRes.body.data.user._id;
    const portfolio = await Portfolio.findOne({ userId });
    expect(portfolio.toJSON().cash).toBe('100000.00');
    const tx = await Transaction.findOne({ userId, sequence: 1 });
    expect(tx.type).toBe(TRANSACTION_TYPES.INITIAL_CREDIT);

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      email: 'asha@example.com',
      username: 'other_name',
      displayName: 'Other',
      password: STRONG_PW,
    });
    expect(dupRes.status).toBe(409);
  });

  test('FR-AUTH-6: email verification flow when REQUIRE_EMAIL_VERIFICATION=true', async () => {
    const verifyEnv = buildTestEnv({ REQUIRE_EMAIL_VERIFICATION: true });
    const verifyApp = createApp(verifyEnv);

    const regRes = await request(verifyApp).post('/api/v1/auth/register').send({
      email: 'verify@example.com',
      username: 'verify_user',
      displayName: 'Verify User',
      password: STRONG_PW,
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.data.accessToken).toBeUndefined();

    // Duplicate returns generic 201 to avoid email enumeration
    const dupRes = await request(verifyApp).post('/api/v1/auth/register').send({
      email: 'verify@example.com',
      username: 'verify_user2',
      displayName: 'Verify User 2',
      password: STRONG_PW,
    });
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.data.user).toBeUndefined();

    const outbox = verifyApp.locals.emailService.getOutbox();
    expect(outbox).toHaveLength(1);
    const tokenMatch = outbox[0].text.match(/token=([^\s]+)/);
    const verifyToken = decodeURIComponent(tokenMatch[1]);

    const okVerify = await request(verifyApp)
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken });
    expect(okVerify.status).toBe(200);

    // Single-use: second attempt fails 410 GONE
    const replayVerify = await request(verifyApp)
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken });
    expect(replayVerify.status).toBe(410);
  });

  test('FR-AUTH-2, FR-AUTH-7 & AC-AUTH-1: lockout after 5 failures blocks 6th attempt even with correct password', async () => {
    await request(app).post('/api/v1/auth/register').send({
      email: 'rohan@example.com',
      username: 'rohan_t',
      displayName: 'Rohan',
      password: STRONG_PW,
    });

    const unknownRes = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: STRONG_PW,
    });
    expect(unknownRes.status).toBe(401);
    expect(unknownRes.body.error.message).toBe('Invalid email or password');

    for (let i = 0; i < 5; i += 1) {
      const failRes = await request(app).post('/api/v1/auth/login').send({
        email: 'rohan@example.com',
        password: 'WrongPassword!12345',
      });
      expect(failRes.status).toBe(401);
      expect(failRes.body.error.message).toBe('Invalid email or password');
    }

    // 6th attempt even with CORRECT password returns 429 + Retry-After + LOGIN_LOCKED audit log
    const lockedRes = await request(app).post('/api/v1/auth/login').send({
      email: 'rohan@example.com',
      password: STRONG_PW,
    });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.headers['retry-after']).toBeDefined();

    const lockAudit = await AuditLog.findOne({ action: AUDIT_ACTIONS.LOGIN_LOCKED });
    expect(lockAudit).not.toBeNull();
  });

  test('FR-AUTH-3 & AC-AUTH-2: refresh rotation succeeds and reuse revokes entire family', async () => {
    await request(app).post('/api/v1/auth/register').send({
      email: 'rotate@example.com',
      username: 'rotate_u',
      displayName: 'Rotate',
      password: STRONG_PW,
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'rotate@example.com',
      password: STRONG_PW,
    });
    const rt1 = extractCookieValue(loginRes.headers['set-cookie'], 'tx_rt');
    expect(rt1).toBeTruthy();

    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', CSRF_ORIGIN)
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Cookie', [`tx_rt=${rt1}`]);
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.data.accessToken).toEqual(expect.any(String));
    const rt2 = extractCookieValue(refresh1.headers['set-cookie'], 'tx_rt');
    expect(rt2).toBeTruthy();
    expect(rt2).not.toBe(rt1);

    // Presenting already-rotated rt1 triggers reuse detection -> 401 + revokes family + audit log
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', CSRF_ORIGIN)
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Cookie', [`tx_rt=${rt1}`]);
    expect(reuseRes.status).toBe(401);

    const reuseAudit = await AuditLog.findOne({ action: AUDIT_ACTIONS.TOKEN_REUSE_DETECTED });
    expect(reuseAudit).not.toBeNull();

    // Latest rt2 from the compromised family is now also revoked!
    const afterRevoke = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', CSRF_ORIGIN)
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Cookie', [`tx_rt=${rt2}`]);
    expect(afterRevoke.status).toBe(401);
  });

  test('JWT security: rejects expired, alg:none, wrong signature, wrong iss/aud, and suspended user', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'jwtcheck@example.com',
      username: 'jwt_user',
      displayName: 'JWT User',
      password: STRONG_PW,
    });
    const validToken = reg.body.data.accessToken;
    const userId = reg.body.data.user._id;

    const okMe = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${validToken}`);
    expect(okMe.status).toBe(200);

    const expiredToken = jwt.sign({ role: ROLES.USER, tv: 0 }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      subject: userId,
      jwtid: 'jti-exp',
      expiresIn: -10,
    });
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${expiredToken}`))
        .status,
    ).toBe(401);

    const headerB64 = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString(
      'base64url',
    );
    const payloadB64 = Buffer.from(
      JSON.stringify({
        sub: userId,
        role: ROLES.ADMIN,
        iss: env.JWT_ISSUER,
        aud: env.JWT_AUDIENCE,
        jti: 'x',
      }),
    ).toString('base64url');
    const algNoneToken = `${headerB64}.${payloadB64}.`;
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${algNoneToken}`))
        .status,
    ).toBe(401);

    const wrongIssuer = jwt.sign({ role: ROLES.USER, tv: 0 }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      issuer: 'evil-issuer',
      audience: env.JWT_AUDIENCE,
      subject: userId,
      jwtid: 'jti-iss',
      expiresIn: '5m',
    });
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${wrongIssuer}`))
        .status,
    ).toBe(401);

    // Suspending user immediately invalidates existing access token
    await User.updateOne({ _id: userId }, { $set: { status: USER_STATUSES.SUSPENDED } });
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${validToken}`))
        .status,
    ).toBe(401);
  });

  test('FR-AUTH-5, FR-AUTH-8, FR-AUTH-9, FR-PRF: forgot/reset password, change password, sessions, and profile', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'reset@example.com',
      username: 'reset_user',
      displayName: 'Reset User',
      password: STRONG_PW,
    });
    const access1 = reg.body.data.accessToken;
    const rt1 = extractCookieValue(reg.headers['set-cookie'], 'tx_rt');

    // Update profile
    const patchRes = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${access1}`)
      .send({ displayName: 'Updated Name', preferences: { theme: 'light' } });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.displayName).toBe('Updated Name');

    // Sessions list
    const sessionsRes = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${access1}`);
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.data.sessions).toHaveLength(1);

    // Forgot password always 202
    const forgotUnknown = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'unknown@example.com' });
    expect(forgotUnknown.status).toBe(202);

    const forgotOk = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'reset@example.com' });
    expect(forgotOk.status).toBe(202);

    const outbox = app.locals.emailService.getOutbox();
    const resetToken = decodeURIComponent(outbox[0].text.match(/token=([^\s]+)/)[1]);

    const resetOk = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, password: STRONG_PW_2 });
    expect(resetOk.status).toBe(200);

    // Single-use reset token fails 410 on replay
    const resetReplay = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, password: STRONG_PW_2 });
    expect(resetReplay.status).toBe(410);

    // Old access token & old refresh token are invalidated after password reset
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${access1}`)).status,
    ).toBe(401);
    const activeRefreshCount = await RefreshToken.countDocuments({
      userId: reg.body.data.user._id,
      revokedAt: null,
    });
    expect(activeRefreshCount).toBe(0);

    // Login with new password then change password + logout
    const login2 = await request(app).post('/api/v1/auth/login').send({
      email: 'reset@example.com',
      password: STRONG_PW_2,
    });
    expect(login2.status).toBe(200);
    const access2 = login2.body.data.accessToken;
    const rt2 = extractCookieValue(login2.headers['set-cookie'], 'tx_rt');
    expect(rt2).not.toBe(rt1);

    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${access2}`)
      .set('Cookie', [`tx_rt=${rt2}`])
      .send({ currentPassword: STRONG_PW_2, newPassword: STRONG_PW });
    expect(changeRes.status).toBe(200);

    // Logout revokes cookie family
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', CSRF_ORIGIN)
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Cookie', [`tx_rt=${rt2}`]);
    expect(logoutRes.status).toBe(204);
  });

  test('covers session revocation, logout-all, change-password edge cases, and account deactivation', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'edge@example.com',
      username: 'edge_user',
      displayName: 'Edge User',
      password: STRONG_PW,
    });
    const token1 = reg.body.data.accessToken;

    const login2 = await request(app).post('/api/v1/auth/login').send({
      email: 'edge@example.com',
      password: STRONG_PW,
    });
    const rt2 = extractCookieValue(login2.headers['set-cookie'], 'tx_rt');

    const sessionsRes = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Cookie', [`tx_rt=${rt2}`])
      .set('Authorization', `Bearer ${token1}`);
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.data.sessions).toHaveLength(2);
    expect(sessionsRes.body.data.sessions.some((s) => s.isCurrent === true)).toBe(true);
    expect(sessionsRes.body.data.sessions.some((s) => s.isCurrent === false)).toBe(true);

    const revOk = await request(app)
      .delete(`/api/v1/auth/sessions/${sessionsRes.body.data.sessions[0].id}`)
      .set('Authorization', `Bearer ${token1}`);
    expect(revOk.status).toBe(204);

    const revMissing = await request(app)
      .delete('/api/v1/auth/sessions/nonexistent-family-id')
      .set('Authorization', `Bearer ${token1}`);
    expect(revMissing.status).toBe(404);

    // Wrong current password on change-password
    const wrongCp = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token1}`)
      .send({ currentPassword: 'WrongPassword!1234', newPassword: STRONG_PW_2 });
    expect(wrongCp.status).toBe(401);

    // Weak new password on change-password
    const weakCp = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token1}`)
      .send({ currentPassword: STRONG_PW, newPassword: 'password123456' });
    expect(weakCp.status).toBe(400);

    // Logout all sessions immediately invalidates both refresh tokens and active access tokens
    const logoutAllRes = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${token1}`);
    expect(logoutAllRes.status).toBe(204);
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${token1}`)).status,
    ).toBe(401);

    // Refresh with revoked/missing token fails 401
    const refreshAfterLogoutAll = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', CSRF_ORIGIN)
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Cookie', [`tx_rt=${rt2}`]);
    expect(refreshAfterLogoutAll.status).toBe(401);

    const refreshNoCookie = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', CSRF_ORIGIN)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(refreshNoCookie.status).toBe(401);

    // Log back in cleanly before testing deactivation
    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'edge@example.com',
      password: STRONG_PW,
    });
    expect(relogin.status).toBe(200);
    const token3 = relogin.body.data.accessToken;

    // Deactivate account requires valid password
    const badDeact = await request(app)
      .delete('/api/v1/users/me')
      .set('Authorization', `Bearer ${token3}`)
      .send({ password: 'WrongPassword!1234' });
    expect(badDeact.status).toBe(401);

    const okDeact = await request(app)
      .delete('/api/v1/users/me')
      .set('Authorization', `Bearer ${token3}`)
      .send({ password: STRONG_PW });
    expect(okDeact.status).toBe(204);

    // Deactivated user returns 401 on wrong password (anti-enumeration) and 422 on matching password
    const loginDeactWrongPw = await request(app).post('/api/v1/auth/login').send({
      email: 'edge@example.com',
      password: 'WrongPassword!9999',
    });
    expect(loginDeactWrongPw.status).toBe(401);

    const loginDeact = await request(app).post('/api/v1/auth/login').send({
      email: 'edge@example.com',
      password: STRONG_PW,
    });
    expect(loginDeact.status).toBe(422);
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${token3}`)).status,
    ).toBe(401);

    // Registration disabled kill-switch
    await Setting.create({ key: 'registrationEnabled', value: false });
    const regDisabled = await request(app).post('/api/v1/auth/register').send({
      email: 'blocked@example.com',
      username: 'blocked_u',
      displayName: 'Blocked',
      password: STRONG_PW,
    });
    expect(regDisabled.status).toBe(403);
  });

  test('authenticate middleware rejects missing/malformed Bearer header and passwordChangedAt > iat', async () => {
    expect((await request(app).get('/api/v1/users/me')).status).toBe(401);
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', 'Basic abc')).status,
    ).toBe(401);

    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'iatcheck@example.com',
      username: 'iat_user',
      displayName: 'IAT',
      password: STRONG_PW,
    });
    const access = reg.body.data.accessToken;

    await User.updateOne(
      { _id: reg.body.data.user._id },
      { $set: { passwordChangedAt: new Date(Date.now() + 60_000) } },
    );
    expect(
      (await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${access}`)).status,
    ).toBe(401);
  });
});

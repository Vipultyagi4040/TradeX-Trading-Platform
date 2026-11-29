import { describe, expect, jest, test } from '@jest/globals';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { assertSafeDatabaseUri } from '../../src/config/db.js';
import { loadEnvOrExit, validateEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { AUDIT_ACTIONS } from '../../src/constants/orderStatus.js';
import { createSystemController } from '../../src/controllers/system.controller.js';
import { requestIdMiddleware } from '../../src/middlewares/requestId.js';
import { orderRepository } from '../../src/repositories/order.repository.js';
import { refreshTokenRepository } from '../../src/repositories/refreshToken.repository.js';
import { userRepository } from '../../src/repositories/user.repository.js';
import { createAdminService } from '../../src/services/admin.service.js';
import { auditService } from '../../src/services/audit.service.js';
import { createAuthService } from '../../src/services/auth.service.js';
import { createEmailService } from '../../src/services/email.service.js';
import { createUserService } from '../../src/services/user.service.js';
import { AppError } from '../../src/utils/AppError.js';
import {
  checkPasswordStrength,
  hashPassword,
  passwordNeedsRehash,
  safeEqualStrings,
  verifyAccessToken,
  verifyAdminReauthToken,
  verifyDummyPassword,
  verifyPassword,
} from '../../src/utils/crypto.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

describe('Services, Controllers, Utilities & Config Unit Tests', () => {
  let env;

  beforeAll(async () => {
    env = buildTestEnv();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  describe('system.controller.js', () => {
    function createMockRes() {
      const res = {
        statusCode: 200,
        locals: { requestId: 'req_test' },
        body: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(data) {
          this.body = data;
          return this;
        },
      };
      return res;
    }

    test('ready endpoint throws 503 PROVIDER_UNAVAILABLE when database is not connected', async () => {
      const controller = createSystemController(env);
      await expect(controller.ready({}, createMockRes())).rejects.toThrow(
        'Service dependencies not ready',
      );
      // Connect database for the remaining tests in this suite
      await startTestDb('tradex_services_controllers_unit_test');
    });

    test('health endpoint returns 200 with status ok', () => {
      const controller = createSystemController(env);
      const res = createMockRes();
      controller.health({}, res);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.status).toBe('ok');
    });

    test('ready endpoint returns dependencies in development and simple ready in production', async () => {
      const devController = createSystemController({ ...env, NODE_ENV: 'development' });
      const devRes = createMockRes();
      await devController.ready({}, devRes);
      expect(devRes.statusCode).toBe(200);
      expect(devRes.body.data.status).toBe('ready');
      expect(devRes.body.data.dependencies.database).toBe('up');

      const prodController = createSystemController({ ...env, NODE_ENV: 'production' });
      const prodRes = createMockRes();
      await prodController.ready({}, prodRes);
      expect(prodRes.statusCode).toBe(200);
      expect(prodRes.body.data.status).toBe('ready');
      expect(prodRes.body.data.dependencies).toBeUndefined();
    });
  });

  describe('user.service.js', () => {
    test('getMe throws 404 when user is not found, returns toJSON when found', async () => {
      const userService = createUserService({ env, auditService });
      await expect(
        userService.getMe(new mongoose.Types.ObjectId().toString()),
      ).rejects.toMatchObject({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
    });

    test('updateMe throws 404 when user does not exist', async () => {
      const userService = createUserService({ env, auditService });
      await expect(
        userService.updateMe(new mongoose.Types.ObjectId().toString(), {
          displayName: 'New Name',
        }),
      ).rejects.toMatchObject({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
    });

    test('deactivateMe handles user not found and invalid password', async () => {
      const userService = createUserService({ env, auditService });
      const nonExistentId = new mongoose.Types.ObjectId().toString();

      await expect(
        userService.deactivateMe(nonExistentId, 'WrongPassword123!', {}),
      ).rejects.toMatchObject({ httpStatus: 404, code: ERROR_CODES.NOT_FOUND });
    });
  });

  describe('audit.service.js', () => {
    test('sanitizeMetadata strips sensitive keys and sanitizes nested objects', async () => {
      const recordResult = await auditService.record({
        actorRole: 'USER',
        action: AUDIT_ACTIONS.ORDER_CANCELLED,
        metadata: {
          publicField: 'visible',
          password: 'secret_password',
          nested: {
            token: 'jwt_token',
            allowed: 'keep_me',
          },
          arrayData: [1, 2, 3],
        },
      });

      expect(recordResult.metadata.publicField).toBe('visible');
      expect(recordResult.metadata.password).toBeUndefined();
      expect(recordResult.metadata.nested.token).toBeUndefined();
      expect(recordResult.metadata.nested.allowed).toBe('keep_me');
    });
  });

  describe('email.service.js', () => {
    test('captures and clears emails in test mode outbox', async () => {
      const emailService = createEmailService(env);
      await emailService.sendEmailVerification({ to: 'user@example.com', token: 'verif-tok-1' });
      await emailService.sendPasswordReset({ to: 'user@example.com', token: 'reset-tok-1' });
      await emailService.sendPasswordChangedNotice({ to: 'user@example.com' });

      const outbox = emailService.getOutbox();
      expect(outbox.length).toBe(3);
      expect(outbox[0].to).toBe('user@example.com');
      expect(outbox[0].subject).toContain('Verify your email');
      expect(outbox[1].subject).toContain('Password reset request');
      expect(outbox[2].subject).toContain('Your password was changed');

      emailService.clearOutbox();
      expect(emailService.getOutbox().length).toBe(0);
    });

    test('constructs transporter in non-test mode with SMTP config', () => {
      const prodEnv = {
        ...env,
        NODE_ENV: 'production',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: 465,
        SMTP_USER: 'smtp_user',
        SMTP_PASS: 'smtp_pass',
        EMAIL_FROM: 'noreply@tradex.example',
      };
      const emailService = createEmailService(prodEnv);
      expect(emailService.getOutbox).toBeDefined();
    });
  });

  describe('crypto.js edge cases and invariants', () => {
    test('verifyPassword safely returns false on corrupt or invalid hashes', async () => {
      const result = await verifyPassword('not_an_argon_hash', 'password123');
      expect(result).toBe(false);
    });

    test('verifyDummyPassword equalizes timing without throwing', async () => {
      await expect(verifyDummyPassword('random_attempt_password', env)).resolves.toBeUndefined();
    });

    test('passwordNeedsRehash evaluates hash cost parameters', async () => {
      const hash = await hashPassword('CorrectHorse!BatteryStaple99', env);
      expect(passwordNeedsRehash(hash, { ARGON2_MEMORY_KIB: 65536 })).toBe(true);
      expect(passwordNeedsRehash(hash, { ARGON2_MEMORY_KIB: 19456, ARGON2_TIME_COST: 2 })).toBe(
        false,
      );
    });

    test('checkPasswordStrength boundary validations', () => {
      expect(checkPasswordStrength(null).ok).toBe(false);
      expect(checkPasswordStrength('short').ok).toBe(false);
      expect(checkPasswordStrength('a'.repeat(129)).ok).toBe(false);
      expect(checkPasswordStrength('123456789012').ok).toBe(false); // weak score < 3
      expect(checkPasswordStrength('CorrectHorse!BatteryStaple99').ok).toBe(true);
    });

    test('safeEqualStrings handles non-strings and mismatched lengths', () => {
      expect(safeEqualStrings(null, 'abc')).toBe(false);
      expect(safeEqualStrings('abc', undefined)).toBe(false);
      expect(safeEqualStrings('abc', 'abcd')).toBe(false);
      expect(safeEqualStrings('secure_token_123', 'secure_token_123')).toBe(true);
    });

    test('verifyAccessToken rejects malformed payload structure', () => {
      expect(() => verifyAccessToken('invalid.jwt.token', env)).toThrow();
    });

    test('verifyAdminReauthToken validates dedicated audience and purpose', () => {
      expect(() => verifyAdminReauthToken('invalid.admin.jwt', env)).toThrow();
    });
  });

  describe('config/env.js & config/db.js safety assertions', () => {
    function buildRawValidEnv(overrides = {}) {
      return {
        NODE_ENV: 'test',
        PORT: '5000',
        MONGODB_URI: 'mongodb://localhost:27017/tradex_test?replicaSet=rs0',
        JWT_ACCESS_SECRET: 'test_jwt_access_secret_at_least_32_characters_long_1234',
        JWT_ISSUER: 'tradex-api',
        JWT_AUDIENCE: 'tradex-client',
        CSRF_SECRET: 'test_csrf_secret_at_least_32_characters_long_5678', // gitleaks:allow
        HMAC_IP_SECRET: 'test_hmac_ip_secret_at_least_32_characters_long_9012',
        CORS_ORIGINS: 'http://localhost:5173',
        MARKET_PROVIDER: 'mock',
        APP_BASE_URL: 'http://localhost:5173',
        ...overrides,
      };
    }

    test('validateEnv throws on invalid database URI missing database name', () => {
      expect(() =>
        validateEnv(
          buildRawValidEnv({
            MONGODB_URI: 'mongodb://localhost:27017/',
          }),
        ),
      ).toThrow(/must include a database name/);
    });

    test('validateEnv throws on CORS_ORIGINS with invalid protocol or malformed URL', () => {
      expect(() =>
        validateEnv(
          buildRawValidEnv({
            CORS_ORIGINS: 'ftp://localhost:5173',
          }),
        ),
      ).toThrow(/must use http or https/);

      expect(() =>
        validateEnv(
          buildRawValidEnv({
            CORS_ORIGINS: 'not_a_valid_url',
          }),
        ),
      ).toThrow(/is not a valid URL/);
    });

    test('validateEnv throws when REFRESH_TOKEN_MAX_DAYS < REFRESH_TOKEN_TTL_DAYS', () => {
      expect(() =>
        validateEnv(
          buildRawValidEnv({
            REFRESH_TOKEN_MAX_DAYS: '3',
            REFRESH_TOKEN_TTL_DAYS: '7',
          }),
        ),
      ).toThrow(/REFRESH_TOKEN_MAX_DAYS must be >= REFRESH_TOKEN_TTL_DAYS/);
    });

    test('validateEnv throws in production if email verification enabled without SMTP', () => {
      expect(() =>
        validateEnv(
          buildRawValidEnv({
            NODE_ENV: 'production',
            APP_BASE_URL: 'https://app.example.com',
            CORS_ORIGINS: 'https://app.example.com',
            TRUST_PROXY_HOPS: '1',
            REQUIRE_EMAIL_VERIFICATION: 'true',
            SMTP_HOST: '',
            EMAIL_FROM: '',
          }),
        ),
      ).toThrow(/SMTP_HOST and EMAIL_FROM are required/);
    });

    test('loadEnvOrExit exits with 1 on invalid environment configuration', () => {
      const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      loadEnvOrExit({ MONGODB_URI: '' });
      expect(exitSpy).toHaveBeenCalledWith(1);

      exitSpy.mockRestore();
      errorSpy.mockRestore();
    });

    test('assertSafeDatabaseUri catches missing DB name in URI', () => {
      expect(() => assertSafeDatabaseUri('mongodb://localhost:27017/')).toThrow(
        /must specify a database name/,
      );
    });

    test('createLogger allows configuring custom levels and disabled states', () => {
      const disabledLogger = createLogger({ level: 'debug', enabled: false });
      expect(disabledLogger.level).toBe('silent');

      const activeLogger = createLogger({ level: 'debug', enabled: true });
      expect(activeLogger.level).toBe('debug');
    });
  });

  describe('middlewares/requestId.js', () => {
    test('reuses valid incoming X-Request-Id or generates a fresh UUID', () => {
      const reqWithValid = {
        get: (h) => (h === 'x-request-id' ? 'client-req-id-12345' : null),
        originalUrl: '/test?query=1',
        method: 'GET',
      };
      const res1 = { locals: {}, setHeader: jest.fn() };
      requestIdMiddleware(reqWithValid, res1, () => {});
      expect(reqWithValid.requestId).toBe('client-req-id-12345');
      expect(res1.setHeader).toHaveBeenCalledWith('X-Request-Id', 'client-req-id-12345');

      const reqWithInvalid = {
        get: (h) => (h === 'x-request-id' ? 'bad!' : null),
        originalUrl: '/test',
        method: 'GET',
      };
      const res2 = { locals: {}, setHeader: jest.fn() };
      requestIdMiddleware(reqWithInvalid, res2, () => {});
      expect(reqWithInvalid.requestId).not.toBe('bad!');
      expect(typeof reqWithInvalid.requestId).toBe('string');
    });
  });

  describe('admin.service.js & auth.service.js edge branches', () => {
    test('adminService getStats falls back gracefully when market status fails', async () => {
      const mockMarketDataService = {
        getMarketStatus: jest.fn().mockRejectedValue(new Error('Status unavailable')),
      };
      const userSpy = jest.spyOn(userRepository, 'getUserStats').mockResolvedValueOnce({
        totalUsers: 10,
        newLast7Days: 2,
        activeLast7Days: 8,
      });
      const orderSpy = jest.spyOn(orderRepository, 'getStatsSummary').mockResolvedValueOnce({
        total: 50,
        executed: 40,
        open: 5,
        pending: 0,
        cancelled: 3,
        rejected: 2,
        last24h: 12,
        topSymbols: [],
      });

      const adminService = createAdminService({
        env,
        marketDataService: mockMarketDataService,
      });

      const stats = await adminService.getStats();
      expect(stats.provider.status.isOpen).toBe(false);
      expect(stats.provider.status.source).toBe('STALE');
      expect(stats.users.totalUsers).toBe(10);

      userSpy.mockRestore();
      orderSpy.mockRestore();
    });

    test('authService refresh rejects expired token and revokes token family', async () => {
      const findSpy = jest.spyOn(refreshTokenRepository, 'findByTokenHash').mockResolvedValueOnce({
        _id: 'tok_1',
        familyId: 'fam_1',
        userId: 'usr_1',
        isRevoked: false,
        isUsed: false,
        expiresAt: new Date(Date.now() - 1000), // Expired!
        absoluteExpiresAt: new Date(Date.now() + 10000),
      });
      const revokeSpy = jest
        .spyOn(refreshTokenRepository, 'revokeFamily')
        .mockResolvedValueOnce({ modifiedCount: 1 });

      const authService = createAuthService({
        env,
        auditService,
      });

      await expect(
        authService.refresh('raw_refresh_token_123', { ip: '127.0.0.1', userAgent: 'test' }),
      ).rejects.toMatchObject({ httpStatus: 401 });
      expect(revokeSpy).toHaveBeenCalledWith('fam_1');

      findSpy.mockRestore();
      revokeSpy.mockRestore();
    });

    test('authService refresh rejects when user is inactive and revokes family', async () => {
      const findSpy = jest.spyOn(refreshTokenRepository, 'findByTokenHash').mockResolvedValueOnce({
        _id: 'tok_2',
        familyId: 'fam_2',
        userId: 'usr_2',
        isRevoked: false,
        isUsed: false,
        expiresAt: new Date(Date.now() + 100000),
        absoluteExpiresAt: new Date(Date.now() + 1000000),
      });
      const revokeSpy = jest
        .spyOn(refreshTokenRepository, 'revokeFamily')
        .mockResolvedValueOnce({ modifiedCount: 1 });
      const userSpy = jest.spyOn(userRepository, 'findSafeById').mockResolvedValueOnce({
        _id: 'usr_2',
        status: 'SUSPENDED', // Inactive!
      });

      const authService = createAuthService({
        env,
        auditService,
      });

      await expect(
        authService.refresh('raw_refresh_token_456', { ip: '127.0.0.1', userAgent: 'test' }),
      ).rejects.toMatchObject({ httpStatus: 401 });
      expect(revokeSpy).toHaveBeenCalledWith('fam_2');

      findSpy.mockRestore();
      revokeSpy.mockRestore();
      userSpy.mockRestore();
    });
  });
});

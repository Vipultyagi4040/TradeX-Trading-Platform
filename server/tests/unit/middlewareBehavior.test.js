import { describe, expect, jest, test } from '@jest/globals';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { ROLES, USER_STATUSES } from '../../src/constants/roles.js';
import { createAuthenticate } from '../../src/middlewares/authenticate.js';
import { createErrorHandler } from '../../src/middlewares/errorHandler.js';
import { User } from '../../src/models/index.js';
import { AppError } from '../../src/utils/AppError.js';
import { signAccessToken } from '../../src/utils/crypto.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

describe('Middleware Behavior Unit Tests: errorHandler & authenticate', () => {
  let env;

  beforeAll(async () => {
    await startTestDb('tradex_middleware_behavior_test');
    env = buildTestEnv();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  afterEach(async () => {
    await User.deleteMany({});
  });

  describe('createErrorHandler deep behavior tests', () => {
    function createMockRes() {
      const res = {
        statusCode: 200,
        headers: {},
        body: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        setHeader(k, v) {
          this.headers[k] = v;
          return this;
        },
        json(payload) {
          this.body = payload;
          return this;
        },
      };
      return res;
    }

    test('maps AppError with custom status, code, details and sets Retry-After if present', () => {
      const handler = createErrorHandler(env);
      const req = { requestId: 'req_123' };
      const res = createMockRes();
      const err = new AppError(ERROR_CODES.RATE_LIMITED, 429, 'Rate limit exceeded', [
        { field: 'ip', message: 'Too many requests' },
      ]);
      err.retryAfterSeconds = 60;

      handler(err, req, res, () => {});

      expect(res.statusCode).toBe(429);
      expect(res.headers['Retry-After']).toBe('60');
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe(ERROR_CODES.RATE_LIMITED);
      expect(res.body.error.details.length).toBe(1);
    });

    test('maps ZodError to 400 VALIDATION_ERROR with structured issue details', () => {
      const handler = createErrorHandler(env);
      const req = { requestId: 'req_zod' };
      const res = createMockRes();
      const zodErr = new ZodError([
        {
          code: 'invalid_type',
          expected: 'string',
          received: 'number',
          path: ['username'],
          message: 'Expected string, received number',
        },
      ]);

      handler(zodErr, req, res, () => {});

      expect(res.statusCode).toBe(400);
      expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
      expect(res.body.error.details[0].field).toBe('username');
    });

    test('maps Mongo duplicate key error (code 11000) to 409 CONFLICT', () => {
      const handler = createErrorHandler(env);
      const req = { requestId: 'req_dup' };
      const res = createMockRes();
      const dupErr = new Error('E11000 duplicate key error');
      dupErr.code = 11000;

      handler(dupErr, req, res, () => {});

      expect(res.statusCode).toBe(409);
      expect(res.body.error.code).toBe(ERROR_CODES.CONFLICT);
      expect(res.body.error.message).toContain('conflicting resource');
    });

    test('maps entity.too.large to 413 and entity.parse.failed to 400', () => {
      const handler = createErrorHandler(env);
      const req = { requestId: 'req_body' };

      const res413 = createMockRes();
      const err413 = new Error('request entity too large');
      err413.type = 'entity.too.large';
      handler(err413, req, res413, () => {});
      expect(res413.statusCode).toBe(413);
      expect(res413.body.error.code).toBe(ERROR_CODES.PAYLOAD_TOO_LARGE);

      const res400 = createMockRes();
      const err400 = new Error('parse failed');
      err400.type = 'entity.parse.failed';
      handler(err400, req, res400, () => {});
      expect(res400.statusCode).toBe(400);
      expect(res400.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    });

    test('maps JsonWebTokenError and TokenExpiredError to 401 UNAUTHENTICATED', () => {
      const handler = createErrorHandler(env);
      const req = { requestId: 'req_jwt' };

      const resJwt = createMockRes();
      const errJwt = new Error('invalid token');
      errJwt.name = 'JsonWebTokenError';
      handler(errJwt, req, resJwt, () => {});
      expect(resJwt.statusCode).toBe(401);
      expect(resJwt.body.error.code).toBe(ERROR_CODES.UNAUTHENTICATED);

      const resExp = createMockRes();
      const errExp = new Error('jwt expired');
      errExp.name = 'TokenExpiredError';
      handler(errExp, req, resExp, () => {});
      expect(resExp.statusCode).toBe(401);
      expect(resExp.body.error.code).toBe(ERROR_CODES.UNAUTHENTICATED);
    });

    test('maps CastError and ValidationError to 400 VALIDATION_ERROR', () => {
      const handler = createErrorHandler(env);
      const req = { requestId: 'req_cast' };

      const resCast = createMockRes();
      const errCast = new Error('Cast failed');
      errCast.name = 'CastError';
      handler(errCast, req, resCast, () => {});
      expect(resCast.statusCode).toBe(400);

      const resVal = createMockRes();
      const errVal = new Error('Validation failed');
      errVal.name = 'ValidationError';
      handler(errVal, req, resVal, () => {});
      expect(resVal.statusCode).toBe(400);
    });

    test('in production mode: hides stack traces and internal error names for 500 errors', () => {
      const prodHandler = createErrorHandler({ ...env, NODE_ENV: 'production' });
      const req = {
        requestId: 'req_prod_err',
        log: { error: jest.fn(), warn: jest.fn() },
      };
      const res = createMockRes();
      const unknownErr = new Error('Database connection failed with credentials');

      prodHandler(unknownErr, req, res, () => {});

      expect(res.statusCode).toBe(500);
      expect(res.body.error.code).toBe(ERROR_CODES.INTERNAL_ERROR);
      expect(res.body.error.message).toBe('Internal server error');
      expect(res.body.stack).toBeUndefined();
      expect(res.body.error.stack).toBeUndefined();
    });
  });

  describe('createAuthenticate branch coverage tests', () => {
    let authenticate;

    beforeEach(() => {
      authenticate = createAuthenticate(env);
    });

    function createMockReq(authHeader) {
      return {
        get(header) {
          if (header.toLowerCase() === 'authorization') return authHeader;
          return undefined;
        },
      };
    }

    test('rejects when Authorization header is missing', async () => {
      const req = createMockReq(undefined);
      let errorCaptured;
      await authenticate(req, {}, (err) => {
        errorCaptured = err;
      });

      expect(errorCaptured).toBeInstanceOf(AppError);
      expect(errorCaptured.httpStatus).toBe(401);
    });

    test('rejects when Authorization header is not a Bearer token format', async () => {
      const invalidHeaders = [
        'Basic dXNlcjpwYXNz',
        'Bearer',
        'Bearer token1 token2',
        'Token abcdef',
      ];

      for (const h of invalidHeaders) {
        const req = createMockReq(h);
        let errorCaptured;
        await authenticate(req, {}, (err) => {
          errorCaptured = err;
        });
        expect(errorCaptured).toBeInstanceOf(AppError);
        expect(errorCaptured.httpStatus).toBe(401);
      }
    });

    test('rejects when token is expired or has wrong signature', async () => {
      const expiredToken = jwt.sign(
        { sub: '507f1f77bcf86cd799439011', tv: 1, jti: 'test-jti' },
        env.JWT_ACCESS_SECRET,
        { expiresIn: '-1s', issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE },
      );

      const reqExp = createMockReq(`Bearer ${expiredToken}`);
      let errExp;
      await authenticate(reqExp, {}, (err) => {
        errExp = err;
      });
      expect(errExp.httpStatus).toBe(401);

      const wrongSigToken = jwt.sign(
        { sub: '507f1f77bcf86cd799439011', tv: 1, jti: 'test-jti' },
        'wrong_secret_key_at_least_32_characters_long_abcdef',
        { expiresIn: '15m', issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE },
      );

      const reqSig = createMockReq(`Bearer ${wrongSigToken}`);
      let errSig;
      await authenticate(reqSig, {}, (err) => {
        errSig = err;
      });
      expect(errSig.httpStatus).toBe(401);
    });

    function makeAccessToken(user, customEnv = env) {
      const { token } = signAccessToken(
        {
          userId: (user._id || user.userId).toString(),
          role: user.role,
          tokenVersion: user.tokenVersion,
        },
        customEnv,
      );
      return token;
    }

    test('rejects when user does not exist in database', async () => {
      const nonExistentId = new mongoose.Types.ObjectId().toString();
      const token = makeAccessToken({
        _id: nonExistentId,
        role: ROLES.USER,
        tokenVersion: 1,
      });

      const req = createMockReq(`Bearer ${token}`);
      let errCaptured;
      await authenticate(req, {}, (err) => {
        errCaptured = err;
      });
      expect(errCaptured.httpStatus).toBe(401);
    });

    test('rejects when user status is SUSPENDED or DEACTIVATED', async () => {
      const user = await User.create({
        email: 'suspended@example.com',
        username: 'suspended_user',
        displayName: 'Suspended User',
        passwordHash: 'dummy_hash',
        role: ROLES.USER,
        status: USER_STATUSES.SUSPENDED,
        tokenVersion: 1,
      });

      const token = makeAccessToken(user);
      const req = createMockReq(`Bearer ${token}`);
      let errCaptured;
      await authenticate(req, {}, (err) => {
        errCaptured = err;
      });
      expect(errCaptured.httpStatus).toBe(401);

      user.status = USER_STATUSES.DEACTIVATED;
      await user.save();

      let errDeactivated;
      await authenticate(req, {}, (err) => {
        errDeactivated = err;
      });
      expect(errDeactivated.httpStatus).toBe(401);
    });

    test('rejects when tokenVersion in payload does not match database user tokenVersion', async () => {
      const user = await User.create({
        email: 'tokenver@example.com',
        username: 'token_ver_user',
        displayName: 'Token Ver User',
        passwordHash: 'dummy_hash',
        role: ROLES.USER,
        status: USER_STATUSES.ACTIVE,
        tokenVersion: 2, // User bumped tokenVersion to revoke old tokens
      });

      const oldToken = jwt.sign(
        { sub: user._id.toString(), tv: 1, jti: 'old-jti' },
        env.JWT_ACCESS_SECRET,
        { expiresIn: '15m', issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE },
      );

      const req = createMockReq(`Bearer ${oldToken}`);
      let errCaptured;
      await authenticate(req, {}, (err) => {
        errCaptured = err;
      });
      expect(errCaptured.httpStatus).toBe(401);
    });

    test('rejects when token was issued before passwordChangedAt', async () => {
      const user = await User.create({
        email: 'pwchanged@example.com',
        username: 'pw_changed_user',
        displayName: 'PW Changed User',
        passwordHash: 'dummy_hash',
        role: ROLES.USER,
        status: USER_STATUSES.ACTIVE,
        tokenVersion: 1,
        passwordChangedAt: new Date(Date.now() + 5000), // Changed in future relative to iat
      });

      const token = makeAccessToken(user);
      const req = createMockReq(`Bearer ${token}`);
      let errCaptured;
      await authenticate(req, {}, (err) => {
        errCaptured = err;
      });
      expect(errCaptured.httpStatus).toBe(401);
    });

    test('succeeds for valid active user: populates req.auth and calls next() without error', async () => {
      const user = await User.create({
        email: 'valid_auth@example.com',
        username: 'valid_auth_user',
        displayName: 'Valid Auth User',
        passwordHash: 'dummy_hash',
        role: ROLES.USER,
        status: USER_STATUSES.ACTIVE,
        tokenVersion: 1,
        emailVerifiedAt: new Date(),
      });

      const token = makeAccessToken(user);
      const req = createMockReq(`Bearer ${token}`);
      let errCaptured = null;
      let nextCalled = false;

      await authenticate(req, {}, (err) => {
        errCaptured = err;
        nextCalled = true;
      });

      expect(errCaptured).toBeUndefined();
      expect(nextCalled).toBe(true);
      expect(req.auth).toBeDefined();
      expect(req.auth.userId).toBe(user._id.toString());
      expect(req.auth.role).toBe(ROLES.USER);
      expect(req.auth.emailVerified).toBe(true);
    });
  });
});

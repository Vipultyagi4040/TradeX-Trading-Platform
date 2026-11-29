import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { sendError } from '../utils/apiResponse.js';

function ipFallbackKey(req) {
  return `ip:${ipKeyGenerator(req.ip || '127.0.0.1')}`;
}

function buildLimiter({
  windowMs,
  max,
  keyGenerator,
  skipSuccessfulRequests = false,
  message = 'Too many requests; try again later',
}) {
  return rateLimit({
    windowMs,
    max,
    skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    handler(req, res) {
      const resetSec = req.rateLimit?.resetTime
        ? Math.max(1, Math.ceil((req.rateLimit.resetTime.getTime() - Date.now()) / 1000))
        : Math.ceil(windowMs / 1000);
      res.setHeader('Retry-After', String(resetSec));
      return sendError(res, 429, { code: ERROR_CODES.RATE_LIMITED, message }, req.requestId);
    },
  });
}

/**
 * Creates isolated rate-limiter middlewares matching PRD Section 21.1 thresholds.
 * @param {object} [overrides] - Optional limit overrides for testing.
 */
export function createRateLimiters(overrides = {}) {
  const FIFTEEN_MIN = 15 * 60 * 1000;
  const ONE_HOUR = 60 * 60 * 1000;
  const ONE_MIN = 60 * 1000;

  return {
    globalLimiter: buildLimiter({
      windowMs: FIFTEEN_MIN,
      max: overrides.globalMax ?? 300,
    }),
    loginLimiter: buildLimiter({
      windowMs: FIFTEEN_MIN,
      max: overrides.loginMax ?? 10,
      skipSuccessfulRequests: true,
      message: 'Too many login attempts; please try again later',
    }),
    registerLimiter: buildLimiter({
      windowMs: ONE_HOUR,
      max: overrides.registerMax ?? 5,
      message: 'Too many registration attempts; please try again later',
    }),
    forgotPasswordIpLimiter: buildLimiter({
      windowMs: ONE_HOUR,
      max: overrides.forgotIpMax ?? 5,
    }),
    forgotPasswordEmailLimiter: buildLimiter({
      windowMs: ONE_HOUR,
      max: overrides.forgotEmailMax ?? 3,
      keyGenerator: (req) => {
        const email =
          typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        return email ? `email:${email}` : ipFallbackKey(req);
      },
    }),
    refreshLimiter: buildLimiter({
      windowMs: FIFTEEN_MIN,
      max: overrides.refreshMax ?? 60,
    }),
    passwordVerifyLimiter: buildLimiter({
      windowMs: FIFTEEN_MIN,
      max: overrides.passwordVerifyMax ?? 15,
      keyGenerator: (req) => (req.auth?.userId ? `user:${req.auth.userId}` : ipFallbackKey(req)),
      message: 'Too many verification attempts; please try again later',
    }),
    orderLimiter: buildLimiter({
      windowMs: ONE_MIN,
      max: overrides.orderMax ?? 30,
      keyGenerator: (req) => (req.auth?.userId ? `user:${req.auth.userId}` : ipFallbackKey(req)),
    }),
    searchLimiter: buildLimiter({
      windowMs: ONE_MIN,
      max: overrides.searchMax ?? 60,
      keyGenerator: (req) => (req.auth?.userId ? `user:${req.auth.userId}` : ipFallbackKey(req)),
    }),
    adminLimiter: buildLimiter({
      windowMs: ONE_MIN,
      max: overrides.adminMax ?? 120,
      keyGenerator: (req) => (req.auth?.userId ? `user:${req.auth.userId}` : ipFallbackKey(req)),
    }),
  };
}

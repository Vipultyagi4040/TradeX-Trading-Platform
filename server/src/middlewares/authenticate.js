import { ERROR_CODES } from '../constants/errorCodes.js';
import { USER_STATUSES } from '../constants/roles.js';
import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/crypto.js';

/**
 * Extracts bearer token from Authorization header.
 * @param {string | undefined} headerValue
 * @returns {string | null}
 */
function extractBearerToken(headerValue) {
  if (!headerValue || typeof headerValue !== 'string') return null;
  const parts = headerValue.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    return null;
  }
  return parts[1].trim();
}

/**
 * Creates `authenticate` middleware bound to validated startup env (PRD Section 19.1).
 * Verifies JWT signature/claims and reloads user status, tokenVersion, and passwordChangedAt.
 * @param {object} env
 * @returns {import('express').RequestHandler}
 */
export function createAuthenticate(env) {
  return async function authenticateMiddleware(req, _res, next) {
    try {
      const token = extractBearerToken(req.get('authorization'));
      if (!token) {
        return next(new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required'));
      }

      let payload;
      try {
        payload = verifyAccessToken(token, env);
      } catch {
        return next(new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required'));
      }

      const user = await User.findById(payload.sub)
        .select('_id role status tokenVersion passwordChangedAt emailVerifiedAt preferences')
        .lean();

      if (!user || user.status !== USER_STATUSES.ACTIVE) {
        return next(new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required'));
      }

      if (typeof payload.tv !== 'number' || user.tokenVersion !== payload.tv) {
        return next(new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required'));
      }

      if (user.passwordChangedAt && typeof payload.iat === 'number') {
        const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
        if (changedAtSec > payload.iat) {
          return next(new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required'));
        }
      }

      req.auth = {
        userId: user._id.toString(),
        role: user.role,
        jti: payload.jti,
        emailVerified: Boolean(user.emailVerifiedAt),
        afterHoursSimulation: user.preferences?.afterHoursSimulation !== false,
      };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

import { ERROR_CODES } from '../constants/errorCodes.js';
import { AppError } from '../utils/AppError.js';
import { verifyCsrfToken } from '../utils/crypto.js';

/**
 * Extracts origin string from Origin or Referer header.
 * @param {import('express').Request} req
 * @returns {string | null}
 */
function extractRequestOrigin(req) {
  const origin = req.get('origin');
  if (origin) return origin.trim();
  const referer = req.get('referer');
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

/**
 * Enforces Origin allow-list + custom CSRF header/token on cookie-authenticated endpoints
 * (`/auth/refresh`, `/auth/logout`) per PRD Section 10.1.
 * @param {object} env
 * @returns {import('express').RequestHandler}
 */
export function createCsrfMiddleware(env) {
  const allowSet = new Set(env.CORS_ORIGINS_LIST);

  return function csrfMiddleware(req, _res, next) {
    const requestOrigin = extractRequestOrigin(req);
    if (!requestOrigin || !allowSet.has(requestOrigin)) {
      return next(new AppError(ERROR_CODES.FORBIDDEN, 403, 'CSRF validation failed'));
    }

    const xRequestedWith = req.get('x-requested-with');
    const csrfToken = req.get('x-csrf-token');

    const hasCustomHeader = xRequestedWith === 'XMLHttpRequest';
    const hasSignedCsrfToken = csrfToken ? verifyCsrfToken(csrfToken, env.CSRF_SECRET) : false;

    if (!hasCustomHeader && !hasSignedCsrfToken) {
      return next(new AppError(ERROR_CODES.FORBIDDEN, 403, 'CSRF validation failed'));
    }

    return next();
  };
}

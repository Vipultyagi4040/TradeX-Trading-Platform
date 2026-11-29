import { ERROR_CODES } from '../constants/errorCodes.js';
import { AppError } from '../utils/AppError.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively checks an object/array for MongoDB operator keys (`$...`), dotted keys,
 * or prototype-pollution keys (PRD Section 21.1.E).
 * @param {unknown} value
 * @returns {boolean}
 */
export function hasUnsafeKeys(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeKeys(item));
  }
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (hasUnsafeKeys(value[key])) {
      return true;
    }
  }
  return false;
}

/**
 * Rejects TRACE/CONNECT methods globally and blocks NoSQL operator / dotted keys before any DB query.
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 */
export function sanitizeInputMiddleware(req, _res, next) {
  if (req.method === 'TRACE' || req.method === 'CONNECT') {
    return next(
      new AppError(ERROR_CODES.METHOD_NOT_ALLOWED, 405, `HTTP method ${req.method} is not allowed`),
    );
  }

  if (hasUnsafeKeys(req.body) || hasUnsafeKeys(req.query) || hasUnsafeKeys(req.params)) {
    return next(
      new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        400,
        'Request contains prohibited operator or dotted key names',
      ),
    );
  }

  return next();
}

const BODY_CONTENT_METHODS = new Set(['POST', 'PUT', 'PATCH']);

/**
 * Rejects non-JSON request payloads on mutating endpoints with 415 Unsupported Media Type.
 * Empty-body POST/PATCH actions (e.g., `/auth/logout`, `/auth/refresh`) remain allowed.
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 */
export function requireJsonContentTypeMiddleware(req, _res, next) {
  if (!BODY_CONTENT_METHODS.has(req.method)) {
    return next();
  }
  const hasContentLength = Number(req.get('content-length') || 0) > 0;
  const hasTransferEncoding = Boolean(req.get('transfer-encoding'));
  if (!hasContentLength && !hasTransferEncoding) {
    return next();
  }
  if (req.is('application/json') || req.is('application/*+json')) {
    return next();
  }
  return next(
    new AppError(ERROR_CODES.VALIDATION_ERROR, 415, 'Content-Type must be application/json'),
  );
}

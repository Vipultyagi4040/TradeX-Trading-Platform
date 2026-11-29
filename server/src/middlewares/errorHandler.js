import { ZodError } from 'zod';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/apiResponse.js';
import { formatZodIssues } from './validate.js';

const ERROR_BY_TYPE = new Map([
  [
    'entity.too.large',
    {
      status: 413,
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: 'Request payload exceeds allowed size limit',
    },
  ],
  [
    'entity.parse.failed',
    {
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Malformed JSON payload',
    },
  ],
]);

const ERROR_BY_NAME = new Map([
  [
    'ValidationError',
    { status: 400, code: ERROR_CODES.VALIDATION_ERROR, message: 'Invalid request input' },
  ],
  [
    'CastError',
    { status: 400, code: ERROR_CODES.VALIDATION_ERROR, message: 'Invalid request input' },
  ],
  [
    'JsonWebTokenError',
    { status: 401, code: ERROR_CODES.UNAUTHENTICATED, message: 'Authentication required' },
  ],
  [
    'TokenExpiredError',
    { status: 401, code: ERROR_CODES.UNAUTHENTICATED, message: 'Authentication required' },
  ],
]);

function mapKnownError(err) {
  if (err instanceof AppError) {
    return { status: err.httpStatus, code: err.code, message: err.message, details: err.details };
  }
  if (err instanceof ZodError) {
    return {
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Request validation failed',
      details: formatZodIssues(err),
    };
  }
  if (err?.code === 11000) {
    return {
      status: 409,
      code: ERROR_CODES.CONFLICT,
      message: 'A conflicting resource already exists',
    };
  }
  return (
    ERROR_BY_TYPE.get(err?.type) ||
    ERROR_BY_NAME.get(err?.name) || {
      status: 500,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
    }
  );
}

/**
 * Central Express error handler (PRD Section 23).
 * Never exposes stack traces or MongoDB index/schema internals in responses.
 * @param {object} env
 * @returns {import('express').ErrorRequestHandler}
 */
export function createErrorHandler(env) {
  const isProd = env.NODE_ENV === 'production';

  return function errorHandler(err, req, res, _next) {
    const mapped = mapKnownError(err);
    const log = req.log || logger;

    if (mapped.status >= 500) {
      log.error(
        isProd ? { code: mapped.code, errName: err?.name } : { err },
        'Unhandled server error',
      );
    } else if (mapped.status >= 400) {
      log.warn({ code: mapped.code, status: mapped.status }, mapped.message);
    }

    if (err?.retryAfterSeconds) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }

    return sendError(
      res,
      mapped.status,
      {
        code: mapped.code,
        message: mapped.message,
        details: mapped.details,
      },
      req.requestId,
    );
  };
}

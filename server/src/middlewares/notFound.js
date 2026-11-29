import { ERROR_CODES } from '../constants/errorCodes.js';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/apiResponse.js';

/**
 * Rejects unmatched routes with 404 NOT_FOUND.
 */
export function notFoundHandler(req, _res, next) {
  next(
    new AppError(
      ERROR_CODES.NOT_FOUND,
      404,
      `Route ${req.method} ${req.originalUrl.split('?')[0]} not found`,
    ),
  );
}

/**
 * Returns 405 Method Not Allowed with a standard `Allow` header (PRD Section 18).
 * @param {string[]} allowedMethods
 * @returns {import('express').RequestHandler}
 */
export function methodNotAllowed(allowedMethods) {
  const allowHeader = allowedMethods.join(', ');
  return function methodNotAllowedHandler(req, res) {
    res.setHeader('Allow', allowHeader);
    return sendError(
      res,
      405,
      {
        code: ERROR_CODES.METHOD_NOT_ALLOWED,
        message: `Method ${req.method} is not allowed on this endpoint`,
      },
      req.requestId,
    );
  };
}

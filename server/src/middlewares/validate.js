import { ERROR_CODES } from '../constants/errorCodes.js';
import { AppError } from '../utils/AppError.js';

/**
 * Formats Zod issues into standardized field-level error details.
 * @param {import('zod').ZodError} zodError
 * @returns {Array<{ field: string, message: string }>}
 */
export function formatZodIssues(zodError) {
  return zodError.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'root',
    message: issue.message,
  }));
}

/**
 * Validates `req.params`, `req.query`, and `req.body` against strict Zod schemas.
 * Replaces validated properties on `req` with parsed/stripped values.
 * @param {{ params?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny, body?: import('zod').ZodTypeAny }} schemas
 * @returns {import('express').RequestHandler}
 */
export function validate(schemas) {
  return function validateMiddleware(req, _res, next) {
    const targets = ['params', 'query', 'body'];
    for (const key of targets) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (!result.success) {
        return next(
          new AppError(
            ERROR_CODES.VALIDATION_ERROR,
            400,
            'Request validation failed',
            formatZodIssues(result.error),
          ),
        );
      }
      req[key] = result.data;
    }
    return next();
  };
}

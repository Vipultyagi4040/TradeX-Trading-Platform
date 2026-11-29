import { randomUUID } from 'node:crypto';
import { logger } from '../config/logger.js';

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

/**
 * Attaches a unique `requestId` and request-scoped child logger to every request/response.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function requestIdMiddleware(req, res, next) {
  const incoming = req.get('x-request-id');
  const requestId = incoming && SAFE_REQUEST_ID_RE.test(incoming) ? incoming : randomUUID();
  req.requestId = requestId;
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  req.log = logger.child({ requestId, method: req.method, path: req.originalUrl.split('?')[0] });
  next();
}

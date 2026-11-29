import { ERROR_CODES } from '../constants/errorCodes.js';
import { AUDIT_ACTIONS } from '../constants/orderStatus.js';
import { ACTOR_ROLES } from '../constants/roles.js';
import { AuditLog } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { hmacIp } from '../utils/crypto.js';

/**
 * Role-based authorization middleware (deny by default, PRD Section 19.2).
 * Records an `ACCESS_DENIED` audit entry whenever an authenticated user is rejected.
 * @param {...string} allowedRoles
 * @returns {import('express').RequestHandler}
 */
export function authorize(...allowedRoles) {
  const allowSet = new Set(allowedRoles);

  return async function authorizeMiddleware(req, _res, next) {
    if (!req.auth || !req.auth.role) {
      return next(new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required'));
    }

    if (!allowSet.has(req.auth.role)) {
      try {
        const ipSecret = req.app.locals.env?.HMAC_IP_SECRET;
        await AuditLog.create({
          actorId: req.auth.userId,
          actorRole: req.auth.role || ACTOR_ROLES.USER,
          action: AUDIT_ACTIONS.ACCESS_DENIED,
          targetType: 'Route',
          targetId: `${req.method} ${req.originalUrl.split('?')[0]}`.slice(0, 128),
          metadata: { requiredRoles: allowedRoles },
          requestId: req.requestId,
          ipHash: ipSecret ? hmacIp(req.ip, ipSecret) : undefined,
          userAgent: (req.get('user-agent') || '').slice(0, 256),
        });
      } catch {
        // Never mask 403 if audit persistence hits a transient issue
      }

      return next(new AppError(ERROR_CODES.FORBIDDEN, 403, 'Insufficient permissions'));
    }

    return next();
  };
}

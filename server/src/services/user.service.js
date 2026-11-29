import { runInTransaction } from '../config/db.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { AUDIT_ACTIONS } from '../constants/orderStatus.js';
import { refreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';
import { verifyPassword } from '../utils/crypto.js';

export function createUserService({ env, auditService, realtime = null }) {
  return {
    async getMe(userId) {
      const user = await userRepository.findSafeById(userId);
      if (!user) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
      }
      return user.toJSON();
    },

    async updateMe(userId, payload) {
      const updates = {};
      if (payload.displayName !== undefined) {
        updates.displayName = payload.displayName;
      }
      if (payload.preferences?.theme !== undefined) {
        updates['preferences.theme'] = payload.preferences.theme;
      }
      if (payload.preferences?.defaultOrderType !== undefined) {
        updates['preferences.defaultOrderType'] = payload.preferences.defaultOrderType;
      }
      if (payload.preferences?.afterHoursSimulation !== undefined) {
        updates['preferences.afterHoursSimulation'] = payload.preferences.afterHoursSimulation;
      }
      const notif = payload.preferences?.notifications;
      if (notif) {
        if (notif.orderFills !== undefined) {
          updates['preferences.notifications.orderFills'] = notif.orderFills;
        }
        if (notif.priceAlerts !== undefined) {
          updates['preferences.notifications.priceAlerts'] = notif.priceAlerts;
        }
        if (notif.sessionUpdates !== undefined) {
          updates['preferences.notifications.sessionUpdates'] = notif.sessionUpdates;
        }
      }
      const updated = await userRepository.updateProfile(userId, updates);
      if (!updated) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
      }
      return updated.toJSON();
    },

    async deactivateMe(userId, password, context) {
      const user = await userRepository.findByIdForAuth(userId);
      if (!user) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
      }
      const valid = await verifyPassword(user.passwordHash, password);
      if (!valid) {
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid password');
      }
      await runInTransaction(async (session) => {
        await userRepository.deactivateUser(userId, session);
        await refreshTokenRepository.revokeAllForUser(userId, session);
        await auditService.record({
          actorId: userId,
          actorRole: user.role,
          action: AUDIT_ACTIONS.USER_DEACTIVATED,
          targetType: 'User',
          targetId: userId,
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
          session,
        });
      });
      realtime?.disconnectUser(String(userId), 'ACCOUNT_DEACTIVATED');
    },
  };
}

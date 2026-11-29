import mongoose from 'mongoose';
import { runInTransaction } from '../config/db.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import {
  AUDIT_ACTIONS,
  ORDER_SIDES,
  ORDER_STATUSES,
  TRANSACTION_REF_TYPES,
  TRANSACTION_TYPES,
} from '../constants/orderStatus.js';
import { ROLES, USER_STATUSES } from '../constants/roles.js';
import { AuditLog, Order, Setting, Trade, User } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { orderRepository } from '../repositories/order.repository.js';
import { portfolioRepository } from '../repositories/portfolio.repository.js';
import { refreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { stockRepository } from '../repositories/stock.repository.js';
import { transactionRepository } from '../repositories/transaction.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { DEFAULT_SETTINGS } from '../scripts/seedStocks.js';
import { AppError } from '../utils/AppError.js';
import { signAdminReauthToken, verifyAdminReauthToken, verifyPassword } from '../utils/crypto.js';
import { cmpMoney, formatCash, fromDecimal128, mulPriceQty } from '../utils/money.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { SETTING_KEYS } from '../validators/admin.validator.js';

const DEFAULT_SETTINGS_MAP = Object.fromEntries(DEFAULT_SETTINGS.map((s) => [s.key, s.value]));

const SUSPICIOUS_RATE_PER_MIN = 30;
const SUSPICIOUS_REJECTS_PER_10MIN = 20;
const SUSPICIOUS_ROUND_TRIPS_PER_HOUR = 10;

async function detectHighOrderRate(oneMinAgo) {
  const rows = await Order.aggregate([
    { $match: { createdAt: { $gte: oneMinAgo } } },
    { $group: { _id: '$userId', count: { $sum: 1 } } },
    { $match: { count: { $gt: SUSPICIOUS_RATE_PER_MIN } } },
  ]);
  return rows.map((r) => ({
    rule: 'HIGH_ORDER_RATE',
    userId: r._id.toString(),
    count: r.count,
    threshold: SUSPICIOUS_RATE_PER_MIN,
    window: '1m',
  }));
}

async function detectHighRejectRate(tenMinAgo) {
  const rows = await Order.aggregate([
    { $match: { status: ORDER_STATUSES.REJECTED, createdAt: { $gte: tenMinAgo } } },
    { $group: { _id: '$userId', count: { $sum: 1 } } },
    { $match: { count: { $gt: SUSPICIOUS_REJECTS_PER_10MIN } } },
  ]);
  return rows.map((r) => ({
    rule: 'HIGH_REJECT_RATE',
    userId: r._id.toString(),
    count: r.count,
    threshold: SUSPICIOUS_REJECTS_PER_10MIN,
    window: '10m',
  }));
}

async function detectLargeNotionalOrders(oneDayAgo, thresholdStr) {
  const recentOrders = await Order.find({
    createdAt: mongoose.trusted({ $gte: oneDayAgo }),
    status: mongoose.trusted({ $in: [ORDER_STATUSES.OPEN, ORDER_STATUSES.EXECUTED] }),
  })
    .select('userId symbol quantity avgFillPrice limitPrice priceSnapshot createdAt')
    .lean();

  const flags = [];
  for (const order of recentOrders) {
    const rawPrice = order.avgFillPrice ?? order.limitPrice ?? order.priceSnapshot?.price ?? null;
    if (!rawPrice) continue;
    const notional = formatCash(mulPriceQty(fromDecimal128(rawPrice, 4), order.quantity));
    if (cmpMoney(notional, thresholdStr) > 0) {
      flags.push({
        rule: 'LARGE_NOTIONAL_ORDER',
        userId: order.userId.toString(),
        orderId: order._id.toString(),
        symbol: order.symbol,
        notional,
        threshold: thresholdStr,
      });
    }
  }
  return flags;
}

async function detectRapidChurn(oneHourAgo) {
  const rows = await Trade.aggregate([
    { $match: { executedAt: { $gte: oneHourAgo } } },
    {
      $group: {
        _id: { userId: '$userId', symbol: '$symbol' },
        buys: { $sum: { $cond: [{ $eq: ['$side', ORDER_SIDES.BUY] }, 1, 0] } },
        sells: { $sum: { $cond: [{ $eq: ['$side', ORDER_SIDES.SELL] }, 1, 0] } },
      },
    },
    { $project: { roundTrips: { $min: ['$buys', '$sells'] } } },
    { $match: { roundTrips: { $gt: SUSPICIOUS_ROUND_TRIPS_PER_HOUR } } },
  ]);
  return rows.map((r) => ({
    rule: 'RAPID_CHURN',
    userId: r._id.userId.toString(),
    symbol: r._id.symbol,
    roundTrips: r.roundTrips,
    threshold: SUSPICIOUS_ROUND_TRIPS_PER_HOUR,
    window: '1h',
  }));
}

/**
 * Admin management, oversight, system settings, and audit inspection service
 * (PRD Sections 7, 10.6, 18.7, 20.10 Scenario 5, and SEC-AZ-6 / SEC-SUSP).
 */
export function createAdminService({
  env,
  auditService,
  marketDataService,
  portfolioService,
  tradingService,
  realtime = null,
  nowFn = () => Date.now(),
}) {
  function notifyTradingToggle(symbol, isTradable, reason, cancelledOrders) {
    if (!realtime) return;
    if (!isTradable) {
      realtime.emitSystemNotice(null, {
        severity: 'warning',
        title: `${symbol} trading halted`,
        message: reason || `${symbol} has been halted by an administrator.`,
        symbol,
        timestamp: new Date(nowFn()).toISOString(),
      });
    }
    for (const ord of cancelledOrders) {
      realtime.emitOrderUpdate(String(ord.userId), ord);
    }
  }

  async function notifyMarketHoursChange(changes) {
    if (
      !realtime ||
      !changes.some(
        (c) => c.key === 'marketHoursOverride' || c.key === 'paperTradingSimulationMode',
      )
    ) {
      return;
    }
    try {
      const status = await marketDataService.getMarketStatus();
      realtime.emitMarketStatus(status);
    } catch {
      // Best-effort broadcast
    }
  }
  function auditContext(actorId, actorRole, context = {}) {
    return {
      actorId,
      actorRole,
      requestId: context.requestId,
      ip: context.ip,
      userAgent: context.userAgent,
      hmacSecret: env.HMAC_IP_SECRET,
    };
  }

  async function verifyAdminStepUp({ actorId, password, reauthToken }) {
    if (reauthToken) {
      try {
        const payload = verifyAdminReauthToken(reauthToken, env);
        if (payload.sub === actorId) {
          return true;
        }
      } catch {
        // Fall through to password check or 403 rejection
      }
    }

    if (password) {
      const admin = await userRepository.findByIdForAuth(actorId);
      if (admin && (await verifyPassword(admin.passwordHash, password))) {
        return true;
      }
    }

    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      403,
      'Admin re-authentication required for this sensitive operation',
    );
  }

  async function loadMergedSettings() {
    const docs = await Setting.find({ key: mongoose.trusted({ $in: SETTING_KEYS }) }).lean();
    const map = { ...DEFAULT_SETTINGS_MAP };
    for (const d of docs) {
      map[d.key] = d.value;
    }
    return map;
  }

  return {
    async reauthenticate(actorId, password) {
      const admin = await userRepository.findByIdForAuth(actorId);
      if (!admin || !(await verifyPassword(admin.passwordHash, password))) {
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid admin password');
      }
      const { token, expiresIn } = signAdminReauthToken(actorId, env);
      return { reauthToken: token, expiresIn };
    },

    async getStats() {
      const nowMs = nowFn();
      const sevenDaysAgo = new Date(nowMs - 7 * 24 * 60 * 60 * 1000);
      const oneDayAgo = new Date(nowMs - 24 * 60 * 60 * 1000);

      const [users, orders, marketStatus] = await Promise.all([
        userRepository.getUserStats(sevenDaysAgo),
        orderRepository.getStatsSummary(oneDayAgo),
        marketDataService.getMarketStatus().catch(() => ({
          isOpen: false,
          session: 'CLOSED',
          source: 'STALE',
          asOf: new Date(nowMs).toISOString(),
        })),
      ]);

      return {
        users,
        orders: {
          total: orders.total,
          executed: orders.executed,
          open: orders.open,
          pending: orders.pending,
          cancelled: orders.cancelled,
          rejected: orders.rejected,
          last24h: orders.last24h,
        },
        topSymbols: orders.topSymbols,
        provider: {
          name: env.MARKET_PROVIDER,
          status: marketStatus,
        },
      };
    },

    async listUsers(query) {
      const { page, limit, skip } = parsePagination(query);
      const { items, total } = await userRepository.listAdmin({
        q: query.q,
        status: query.status,
        role: query.role,
        skip,
        limit,
      });
      return { users: items, meta: buildPaginationMeta({ page, limit, total }) };
    },

    async getUserDetail(actorId, actorRole, targetUserId, context) {
      const user = await userRepository.findSafeById(targetUserId);
      if (!user) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
      }

      await auditService.record({
        ...auditContext(actorId, actorRole, context),
        action: AUDIT_ACTIONS.ADMIN_VIEW_USER_DATA,
        targetType: 'User',
        targetId: targetUserId,
        metadata: { view: 'profile' },
      });

      return user.toJSON();
    },

    async updateUserStatus(actorId, actorRole, targetUserId, { status, reason }, context) {
      if (targetUserId === actorId && status === USER_STATUSES.SUSPENDED) {
        throw new AppError(ERROR_CODES.CONFLICT, 409, 'Admins cannot suspend themselves');
      }

      const now = new Date(nowFn());
      const updatedUser = await runInTransaction(async (session) => {
        const target = await User.findById(targetUserId).session(session);
        if (!target) {
          throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
        }
        if (target.status === USER_STATUSES.DEACTIVATED) {
          throw new AppError(
            ERROR_CODES.INVALID_STATE_TRANSITION,
            409,
            'Deactivated accounts cannot be modified',
          );
        }

        if (
          status === USER_STATUSES.SUSPENDED &&
          target.role === ROLES.ADMIN &&
          target.status === USER_STATUSES.ACTIVE &&
          (await userRepository.countActiveAdmins(session)) <= 1
        ) {
          throw new AppError(
            ERROR_CODES.CONFLICT,
            409,
            'Cannot suspend the last remaining active admin',
          );
        }

        const updated = await userRepository.updateStatusInTx(
          targetUserId,
          { status, reason, actorId, now },
          session,
        );

        let cancelledOrdersCount = 0;
        if (status === USER_STATUSES.SUSPENDED) {
          const openOrders = await orderRepository.listOpenOrdersByUserInTx(targetUserId, session);
          for (const order of openOrders) {
            const released = await tradingService.releaseReservationInTx(
              order,
              ORDER_STATUSES.CANCELLED,
              { cancelledAt: now },
              session,
            );
            if (released) cancelledOrdersCount += 1;
          }
          await refreshTokenRepository.revokeAllForUser(targetUserId, session);
        }

        await auditService.record({
          ...auditContext(actorId, actorRole, context),
          action:
            status === USER_STATUSES.SUSPENDED
              ? AUDIT_ACTIONS.USER_SUSPENDED
              : AUDIT_ACTIONS.USER_REACTIVATED,
          targetType: 'User',
          targetId: targetUserId,
          metadata: {
            previousStatus: target.status,
            newStatus: status,
            reason,
            cancelledOrdersCount,
          },
          session,
        });

        return updated.toJSON();
      });

      if (status === USER_STATUSES.SUSPENDED) {
        realtime?.disconnectUser(targetUserId, 'ACCOUNT_SUSPENDED');
      }
      return updatedUser;
    },

    async updateUserRole(
      actorId,
      actorRole,
      targetUserId,
      { role, password },
      reauthToken,
      context,
    ) {
      await verifyAdminStepUp({ actorId, password, reauthToken });

      if (targetUserId === actorId && role !== ROLES.ADMIN) {
        throw new AppError(ERROR_CODES.CONFLICT, 409, 'Admins cannot demote themselves');
      }

      const updatedUser = await runInTransaction(async (session) => {
        const target = await User.findById(targetUserId).session(session);
        if (!target) {
          throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
        }
        if (
          target.role === ROLES.ADMIN &&
          target.status === USER_STATUSES.ACTIVE &&
          role !== ROLES.ADMIN &&
          (await userRepository.countActiveAdmins(session)) <= 1
        ) {
          throw new AppError(
            ERROR_CODES.CONFLICT,
            409,
            'Cannot demote the last remaining active admin',
          );
        }

        const updated = await userRepository.updateRoleInTx(targetUserId, role, session);
        await refreshTokenRepository.revokeAllForUser(targetUserId, session);

        await auditService.record({
          ...auditContext(actorId, actorRole, context),
          action: AUDIT_ACTIONS.ROLE_CHANGED,
          targetType: 'User',
          targetId: targetUserId,
          metadata: { previousRole: target.role, newRole: role },
          session,
        });

        return updated.toJSON();
      });

      realtime?.disconnectUser(targetUserId, 'ROLE_CHANGED');
      return updatedUser;
    },

    async revokeUserSessions(actorId, actorRole, targetUserId, context) {
      await runInTransaction(async (session) => {
        const target = await User.findById(targetUserId).session(session);
        if (!target) {
          throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
        }

        await userRepository.bumpTokenVersion(targetUserId, session);
        await refreshTokenRepository.revokeAllForUser(targetUserId, session);

        await auditService.record({
          ...auditContext(actorId, actorRole, context),
          action: AUDIT_ACTIONS.SESSIONS_REVOKED,
          targetType: 'User',
          targetId: targetUserId,
          session,
        });
      });

      realtime?.disconnectUser(targetUserId, 'SESSIONS_REVOKED');
    },

    async getUserPortfolio(actorId, actorRole, targetUserId, context) {
      const target = await userRepository.findSafeById(targetUserId);
      if (!target) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
      }

      const [summary, holdingsResult] = await Promise.all([
        portfolioService.getSummary(targetUserId),
        portfolioService.getHoldings(targetUserId),
      ]);

      await auditService.record({
        ...auditContext(actorId, actorRole, context),
        action: AUDIT_ACTIONS.ADMIN_VIEW_USER_DATA,
        targetType: 'User',
        targetId: targetUserId,
        metadata: { view: 'portfolio' },
      });

      return { summary, holdings: holdingsResult.holdings };
    },

    async getUserOrders(actorId, actorRole, targetUserId, query, context) {
      const target = await userRepository.findSafeById(targetUserId);
      if (!target) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
      }

      const result = await tradingService.listOrders(targetUserId, query);

      await auditService.record({
        ...auditContext(actorId, actorRole, context),
        action: AUDIT_ACTIONS.ADMIN_VIEW_USER_DATA,
        targetType: 'User',
        targetId: targetUserId,
        metadata: { view: 'orders' },
      });

      return result;
    },

    async adjustUserBalance(actorId, actorRole, targetUserId, { amount, reason }, context) {
      const formattedDelta = formatCash(amount);
      return runInTransaction(async (session) => {
        const targetPf = await portfolioRepository.findByUserId(targetUserId, session);
        if (!targetPf) {
          throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User portfolio not found');
        }

        const updatedPf = await portfolioRepository.adjustCashAtomically(
          targetUserId,
          formattedDelta,
          session,
        );
        if (!updatedPf) {
          throw new AppError(
            ERROR_CODES.INSUFFICIENT_FUNDS,
            422,
            'Adjustment would reduce available cash below zero',
          );
        }

        const balanceAfter = updatedPf.cash.toString();
        await transactionRepository.appendEntry(
          {
            userId: targetUserId,
            type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
            amount: formattedDelta,
            balanceAfter,
            reservedAfter: updatedPf.reservedCash.toString(),
            refType: TRANSACTION_REF_TYPES.ADMIN,
            refId: new mongoose.Types.ObjectId(actorId),
            description: reason,
          },
          session,
        );

        await auditService.record({
          ...auditContext(actorId, actorRole, context),
          action: AUDIT_ACTIONS.BALANCE_ADJUSTED,
          targetType: 'Portfolio',
          targetId: targetUserId,
          metadata: { amount: formattedDelta, balanceAfter, reason },
          session,
        });

        return updatedPf.toJSON();
      });
    },

    async listStocks(query) {
      const { page, limit, skip } = parsePagination(query);
      const { items, total } = await stockRepository.listAdmin({
        q: query.q,
        sector: query.sector,
        isActive: query.isActive,
        isTradable: query.isTradable,
        skip,
        limit,
      });
      return { stocks: items, meta: buildPaginationMeta({ page, limit, total }) };
    },

    async createStock(actorId, actorRole, input, context) {
      const existing = await stockRepository.findAnyBySymbol(input.symbol);
      if (existing) {
        throw new AppError(ERROR_CODES.CONFLICT, 409, `Stock "${input.symbol}" already exists`);
      }

      const created = await stockRepository.createStock({
        ...input,
        providerSymbol: input.providerSymbol || input.symbol,
        updatedBy: actorId,
      });

      await auditService.record({
        ...auditContext(actorId, actorRole, context),
        action: AUDIT_ACTIONS.STOCK_CREATED,
        targetType: 'Stock',
        targetId: created.symbol,
        metadata: { symbol: created.symbol, name: created.name, isTradable: created.isTradable },
      });

      return created.toJSON();
    },

    async updateStock(actorId, actorRole, symbol, input, context) {
      const updated = await stockRepository.updateStock(symbol, {
        ...input,
        updatedBy: actorId,
      });
      if (!updated) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, `Stock "${symbol}" not found`);
      }

      await auditService.record({
        ...auditContext(actorId, actorRole, context),
        action: AUDIT_ACTIONS.STOCK_UPDATED,
        targetType: 'Stock',
        targetId: updated.symbol,
        metadata: { updatedFields: Object.keys(input) },
      });

      return updated.toJSON();
    },

    async toggleStockTrading(
      actorId,
      actorRole,
      symbol,
      { isTradable, reason, password },
      reauthToken,
      context,
    ) {
      const existing = await stockRepository.findAnyBySymbol(symbol);
      if (!existing) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, `Stock "${symbol}" not found`);
      }

      if (!isTradable) {
        const openOrders = await orderRepository.listOpenOrdersBySymbol(symbol);
        if (openOrders.length > 0) {
          await verifyAdminStepUp({ actorId, password, reauthToken });
        }
      }

      const now = new Date(nowFn());
      let cancelledOrders = [];
      const result = await runInTransaction(async (session) => {
        cancelledOrders = [];
        const updated = await stockRepository.updateStock(
          symbol,
          { isTradable, updatedBy: actorId },
          session,
        );

        let cancelledOrdersCount = 0;
        if (!isTradable) {
          const openOrders = await orderRepository.listOpenOrdersBySymbolInTx(symbol, session);
          for (const order of openOrders) {
            const released = await tradingService.releaseReservationInTx(
              order,
              ORDER_STATUSES.CANCELLED,
              { cancelledAt: now, rejectReason: ERROR_CODES.SYMBOL_NOT_TRADABLE },
              session,
            );
            if (released) {
              cancelledOrdersCount += 1;
              cancelledOrders.push(released);
            }
          }
        }

        await auditService.record({
          ...auditContext(actorId, actorRole, context),
          action: AUDIT_ACTIONS.STOCK_UPDATED,
          targetType: 'Stock',
          targetId: symbol,
          metadata: {
            previousIsTradable: existing.isTradable,
            isTradable,
            reason,
            cancelledOrdersCount,
          },
          session,
        });

        return { stock: updated.toJSON(), cancelledOrdersCount };
      });

      notifyTradingToggle(symbol, isTradable, reason, cancelledOrders);
      return result;
    },

    async listOrders(query) {
      const { page, limit, skip } = parsePagination(query);
      const { items, total } = await orderRepository.listAdmin({
        userId: query.userId,
        status: query.status,
        symbol: query.symbol,
        side: query.side,
        from: query.from,
        to: query.to,
        skip,
        limit,
      });
      return { orders: items, meta: buildPaginationMeta({ page, limit, total }) };
    },

    async listAuditLogs(query) {
      const { page, limit, skip } = parsePagination(query);
      const { items, total } = await auditLogRepository.listAdmin({
        actorId: query.actorId,
        action: query.action,
        targetType: query.targetType,
        targetId: query.targetId,
        from: query.from,
        to: query.to,
        skip,
        limit,
      });
      return { auditLogs: items, meta: buildPaginationMeta({ page, limit, total }) };
    },

    async getSuspiciousActivity(actorId, actorRole, context) {
      const nowMs = nowFn();
      const settings = await loadMergedSettings();
      const threshold = formatCash(String(settings.suspiciousNotionalThreshold));

      const [rateFlags, rejectFlags, notionalFlags, churnFlags, recentAuditFlags] =
        await Promise.all([
          detectHighOrderRate(new Date(nowMs - 60_000)),
          detectHighRejectRate(new Date(nowMs - 10 * 60_000)),
          detectLargeNotionalOrders(new Date(nowMs - 24 * 60 * 60 * 1000), threshold),
          detectRapidChurn(new Date(nowMs - 60 * 60_000)),
          AuditLog.find({ action: AUDIT_ACTIONS.SUSPICIOUS_ACTIVITY })
            .sort({ createdAt: -1 })
            .limit(50),
        ]);

      const activeFlags = [...rateFlags, ...rejectFlags, ...notionalFlags, ...churnFlags];
      if (activeFlags.length > 0) {
        await auditService.record({
          ...auditContext(actorId, actorRole, context),
          action: AUDIT_ACTIONS.SUSPICIOUS_ACTIVITY,
          targetType: 'System',
          targetId: 'suspicious-scan',
          metadata: {
            flagsCount: activeFlags.length,
            sampleRules: [...new Set(activeFlags.map((f) => f.rule))],
          },
        });
      }

      return {
        flags: activeFlags,
        auditEntries: recentAuditFlags.map((d) => d.toJSON()),
      };
    },

    async getSettings() {
      return loadMergedSettings();
    },

    async updateSettings(actorId, actorRole, input, reauthToken, context) {
      await verifyAdminStepUp({ actorId, password: input.password, reauthToken });

      const current = await loadMergedSettings();
      const changes = [];
      for (const key of SETTING_KEYS) {
        if (input[key] !== undefined && input[key] !== current[key]) {
          await Setting.findOneAndUpdate(
            { key },
            { $set: { key, value: input[key], updatedBy: actorId } },
            { upsert: true, new: true },
          );
          changes.push({ key, oldValue: current[key], newValue: input[key] });
        }
      }

      await auditService.record({
        ...auditContext(actorId, actorRole, context),
        action: AUDIT_ACTIONS.SETTINGS_CHANGED,
        targetType: 'Setting',
        targetId: 'platform-settings',
        metadata: { changes },
      });

      await notifyMarketHoursChange(changes);
      return loadMergedSettings();
    },
  };
}

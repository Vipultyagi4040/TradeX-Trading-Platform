import { describe, expect, test } from '@jest/globals';
import mongoose from 'mongoose';
import { runInTransaction } from '../../src/config/db.js';
import {
  AUDIT_ACTIONS,
  ORDER_SIDES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PRICE_SOURCES,
} from '../../src/constants/orderStatus.js';
import { ROLES, USER_STATUSES } from '../../src/constants/roles.js';
import {
  AuditLog,
  EmailVerification,
  Order,
  PasswordReset,
  RefreshToken,
  Stock,
  Trade,
  User,
} from '../../src/models/index.js';
import { auditLogRepository } from '../../src/repositories/auditLog.repository.js';
import { orderRepository } from '../../src/repositories/order.repository.js';
import { refreshTokenRepository } from '../../src/repositories/refreshToken.repository.js';
import { stockRepository } from '../../src/repositories/stock.repository.js';
import { tokenRepository } from '../../src/repositories/token.repository.js';
import { tradeRepository } from '../../src/repositories/trade.repository.js';
import { userRepository } from '../../src/repositories/user.repository.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';

describe('Repository Layer Comprehensive Branch & Data Access Unit Tests', () => {
  beforeAll(async () => {
    await startTestDb('tradex_repositories_unit_test');
  });

  afterAll(async () => {
    await stopTestDb();
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  describe('auditLogRepository', () => {
    test('creates audit logs with and without transaction session', async () => {
      const actorId = new mongoose.Types.ObjectId().toString();

      // Without session
      const doc1 = await auditLogRepository.create({
        actorId,
        actorRole: ROLES.USER,
        action: AUDIT_ACTIONS.ORDER_CANCELLED,
        targetType: 'Order',
        targetId: 'ord-123',
      });
      expect(doc1._id).toBeDefined();

      // Inside transaction session
      await runInTransaction(async (session) => {
        const doc2 = await auditLogRepository.create(
          {
            actorId,
            actorRole: ROLES.USER,
            action: AUDIT_ACTIONS.ORDER_CANCELLED,
            targetType: 'Order',
            targetId: 'ord-456',
          },
          session,
        );
        expect(doc2._id).toBeDefined();
      });
    });

    test('listAdmin exercises all filtering branches (actorId, action, targetType, targetId, date ranges)', async () => {
      const actorA = new mongoose.Types.ObjectId().toString();
      const actorB = new mongoose.Types.ObjectId().toString();

      await auditLogRepository.create({
        actorId: actorA,
        actorRole: ROLES.USER,
        action: AUDIT_ACTIONS.ORDER_CANCELLED,
        targetType: 'Order',
        targetId: 'target-1',
      });
      await auditLogRepository.create({
        actorId: actorB,
        actorRole: ROLES.ADMIN,
        action: AUDIT_ACTIONS.SETTINGS_CHANGED,
        targetType: 'Setting',
        targetId: 'commission',
      });

      // Filter by actorId & action
      const resActor = await auditLogRepository.listAdmin({
        actorId: actorA,
        action: AUDIT_ACTIONS.ORDER_CANCELLED,
      });
      expect(resActor.total).toBe(1);
      expect(resActor.items[0].targetId).toBe('target-1');

      // Filter by targetType & targetId
      const resTarget = await auditLogRepository.listAdmin({
        targetType: 'Setting',
        targetId: 'commission',
      });
      expect(resTarget.total).toBe(1);
      expect(resTarget.items[0].actorRole).toBe(ROLES.ADMIN);

      // Filter by date ranges: from only, to only, both
      const past = new Date(Date.now() - 100_000).toISOString();
      const future = new Date(Date.now() + 100_000).toISOString();

      const resFrom = await auditLogRepository.listAdmin({ from: past });
      expect(resFrom.total).toBe(2);

      const resTo = await auditLogRepository.listAdmin({ to: future });
      expect(resTo.total).toBe(2);

      const resBoth = await auditLogRepository.listAdmin({
        from: past,
        to: future,
        skip: 0,
        limit: 1,
      });
      expect(resBoth.items.length).toBe(1);
      expect(resBoth.total).toBe(2);
    });
  });

  describe('tokenRepository', () => {
    test('handles password reset lifecycle (create, invalidate, consume, expiry)', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const tokenHash = 'hash-reset-123';

      // Create password reset
      const resetDoc = await tokenRepository.createPasswordReset({
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      expect(resetDoc.userId.toString()).toBe(userId);

      // Consume password reset
      const consumed = await tokenRepository.consumePasswordReset(tokenHash);
      expect(consumed).not.toBeNull();
      expect(consumed.usedAt).toBeDefined();

      // Consuming already used token returns null
      const secondConsume = await tokenRepository.consumePasswordReset(tokenHash);
      expect(secondConsume).toBeNull();

      // Create and invalidate pending resets
      await tokenRepository.createPasswordReset({
        userId,
        tokenHash: 'hash-reset-pending',
        expiresAt: new Date(Date.now() + 3600_000),
      });
      await tokenRepository.invalidatePendingPasswordResets(userId);
      const invalidConsumed = await tokenRepository.consumePasswordReset('hash-reset-pending');
      expect(invalidConsumed).toBeNull();
    });

    test('handles email verification lifecycle (create, invalidate, consume, expiry)', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const tokenHash = 'hash-email-123';

      // Create email verification
      const verifyDoc = await tokenRepository.createEmailVerification({
        userId,
        email: 'user@example.com',
        tokenHash,
        expiresAt: new Date(Date.now() + 86400_000),
      });
      expect(verifyDoc.userId.toString()).toBe(userId);

      // Consume email verification
      const consumed = await tokenRepository.consumeEmailVerification(tokenHash);
      expect(consumed).not.toBeNull();
      expect(consumed.usedAt).toBeDefined();

      // Second consume returns null
      const secondConsume = await tokenRepository.consumeEmailVerification(tokenHash);
      expect(secondConsume).toBeNull();

      // Invalidate pending email verifications
      await tokenRepository.createEmailVerification({
        userId,
        email: 'user@example.com',
        tokenHash: 'hash-email-pending',
        expiresAt: new Date(Date.now() + 86400_000),
      });
      await tokenRepository.invalidatePendingEmailVerifications(userId);
      const invalidConsumed = await tokenRepository.consumeEmailVerification('hash-email-pending');
      expect(invalidConsumed).toBeNull();
    });
  });

  describe('tradeRepository', () => {
    test('lists trades by user with symbol, side, date range, and pagination filters', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const orderId = new mongoose.Types.ObjectId().toString();

      await tradeRepository.create({
        orderId,
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        quantity: 10,
        price: '150.0000',
        notional: '1500.00',
        commission: '0.00',
        executionId: 'exec-1',
        priceSource: PRICE_SOURCES.SIMULATED,
        executedAt: new Date(),
      });

      await tradeRepository.create({
        orderId,
        userId,
        symbol: 'MSFT',
        side: ORDER_SIDES.SELL,
        quantity: 5,
        price: '300.0000',
        notional: '1500.00',
        commission: '0.00',
        executionId: 'exec-2',
        priceSource: PRICE_SOURCES.SIMULATED,
        executedAt: new Date(),
      });

      // Filter by symbol
      const resSymbol = await tradeRepository.listByUser(userId, { symbol: 'aapl' });
      expect(resSymbol.total).toBe(1);
      expect(resSymbol.items[0].symbol).toBe('AAPL');

      // Filter by side
      const resSide = await tradeRepository.listByUser(userId, { side: ORDER_SIDES.SELL });
      expect(resSide.total).toBe(1);
      expect(resSide.items[0].symbol).toBe('MSFT');

      // Filter by date range
      const past = new Date(Date.now() - 50_000).toISOString();
      const future = new Date(Date.now() + 50_000).toISOString();
      const resDates = await tradeRepository.listByUser(userId, { from: past, to: future });
      expect(resDates.total).toBe(2);

      // listExecutedBetween
      const executedBetween = await tradeRepository.listExecutedBetween(userId, {
        from: past,
        to: future,
      });
      expect(executedBetween.length).toBe(2);

      const executedAll = await tradeRepository.listExecutedBetween(userId);
      expect(executedAll.length).toBe(2);
    });
  });

  describe('orderRepository', () => {
    test('claims, releases, and re-claims orders with stale execution lock', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const order = await Order.create({
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.LIMIT,
        quantity: 10,
        limitPrice: '150.0000',
        status: ORDER_STATUSES.OPEN,
        reservedAmount: '1500.00',
      });

      const now = new Date();
      const staleCutoff = new Date(now.getTime() - 60_000);

      // Fresh claim succeeds
      const claimed1 = await orderRepository.claimForExecution(
        order._id,
        'worker-1',
        now,
        staleCutoff,
      );
      expect(claimed1).not.toBeNull();
      expect(claimed1.executionLock.by).toBe('worker-1');

      // Concurrent claim with active non-stale lock returns null
      const claimed2 = await orderRepository.claimForExecution(
        order._id,
        'worker-2',
        now,
        staleCutoff,
      );
      expect(claimed2).toBeNull();

      // Release lock
      await orderRepository.releaseExecutionLock(order._id);
      const afterRelease = await Order.findById(order._id);
      expect(afterRelease.executionLock).toBeNull();

      // Set stale lock and verify stale reclaim succeeds
      const staleTime = new Date(now.getTime() - 120_000);
      await Order.updateOne(
        { _id: order._id },
        { $set: { executionLock: { by: 'dead-worker', at: staleTime } } },
      );

      const reclaimed = await orderRepository.claimForExecution(
        order._id,
        'worker-3',
        now,
        staleCutoff,
      );
      expect(reclaimed).not.toBeNull();
      expect(reclaimed.executionLock.by).toBe('worker-3');
    });

    test('listOpenOrders, expired orders, and listAdmin queries', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const now = new Date();

      await Order.create({
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.LIMIT,
        quantity: 10,
        limitPrice: '150.0000',
        status: ORDER_STATUSES.OPEN,
        expiresAt: new Date(now.getTime() - 10_000), // expired
      });

      await Order.create({
        userId,
        symbol: 'MSFT',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.MARKET,
        quantity: 5,
        status: ORDER_STATUSES.PENDING,
      });

      const openByUser = await orderRepository.listOpenOrdersByUser(userId);
      expect(openByUser.length).toBe(2);

      const openBySymbol = await orderRepository.listOpenOrdersBySymbol('AAPL');
      expect(openBySymbol.length).toBe(1);

      const expiredList = await orderRepository.listExpiredOpenOrders(now);
      expect(expiredList.length).toBe(1);

      // In-transaction lists
      await runInTransaction(async (session) => {
        const inTxUser = await orderRepository.listOpenOrdersByUserInTx(userId, session);
        expect(inTxUser.length).toBe(2);

        const inTxSym = await orderRepository.listOpenOrdersBySymbolInTx('AAPL', session);
        expect(inTxSym.length).toBe(1);
      });

      // listAdmin with filters
      const adminList = await orderRepository.listAdmin({
        userId,
        status: ORDER_STATUSES.OPEN,
        symbol: 'aapl',
        side: ORDER_SIDES.BUY,
        from: new Date(now.getTime() - 60_000).toISOString(),
        to: new Date(now.getTime() + 60_000).toISOString(),
      });
      expect(adminList.total).toBe(1);

      // getStatsSummary
      const stats = await orderRepository.getStatsSummary(new Date(now.getTime() - 86400_000));
      expect(stats.total).toBe(2);
      expect(stats.open).toBe(1);
      expect(stats.pending).toBe(1);
    });
  });

  describe('stockRepository', () => {
    test('searches active stocks and supports sector and sort filters', async () => {
      await Stock.create({
        symbol: 'AAPL',
        name: 'Apple Inc.',
        currency: 'USD',
        sector: 'Technology',
        isActive: true,
        isTradable: true,
      });
      await Stock.create({
        symbol: 'MSFT',
        name: 'Microsoft Corporation',
        currency: 'USD',
        sector: 'Technology',
        isActive: true,
        isTradable: true,
      });

      // Search by symbol
      const resSym = await stockRepository.list({ q: 'aap' });
      expect(resSym.total).toBe(1);
      expect(resSym.items[0].symbol).toBe('AAPL');

      // Search by name and sector
      const resName = await stockRepository.list({ q: 'microsoft', sector: 'Technology' });
      expect(resName.total).toBe(1);
      expect(resName.items[0].symbol).toBe('MSFT');

      // findBySymbols
      const foundList = await stockRepository.findBySymbols(['aapl', 'msft']);
      expect(foundList.length).toBe(2);

      // listAllActiveTradable
      const tradable = await stockRepository.listAllActiveTradable();
      expect(tradable.length).toBe(2);

      // updateLastQuote
      await stockRepository.updateLastQuote('AAPL', {
        price: '180.00',
        change: '2.50',
        changePercent: '1.40',
        previousClose: '177.50',
        asOf: new Date().toISOString(),
        source: PRICE_SOURCES.SIMULATED,
      });
      const updated = await stockRepository.findBySymbol('AAPL');
      expect(updated.lastQuote.price.toString()).toBe('180.0000');
    });
  });

  describe('refreshTokenRepository', () => {
    test('handles token family rotation, revoking other families, and active sessions', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const family1 = 'fam-1';
      const family2 = 'fam-2';

      const t1 = await refreshTokenRepository.create({
        userId,
        tokenHash: 'hash-t1',
        familyId: family1,
        userAgent: 'JestTestRunner',
        expiresAt: new Date(Date.now() + 604800_000),
        absoluteExpiresAt: new Date(Date.now() + 2592000_000),
      });

      await refreshTokenRepository.create({
        userId,
        tokenHash: 'hash-t2',
        familyId: family2,
        userAgent: 'JestTestRunner2',
        expiresAt: new Date(Date.now() + 604800_000),
        absoluteExpiresAt: new Date(Date.now() + 2592000_000),
      });

      // findByTokenHash
      const found = await refreshTokenRepository.findByTokenHash('hash-t1');
      expect(found).not.toBeNull();

      // markRotatedAtomically
      const rotated = await refreshTokenRepository.markRotatedAtomically(t1._id, 'hash-t1-next');
      expect(rotated.rotatedAt).toBeDefined();
      expect(rotated.replacedByHash).toBe('hash-t1-next');

      // listActiveSessionsForUser
      const activeSessions = await refreshTokenRepository.listActiveSessionsForUser(userId);
      expect(activeSessions.length).toBe(1);
      expect(activeSessions[0].familyId).toBe(family2);

      // revokeOtherFamiliesForUser
      await refreshTokenRepository.revokeOtherFamiliesForUser(userId, family2);
      const afterRevokeOther = await RefreshToken.find({ familyId: family1 });
      expect(afterRevokeOther.every((t) => t.revokedAt !== null)).toBe(true);

      // revokeOwnedFamily
      await refreshTokenRepository.revokeOwnedFamily(userId, family2);
      const afterRevokeFamily2 = await RefreshToken.findOne({ familyId: family2 });
      expect(afterRevokeFamily2.revokedAt).not.toBeNull();
    });
  });

  describe('userRepository', () => {
    test('manages user auth queries, failed login tracking, token versions, and admin listing', async () => {
      const user = await userRepository.createUser({
        email: 'testuser@example.com',
        username: 'TestUser',
        displayName: 'Test User',
        passwordHash: 'argon2id$mockhash',
        role: ROLES.USER,
        status: USER_STATUSES.ACTIVE,
      });

      // existsByEmailOrUsername
      const exists = await userRepository.existsByEmailOrUsername(
        'testuser@example.com',
        'different',
      );
      expect(exists).not.toBeNull();

      // findByIdForAuth
      const authUser = await userRepository.findByIdForAuth(user._id);
      expect(authUser.passwordHash).toBe('argon2id$mockhash');

      // recordFailedLogin & resetLoginFailures
      await userRepository.recordFailedLogin(user._id, {
        failedLoginCount: 1,
        lastFailedLoginAt: new Date(),
      });
      const failed = await userRepository.findByEmailForAuth('testuser@example.com');
      expect(failed.failedLoginCount).toBe(1);

      await userRepository.resetLoginFailures(user._id, new Date());
      const reset = await userRepository.findByEmailForAuth('testuser@example.com');
      expect(reset.failedLoginCount).toBe(0);

      // updatePasswordHash & bumpTokenVersion
      await userRepository.updatePasswordHash(user._id, 'argon2id$newhash');
      const updated = await userRepository.findByIdForAuth(user._id);
      expect(updated.passwordHash).toBe('argon2id$newhash');
      expect(updated.tokenVersion).toBe(1);

      await userRepository.bumpTokenVersion(user._id);
      const afterInc = await userRepository.findByIdForAuth(user._id);
      expect(afterInc.tokenVersion).toBe(2);

      // markEmailVerified & deactivateUser
      await userRepository.markEmailVerified(user._id);
      const verified = await userRepository.findSafeById(user._id);
      expect(verified.emailVerifiedAt).toBeDefined();

      // In-transaction status and role updates, and countActiveAdmins
      await runInTransaction(async (session) => {
        await userRepository.updateStatusInTx(
          user._id,
          {
            status: USER_STATUSES.SUSPENDED,
            reason: 'Suspended for test',
            actorId: user._id,
            now: new Date(),
          },
          session,
        );
        await userRepository.updateRoleInTx(user._id, ROLES.ADMIN, session);
        await userRepository.updateStatusInTx(
          user._id,
          { status: USER_STATUSES.ACTIVE, actorId: user._id, now: new Date() },
          session,
        );
        const adminCount = await userRepository.countActiveAdmins(session);
        expect(adminCount).toBe(1);
      });

      // deactivateUser sets status to DEACTIVATED
      await userRepository.deactivateUser(user._id);
      const deactivated = await userRepository.findSafeById(user._id);
      expect(deactivated.status).toBe(USER_STATUSES.DEACTIVATED);

      // listAdmin with search and filters
      const adminList = await userRepository.listAdmin({
        q: 'testuser',
        status: USER_STATUSES.DEACTIVATED,
      });
      expect(adminList.total).toBe(1);
    });
  });
});

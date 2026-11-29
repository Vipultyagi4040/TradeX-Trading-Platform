import { describe, expect, jest, test } from '@jest/globals';
import mongoose from 'mongoose';
import {
  ORDER_SIDES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PRICE_SOURCES,
} from '../../src/constants/orderStatus.js';
import { runLimitMatcherCycle } from '../../src/jobs/limitOrderMatcher.job.js';
import { runOrderExpirerCycle } from '../../src/jobs/orderExpirer.job.js';
import { startBackgroundScheduler } from '../../src/jobs/scheduler.js';
import {
  Holding,
  Order,
  Portfolio,
  Setting,
  Stock,
  Trade,
  Transaction,
  User,
} from '../../src/models/index.js';
import { createRealtimeBus } from '../../src/realtime/realtimeBus.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';

describe('Realtime Bus & Background Jobs (Matcher, Expirer, Scheduler) Unit Tests', () => {
  beforeAll(async () => {
    await startTestDb('tradex_realtime_jobs_test');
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

  describe('realtimeBus.js', () => {
    test('safely handles emits when gateway is detached (returns undefined)', () => {
      const bus = createRealtimeBus();
      expect(bus.emitQuoteUpdate('AAPL', { price: '150.00' })).toBeUndefined();
      expect(bus.emitOrderUpdate('u1', {})).toBeUndefined();
      expect(bus.emitPortfolioUpdate('u1', {})).toBeUndefined();
      expect(bus.emitMarketStatus({ isOpen: true })).toBeUndefined();
      expect(bus.emitSystemNotice('u1', { code: 'NOTICE' })).toBeUndefined();
      expect(bus.disconnectUser('u1', 'reason')).toBeUndefined();
    });

    test('delegates all events to attached gateway', () => {
      const bus = createRealtimeBus();
      const mockGateway = {
        emitQuoteUpdate: jest.fn(() => true),
        emitOrderUpdate: jest.fn(),
        emitPortfolioUpdate: jest.fn(),
        emitMarketStatus: jest.fn(),
        emitSystemNotice: jest.fn(),
        disconnectUser: jest.fn(),
      };

      bus.attachGateway(mockGateway);
      expect(bus.emitQuoteUpdate('AAPL', { price: '150.00' })).toBe(true);
      expect(mockGateway.emitQuoteUpdate).toHaveBeenCalledWith('AAPL', { price: '150.00' });

      bus.emitOrderUpdate('u1', { orderId: 'ord-1' });
      expect(mockGateway.emitOrderUpdate).toHaveBeenCalledWith('u1', { orderId: 'ord-1' });

      bus.emitPortfolioUpdate('u1', { cash: '1000.00' });
      expect(mockGateway.emitPortfolioUpdate).toHaveBeenCalledWith('u1', { cash: '1000.00' });

      bus.emitMarketStatus({ isOpen: true });
      expect(mockGateway.emitMarketStatus).toHaveBeenCalledWith({ isOpen: true });

      bus.emitSystemNotice('u1', { message: 'hello' });
      expect(mockGateway.emitSystemNotice).toHaveBeenCalledWith('u1', { message: 'hello' });

      bus.disconnectUser('u1', 'Session expired');
      expect(mockGateway.disconnectUser).toHaveBeenCalledWith('u1', 'Session expired');

      bus.detachGateway();
      expect(bus.emitQuoteUpdate('AAPL', { price: '150.00' })).toBeUndefined();
    });
  });

  describe('limitOrderMatcher.job.js', () => {
    test('returns immediately when there are no open limit symbols', async () => {
      const result = await runLimitMatcherCycle({
        marketDataService: {},
      });
      expect(result).toEqual({ evaluated: 0, executed: 0 });
    });

    test('skips execution and returns skippedReason when market is closed', async () => {
      const userId = new mongoose.Types.ObjectId();
      await Order.create({
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.LIMIT,
        quantity: 10,
        limitPrice: '150.0000',
        status: ORDER_STATUSES.OPEN,
      });

      const mockMarketDataService = {
        getMarketStatus: async () => ({ isOpen: false }),
      };

      const result = await runLimitMatcherCycle({
        marketDataService: mockMarketDataService,
      });
      expect(result).toEqual({ evaluated: 0, executed: 0, skippedReason: 'MARKET_CLOSED' });
    });

    test('executes limit order as SIMULATED_AFTER_HOURS when market is closed with simulationMode enabled', async () => {
      const userId = new mongoose.Types.ObjectId();
      await User.create({
        _id: userId,
        email: 'limsim@example.com',
        username: 'lim_sim',
        displayName: 'Limit Sim',
        passwordHash: 'hash_placeholder_value_123456',
        preferences: { afterHoursSimulation: true },
      });
      await Portfolio.create({
        userId,
        cash: '5000.00',
        reservedCash: '1500.00',
        startingCash: '5000.00',
      });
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

      const mockMarketDataService = {
        getMarketStatus: async () => ({ isOpen: false, simulationMode: true }),
        getSimulatedQuote: async () => ({
          price: '145.0000',
          asOf: new Date().toISOString(),
          source: PRICE_SOURCES.SIMULATED,
          isStale: false,
        }),
      };

      const result = await runLimitMatcherCycle({
        marketDataService: mockMarketDataService,
      });
      expect(result).toEqual({ evaluated: 1, executed: 1 });

      const updatedOrder = await Order.findById(order._id);
      expect(updatedOrder.status).toBe(ORDER_STATUSES.EXECUTED);
      expect(updatedOrder.executionSession).toBe('SIMULATED_AFTER_HOURS');
      expect(updatedOrder.priceSnapshot.source).toBe(PRICE_SOURCES.SIMULATED);
    });

    test('skips matching when quote provider throws or returns stale quote', async () => {
      const userId = new mongoose.Types.ObjectId();
      await Order.create({
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.LIMIT,
        quantity: 10,
        limitPrice: '150.0000',
        status: ORDER_STATUSES.OPEN,
      });

      const mockMarketDataService = {
        getMarketStatus: async () => ({ isOpen: true }),
        getQuote: async () => {
          throw new Error('Provider down');
        },
      };

      const result = await runLimitMatcherCycle({
        marketDataService: mockMarketDataService,
      });
      expect(result).toEqual({ evaluated: 0, executed: 0 });
    });

    test('handles execution exception by logging and releasing execution lock', async () => {
      const userId = new mongoose.Types.ObjectId();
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

      // No portfolio exists for user, so settlement will fail and trigger error branch
      const mockMarketDataService = {
        getMarketStatus: async () => ({ isOpen: true }),
        getQuote: async () => ({
          price: '145.0000',
          asOf: new Date().toISOString(),
          source: PRICE_SOURCES.SIMULATED,
          isStale: false,
        }),
      };

      const result = await runLimitMatcherCycle({
        marketDataService: mockMarketDataService,
      });
      expect(result.evaluated).toBe(1);
      expect(result.executed).toBe(0);

      // Lock must be cleanly released
      const checkOrder = await Order.findById(order._id);
      expect(checkOrder.executionLock).toBeNull();
      expect(checkOrder.status).toBe(ORDER_STATUSES.OPEN);
    });
  });

  describe('orderExpirer.job.js', () => {
    test('handles 0 expired orders cleanly', async () => {
      const result = await runOrderExpirerCycle({
        tradingService: {},
      });
      expect(result).toEqual({ expiredCount: 0 });
    });

    test('expires past-due open orders and calls onOrderExpired callback', async () => {
      const userId = new mongoose.Types.ObjectId();
      const now = new Date();

      const expiredOrder = await Order.create({
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.LIMIT,
        quantity: 5,
        limitPrice: '150.0000',
        status: ORDER_STATUSES.OPEN,
        reservedAmount: '750.00',
        expiresAt: new Date(now.getTime() - 10_000),
      });

      const mockTradingService = {
        releaseReservationInTx: jest.fn(async (orderDoc, targetStatus) => {
          orderDoc.status = targetStatus;
          await orderDoc.save();
          return orderDoc;
        }),
      };

      const onExpiredSpy = jest.fn();

      const result = await runOrderExpirerCycle({
        tradingService: mockTradingService,
        nowFn: () => now.getTime(),
        onOrderExpired: onExpiredSpy,
      });

      expect(result.expiredCount).toBe(1);
      expect(mockTradingService.releaseReservationInTx).toHaveBeenCalled();
      expect(onExpiredSpy).toHaveBeenCalledWith(expect.objectContaining({ _id: expiredOrder._id }));
    });
  });

  describe('scheduler.js', () => {
    test('starts background scheduler intervals and stops cleanly', () => {
      const mockRealtime = {
        emitOrderUpdate: jest.fn(),
        emitPortfolioUpdate: jest.fn(),
        emitQuoteUpdate: jest.fn(),
      };
      const scheduler = startBackgroundScheduler({
        marketDataService: {
          getMarketStatus: async () => ({ isOpen: true }),
          getQuotes: async () => [],
        },
        tradingService: {},
        portfolioService: { getSummary: async () => ({}) },
        auditService: {},
        socketGateway: { getActiveSubscribedSymbols: () => [] },
        realtime: mockRealtime,
      });

      expect(typeof scheduler.stop).toBe('function');
      scheduler.stop();
    });
  });
});

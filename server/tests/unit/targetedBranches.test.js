import { jest } from '@jest/globals';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import {
  connectDb,
  disconnectDb,
  getMongoTopologyType,
  runInTransaction,
} from '../../src/config/db.js';
import { createLogger } from '../../src/config/logger.js';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import {
  ORDER_SIDES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PRICE_SOURCES,
} from '../../src/constants/orderStatus.js';
import { ROLES, USER_STATUSES } from '../../src/constants/roles.js';
import { runLimitMatcherCycle } from '../../src/jobs/limitOrderMatcher.job.js';
import { runOrderExpirerCycle } from '../../src/jobs/orderExpirer.job.js';
import { Holding, Order, Stock, User } from '../../src/models/index.js';
import { holdingRepository } from '../../src/repositories/holding.repository.js';
import { orderRepository } from '../../src/repositories/order.repository.js';
import { stockRepository } from '../../src/repositories/stock.repository.js';
import { watchlistRepository } from '../../src/repositories/watchlist.repository.js';
import { createEmailService } from '../../src/services/email.service.js';
import { createMarketDataService } from '../../src/services/marketData.service.js';
import { createWatchlistService } from '../../src/services/watchlist.service.js';
import {
  checkPasswordStrength,
  signAccessToken,
  verifyAccessToken,
  verifyAdminReauthToken,
} from '../../src/utils/crypto.js';
import {
  adminCreateStockSchema,
  adminUpdateSettingsSchema,
  adminUpdateStockSchema,
} from '../../src/validators/admin.validator.js';
import { createSocketServer } from '../../src/realtime/socketServer.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';

describe('Targeted Branch Coverage Suite', () => {
  let env;

  beforeAll(async () => {
    const testDb = await startTestDb();
    env = {
      NODE_ENV: 'test',
      PORT: '5000',
      MONGODB_URI: testDb.uri,
      JWT_ACCESS_SECRET: 'test_jwt_access_secret_at_least_32_characters_long_1234',
      JWT_ISSUER: 'tradex-api',
      JWT_AUDIENCE: 'tradex-client',
      CSRF_SECRET: 'test_csrf_secret_at_least_32_characters_long_5678', // gitleaks:allow
      HMAC_IP_SECRET: 'test_hmac_ip_secret_at_least_32_characters_long_9012',
      CORS_ORIGINS: 'http://localhost:5173',
      CORS_ORIGINS_LIST: ['http://localhost:5173'],
      MARKET_PROVIDER: 'mock',
      APP_BASE_URL: 'http://localhost:5173',
      ACCESS_TOKEN_TTL: '15m',
      STALE_QUOTE_SECONDS: 10,
    };
  });

  afterAll(async () => {
    await stopTestDb();
  });

  describe('db.js & logger.js branches', () => {
    test('runInTransaction retries on TransientTransactionError and succeeds', async () => {
      let attempts = 0;
      const result = await runInTransaction(async () => {
        attempts += 1;
        if (attempts === 1) {
          const transientErr = new Error('Transient network glitch');
          transientErr.hasErrorLabel = (label) => label === 'TransientTransactionError';
          throw transientErr;
        }
        return 'success_on_retry';
      });

      expect(attempts).toBe(2);
      expect(result).toBe('success_on_retry');
    });

    test('runInTransaction throws after exhausting MAX_TX_RETRIES for transient errors', async () => {
      let attempts = 0;
      await expect(
        runInTransaction(async () => {
          attempts += 1;
          const transientErr = new Error('Persistent transient error');
          transientErr.hasErrorLabel = (label) => label === 'TransientTransactionError';
          throw transientErr;
        }),
      ).rejects.toThrow('Persistent transient error');
      expect(attempts).toBe(3);
    });

    test('getMongoTopologyType and runInTransaction handle Single standalone topology without session', async () => {
      expect(getMongoTopologyType()).toBe('ReplicaSetWithPrimary');

      const desc = mongoose.connection.client.topology.description;
      const originalType = desc.type;
      const startSessionSpy = jest.spyOn(mongoose, 'startSession');

      desc.type = 'Single';
      try {
        const seenSession = await runInTransaction(async (session) => session);
        expect(seenSession).toBeUndefined();
        expect(startSessionSpy).not.toHaveBeenCalled();
      } finally {
        desc.type = originalType;
        startSessionSpy.mockRestore();
      }
    });

    test('connectDb logs and rethrows connection failures and handles connection lifecycle events', async () => {
      const connectSpy = jest
        .spyOn(mongoose, 'connect')
        .mockRejectedValueOnce(new Error('connect ECONNREFUSED 127.0.0.1:27017'));

      await expect(
        connectDb('mongodb://127.0.0.1:27017/sample_test', { nodeEnv: 'test' }),
      ).rejects.toThrow('ECONNREFUSED');

      connectSpy.mockRestore();

      expect(() => {
        mongoose.connection.emit('error', new Error('simulated connection error'));
        mongoose.connection.emit('disconnected');
        mongoose.connection.emit('reconnected');
      }).not.toThrow();
    });

    test('createLogger defaults to info level when level is omitted', () => {
      const logger = createLogger({ enabled: true });
      expect(logger.level).toBe('info');
    });
  });

  describe('email.service.js production SMTP branch', () => {
    test('dispatches via nodemailer transporter when SMTP_HOST is configured', async () => {
      const mockSendMail = jest.fn().mockResolvedValue({ messageId: 'msg-123' });
      jest.spyOn(nodemailer, 'createTransport').mockReturnValue({
        sendMail: mockSendMail,
      });

      const prodEmailService = createEmailService({
        NODE_ENV: 'production',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: 465,
        SMTP_USER: 'smtp_user',
        SMTP_PASS: 'smtp_pass',
        EMAIL_FROM: 'noreply@tradex.com',
        APP_BASE_URL: 'https://tradex.example.com',
      });

      await prodEmailService.sendEmailVerification({
        to: 'user@example.com',
        token: 'verify-token-123',
      });

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'noreply@tradex.com',
          to: 'user@example.com',
          subject: expect.stringContaining('Verify your email'),
        }),
      );

      nodemailer.createTransport.mockRestore();
    });
  });

  describe('admin.validator.js refinements', () => {
    test('adminCreateStockSchema rejects non-https logoUrl', () => {
      const res = adminCreateStockSchema.safeParse({
        symbol: 'TEST',
        name: 'Test Inc',
        logoUrl: 'http://insecure.example.com/logo.png',
      });
      expect(res.success).toBe(false);
      expect(res.error.issues[0].message).toMatch(/logoUrl must use https/);
    });

    test('adminUpdateStockSchema rejects empty update payload', () => {
      const res = adminUpdateStockSchema.safeParse({});
      expect(res.success).toBe(false);
      expect(res.error.issues[0].message).toMatch(/At least one updatable stock field/);
    });

    test('adminUpdateSettingsSchema rejects non-positive startingCash', () => {
      const res = adminUpdateSettingsSchema.safeParse({
        startingCash: '0.00',
      });
      expect(res.success).toBe(false);
      expect(res.error.issues[0].message).toMatch(/startingCash must be positive/);
    });
  });

  describe('crypto.js edge cases and token claims', () => {
    test('verifyAccessToken rejects token missing sub or jti', () => {
      const tokenWithoutSub = jwt.sign(
        { role: 'user', tv: 1, jti: 'some-jti' },
        env.JWT_ACCESS_SECRET,
        { issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE },
      );
      expect(() => verifyAccessToken(tokenWithoutSub, env)).toThrow(/Malformed access token/);

      const tokenWithoutJti = jwt.sign({ role: 'user', tv: 1 }, env.JWT_ACCESS_SECRET, {
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
        subject: 'user-123',
      });
      expect(() => verifyAccessToken(tokenWithoutJti, env)).toThrow(/Malformed access token/);
    });

    test('verifyAdminReauthToken rejects invalid purpose or missing sub', () => {
      const tokenWithWrongPurpose = jwt.sign({ purpose: 'regular_login' }, env.JWT_ACCESS_SECRET, {
        issuer: env.JWT_ISSUER,
        audience: `${env.JWT_AUDIENCE}:admin-reauth`,
        subject: 'admin-123',
      });
      expect(() => verifyAdminReauthToken(tokenWithWrongPurpose, env)).toThrow(
        /Invalid admin re-authentication token/,
      );
    });

    test('checkPasswordStrength falls back to default phrase when no feedback warning/suggestions', () => {
      const result = checkPasswordStrength('123456789012');
      expect(result.ok).toBe(false);
      expect(typeof result.feedback).toBe('string');
      expect(result.feedback.length).toBeGreaterThan(0);
    });
  });

  describe('watchlist.service.js branches', () => {
    test('list sets quote to null when marketDataService.getQuote throws', async () => {
      const mockMarketData = {
        getQuote: jest.fn().mockRejectedValue(new Error('Quote fetch failed')),
      };
      const mockWatchlistRepo = {
        listByUser: jest.fn().mockResolvedValue([{ symbol: 'AAPL', addedAt: new Date() }]),
      };
      const service = createWatchlistService({
        marketDataService: mockMarketData,
        watchlistRepo: mockWatchlistRepo,
      });

      const list = await service.list('some_user_id');
      expect(list).toHaveLength(1);
      expect(list[0].quote).toBeNull();
    });

    test('add rethrows unexpected database errors on insert', async () => {
      const mockStockRepo = {
        findBySymbol: jest.fn().mockResolvedValue({ name: 'Apple Inc', isTradable: true }),
      };
      const mockWatchlistRepo = {
        findOneByUserAndSymbol: jest.fn().mockResolvedValue(null),
        countByUser: jest.fn().mockResolvedValue(5),
        createEntry: jest.fn().mockRejectedValue(new Error('Fatal connection drop')),
      };
      const service = createWatchlistService({
        marketDataService: {},
        watchlistRepo: mockWatchlistRepo,
        stockRepo: mockStockRepo,
      });

      await expect(service.add('user_1', 'AAPL')).rejects.toThrow('Fatal connection drop');
    });

    test('add handles concurrent duplicate insertion with 11000 duplicate key error', async () => {
      const mockStockRepo = {
        findBySymbol: jest
          .fn()
          .mockResolvedValue({ name: 'Apple Inc', isTradable: true, sector: 'Tech' }),
      };
      const raceErr = new Error('E11000 duplicate key');
      raceErr.code = 11000;
      const mockWatchlistRepo = {
        findOneByUserAndSymbol: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ symbol: 'AAPL', addedAt: new Date() }),
        countByUser: jest.fn().mockResolvedValue(1),
        createEntry: jest.fn().mockRejectedValue(raceErr),
      };
      const service = createWatchlistService({
        marketDataService: {},
        watchlistRepo: mockWatchlistRepo,
        stockRepo: mockStockRepo,
      });

      const res = await service.add('user_1', 'AAPL');
      expect(res.created).toBe(false);
      expect(res.item.symbol).toBe('AAPL');
    });
  });

  describe('orderExpirer.job.js & limitOrderMatcher.job.js branches', () => {
    test('runOrderExpirerCycle handles missing order in tx and invokes onOrderExpired callback', async () => {
      const expiredCandidate = { _id: 'fake_order_id', userId: 'fake_user_id' };
      jest
        .spyOn(orderRepository, 'listExpiredOpenOrders')
        .mockResolvedValueOnce([expiredCandidate]);
      jest.spyOn(orderRepository, 'findByIdAndUser').mockResolvedValueOnce(null);

      const resMissing = await runOrderExpirerCycle({
        tradingService: {},
      });
      expect(resMissing.expiredCount).toBe(0);

      const realOrder = { _id: 'order_123', userId: 'user_123' };
      jest
        .spyOn(orderRepository, 'listExpiredOpenOrders')
        .mockResolvedValueOnce([expiredCandidate]);
      jest.spyOn(orderRepository, 'findByIdAndUser').mockResolvedValueOnce(realOrder);
      const mockTradingService = {
        releaseReservationInTx: jest
          .fn()
          .mockResolvedValue({ _id: 'order_123', status: ORDER_STATUSES.EXPIRED }),
      };
      const onExpiredSpy = jest.fn();

      const resSuccess = await runOrderExpirerCycle({
        tradingService: mockTradingService,
        onOrderExpired: onExpiredSpy,
      });
      expect(resSuccess.expiredCount).toBe(1);
      expect(onExpiredSpy).toHaveBeenCalledWith(
        expect.objectContaining({ status: ORDER_STATUSES.EXPIRED }),
      );

      orderRepository.listExpiredOpenOrders.mockRestore();
      orderRepository.findByIdAndUser.mockRestore();
    });

    test('runLimitMatcherCycle releases lock when executeSellLimitInTx encounters holding failure', async () => {
      const mockOrder = {
        _id: 'order_sell_limit_1',
        userId: 'user_sell_limit_1',
        symbol: 'TSLA',
        side: ORDER_SIDES.SELL,
        type: ORDER_TYPES.LIMIT,
        quantity: 10,
        limitPrice: '200.0000',
        status: ORDER_STATUSES.OPEN,
      };

      jest.spyOn(orderRepository, 'listDistinctOpenLimitSymbols').mockResolvedValueOnce(['TSLA']);
      jest
        .spyOn(orderRepository, 'listOpenLimitBySymbolOrdered')
        .mockResolvedValueOnce([mockOrder]);
      jest.spyOn(orderRepository, 'claimForExecution').mockResolvedValueOnce(mockOrder);
      jest.spyOn(orderRepository, 'markLimitExecutedAtomically').mockResolvedValueOnce({
        ...mockOrder,
        toJSON: () => mockOrder,
      });
      jest.spyOn(holdingRepository, 'consumeLockedSharesAtomically').mockResolvedValueOnce(null);
      const releaseSpy = jest
        .spyOn(orderRepository, 'releaseExecutionLock')
        .mockResolvedValueOnce(true);

      const mockMarketData = {
        getMarketStatus: jest.fn().mockResolvedValue({ isOpen: true }),
        getQuote: jest.fn().mockResolvedValue({
          symbol: 'TSLA',
          price: '210.0000',
          asOf: new Date().toISOString(),
          source: PRICE_SOURCES.MOCK,
        }),
      };

      const result = await runLimitMatcherCycle({
        marketDataService: mockMarketData,
      });

      expect(result.evaluated).toBe(1);
      expect(result.executed).toBe(0);
      expect(releaseSpy).toHaveBeenCalledWith(mockOrder._id);

      orderRepository.listDistinctOpenLimitSymbols.mockRestore();
      orderRepository.listOpenLimitBySymbolOrdered.mockRestore();
      orderRepository.claimForExecution.mockRestore();
      orderRepository.markLimitExecutedAtomically.mockRestore();
      holdingRepository.consumeLockedSharesAtomically.mockRestore();
      releaseSpy.mockRestore();
    });
  });

  describe('marketData.service.js resilience & cache branches', () => {
    function buildMockProvider(overrides = {}) {
      const p = {
        name: 'mock',
        getQuote: jest.fn(),
        getQuotes: jest
          .fn()
          .mockImplementation((syms) => Promise.all(syms.map((s) => p.getQuote(s)))),
        getHistory: jest.fn().mockResolvedValue([]),
        getCompanyProfile: jest.fn().mockResolvedValue({
          name: 'Default',
          exchange: 'NASDAQ',
          currency: 'USD',
        }),
        getMarketStatus: jest.fn().mockResolvedValue({ isOpen: true, session: 'OPEN' }),
        search: jest.fn().mockResolvedValue([]),
        ...overrides,
      };
      return p;
    }

    test('handles transient error retries and circuit breaker recovery', async () => {
      let callCount = 0;
      const mockProvider = buildMockProvider({
        getQuote: jest.fn().mockImplementation(async () => {
          callCount += 1;
          if (callCount < 3) {
            const err = new Error('Gateway Timeout');
            err.status = 504;
            throw err;
          }
          return {
            symbol: 'MSFT',
            price: '300.0000',
            previousClose: '295.0000',
            change: '5.0000',
            changePercent: '1.69',
            open: '296.0000',
            high: '302.0000',
            low: '295.0000',
            volume: 1000000,
            marketCap: '2500000000000',
            asOf: new Date().toISOString(),
            source: PRICE_SOURCES.SIMULATED,
          };
        }),
      });

      const service = createMarketDataService({
        env,
        provider: mockProvider,
        retryBaseDelayMs: 5,
        maxRetries: 3,
      });

      const quote = await service.getQuote('MSFT');
      expect(quote.symbol).toBe('MSFT');
      expect(callCount).toBe(3);
    });

    test('falls back to STALE cached quote when provider fails', async () => {
      const mockProvider = buildMockProvider({
        getQuote: jest
          .fn()
          .mockResolvedValueOnce({
            symbol: 'NVDA',
            price: '500.0000',
            previousClose: '490.0000',
            change: '10.0000',
            changePercent: '2.04',
            open: '492.0000',
            high: '505.0000',
            low: '490.0000',
            volume: 5000000,
            marketCap: '1200000000000',
            asOf: new Date(Date.now() - 30_000).toISOString(),
            source: PRICE_SOURCES.SIMULATED,
          })
          .mockRejectedValue(new Error('Provider down')),
      });

      let time = Date.now();
      const service = createMarketDataService({
        env: { ...env, STALE_QUOTE_SECONDS: 5 },
        provider: mockProvider,
        nowFn: () => time,
        retryBaseDelayMs: 1,
        maxRetries: 1,
      });

      // First fetch succeeds
      const first = await service.getQuote('NVDA');
      expect(first.isStale).toBe(true); // asOf is 30s old

      // Advance time past TTL so cache expires
      time += 30_000;
      const fallback = await service.getQuote('NVDA');
      expect(fallback.source).toBe(PRICE_SOURCES.STALE);
      expect(fallback.isStale).toBe(true);
    });

    test('getHistory & getCompanyProfile return cached responses and stale fallbacks', async () => {
      const mockProvider = buildMockProvider({
        getHistory: jest
          .fn()
          .mockResolvedValueOnce([
            {
              time: new Date().toISOString(),
              open: '100.00',
              high: '105.00',
              low: '99.00',
              close: '104.00',
              volume: 100,
            },
          ])
          .mockRejectedValue(new Error('History service down')),
        getCompanyProfile: jest
          .fn()
          .mockResolvedValueOnce({
            symbol: 'AAPL',
            name: 'Apple Inc',
            exchange: 'NASDAQ',
            sector: 'Technology',
            industry: 'Consumer Electronics',
            currency: 'USD',
            website: 'https://apple.com',
            description: 'Tech company',
            marketCap: '3000000000000.00',
          })
          .mockRejectedValue(new Error('Profile service down')),
      });

      const findStockSpy = jest
        .spyOn(stockRepository, 'findBySymbol')
        .mockResolvedValue({ symbol: 'AAPL', name: 'Apple Inc' });

      let now = 100_000;
      const service = createMarketDataService({
        env,
        provider: mockProvider,
        nowFn: () => now,
        retryBaseDelayMs: 1,
        maxRetries: 0,
      });

      const history1 = await service.getHistory('AAPL', '1M');
      expect(history1.candles).toHaveLength(1);

      // Cached within TTL
      now += 1000;
      const history2 = await service.getHistory('AAPL', '1M');
      expect(history2).toBe(history1);

      // Expire cache and trigger stale fallback
      now += 4_000_000;
      const historyFallback = await service.getHistory('AAPL', '1M');
      expect(historyFallback.source).toBe(PRICE_SOURCES.STALE);

      const profile1 = await service.getCompanyProfile('AAPL');
      expect(profile1.name).toBe('Apple Inc');

      now += 1000;
      const profile2 = await service.getCompanyProfile('AAPL');
      expect(profile2).toBe(profile1);

      now += 90_000_000;
      const profileFallback = await service.getCompanyProfile('AAPL');
      expect(profileFallback.name).toBe('Apple Inc');

      findStockSpy.mockRestore();
    });

    test('getMovers with losers sorts ascending', async () => {
      const listSpy = jest.spyOn(stockRepository, 'listAllActiveTradable').mockResolvedValueOnce([
        { symbol: 'STK1', name: 'Stock 1', sector: 'Tech' },
        { symbol: 'STK2', name: 'Stock 2', sector: 'Tech' },
      ]);

      const mockProvider = buildMockProvider({
        getQuote: jest.fn().mockImplementation(async (sym) => ({
          symbol: sym,
          price: '20.0000',
          previousClose: '20.0000',
          change: sym === 'STK1' ? '-1.0000' : '-3.0000',
          changePercent: sym === 'STK1' ? '-5.00' : '-15.00',
          open: '20.0000',
          high: '20.0000',
          low: '19.0000',
          volume: sym === 'STK1' ? 100 : 200,
          marketCap: '1000000',
          asOf: new Date().toISOString(),
          source: PRICE_SOURCES.SIMULATED,
        })),
      });

      const service = createMarketDataService({
        env,
        provider: mockProvider,
      });

      const losers = await service.getMovers('losers');
      expect(losers[0].symbol).toBe('STK2');
      expect(losers[1].symbol).toBe('STK1');

      listSpy.mockRestore();
    });

    test('getQuotes, getMarketStatus caching, and 404s for missing stocks', async () => {
      let now = 50_000;
      const mockProvider = buildMockProvider({
        getQuote: jest.fn().mockImplementation(async (sym) => ({
          symbol: sym,
          price: '100.0000',
          previousClose: '98.0000',
          change: '2.0000',
          changePercent: '2.00',
          open: '99.0000',
          high: '101.0000',
          low: '98.0000',
          volume: 5000,
          marketCap: '1000000',
          asOf: new Date(now).toISOString(),
          source: PRICE_SOURCES.SIMULATED,
        })),
        getMarketStatus: jest
          .fn()
          .mockResolvedValueOnce({
            isOpen: true,
            session: 'OPEN',
            timezone: 'America/New_York',
            source: PRICE_SOURCES.SIMULATED,
            asOf: new Date(now).toISOString(),
          })
          .mockRejectedValue(new Error('Status API down')),
      });

      const findStockSpy = jest.spyOn(stockRepository, 'findBySymbol').mockResolvedValue(null);
      const overrideSpy = jest
        .spyOn(stockRepository, 'getMarketHoursOverride')
        .mockResolvedValue('normal');

      const service = createMarketDataService({
        env,
        provider: mockProvider,
        nowFn: () => now,
        timeoutMs: 100,
      });

      // getQuotes deduplicates
      const quotes = await service.getQuotes(['AAPL', 'MSFT', 'AAPL']);
      expect(quotes).toHaveLength(2);

      // getMarketStatus cached
      const status1 = await service.getMarketStatus();
      expect(status1.isOpen).toBe(true);

      now += 5000; // < STATUS_TTL_MS (15s)
      const status2 = await service.getMarketStatus();
      expect(status2).toBe(status1);

      now += 20000; // > 15s, triggers retry & fails -> returns stale fallback
      const statusStale = await service.getMarketStatus();
      expect(statusStale.source).toBe(PRICE_SOURCES.STALE);

      // 404 for unknown stocks in getHistory & getCompanyProfile
      await expect(service.getHistory('NONEXISTENT')).rejects.toMatchObject({ httpStatus: 404 });
      await expect(service.getCompanyProfile('NONEXISTENT')).rejects.toMatchObject({
        httpStatus: 404,
      });

      // Circuit breaker transitions to HALF_OPEN then re-opens on failure
      const cbProvider = buildMockProvider({
        getQuote: jest.fn().mockImplementation(async () => {
          const err = new Error('Gateway error');
          err.httpStatus = 502;
          throw err;
        }),
      });

      let cbTime = 100_000;
      const cbService = createMarketDataService({
        env,
        provider: cbProvider,
        nowFn: () => cbTime,
        maxRetries: 0,
      });

      // Trigger 5 failures to open circuit
      for (let i = 0; i < 5; i += 1) {
        await cbService.getQuote('FAIL').catch(() => {});
      }
      expect(cbService.getCircuitState()).toBe('OPEN');

      // Fast-forward cooldown so it enters HALF_OPEN
      cbTime += 35_000;
      await cbService.getQuote('FAIL').catch(() => {});
      // In HALF_OPEN, failure reopens it to OPEN
      expect(cbService.getCircuitState()).toBe('OPEN');

      findStockSpy.mockRestore();
      overrideSpy.mockRestore();
    });
  });

  describe('socketServer.js throttling and emission branches', () => {
    test('exercises socket server emissions and quote throttling', async () => {
      const server = http.createServer();
      const socketServer = createSocketServer({ httpServer: server, env });

      const quotePayload = {
        price: '150.0000',
        previousClose: '148.0000',
        change: '2.0000',
        changePercent: '1.35',
        asOf: new Date().toISOString(),
        source: PRICE_SOURCES.SIMULATED,
      };

      const emitted1 = socketServer.emitQuoteUpdate('AAPL', quotePayload);
      const emitted2 = socketServer.emitQuoteUpdate('AAPL', quotePayload);
      expect(emitted1).toBe(true);
      expect(emitted2).toBe(false); // Throttled

      socketServer.emitMarketStatus({ isOpen: true, session: 'OPEN' });
      socketServer.emitSystemNotice(null, { message: 'Maintenance notice' });
      socketServer.emitSystemNotice('user_123', { message: 'Order executed' });
      socketServer.emitOrderUpdate('user_123', { id: 'order_1' });
      socketServer.emitPortfolioUpdate('user_123', { cash: '50000.00' });
      socketServer.disconnectUser('user_123', 'Admin banned user');
      expect(socketServer.getActiveSubscribedSymbols()).toEqual([]);

      await socketServer.close();

      // Test pendingTimer clearance when elapsed >= QUOTE_THROTTLE_MS
      let sockNow = 1000;
      const throttledServer = createSocketServer({ httpServer: server, env, nowFn: () => sockNow });
      throttledServer.emitQuoteUpdate('AAPL', quotePayload);
      throttledServer.emitQuoteUpdate('AAPL', quotePayload); // schedules pendingTimer
      sockNow += 1500; // advances past 1000ms throttle
      const emittedAfterElapsed = throttledServer.emitQuoteUpdate('AAPL', quotePayload); // clears pendingTimer
      expect(emittedAfterElapsed).toBe(true);
      await throttledServer.close();

      server.close();
    });
  });
});

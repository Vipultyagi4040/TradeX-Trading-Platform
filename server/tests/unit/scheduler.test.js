import { jest } from '@jest/globals';

jest.unstable_mockModule('../../src/jobs/limitOrderMatcher.job.js', () => ({
  runLimitMatcherCycle: jest.fn().mockResolvedValue({ processed: 0 }),
}));
jest.unstable_mockModule('../../src/jobs/orderExpirer.job.js', () => ({
  runOrderExpirerCycle: jest.fn().mockResolvedValue({ expired: 0 }),
}));
jest.unstable_mockModule('../../src/jobs/reconciliation.job.js', () => ({
  runReconciliation: jest.fn().mockResolvedValue({ checked: 0, mismatches: [], ok: true }),
}));

const { runLimitMatcherCycle } = await import('../../src/jobs/limitOrderMatcher.job.js');
const { runOrderExpirerCycle } = await import('../../src/jobs/orderExpirer.job.js');
const { runReconciliation } = await import('../../src/jobs/reconciliation.job.js');
const { startBackgroundScheduler } = await import('../../src/jobs/scheduler.js');

describe('Background Scheduler unit test', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('schedules matcher, expirer, quote ticker, and reconciliation with graceful stop', async () => {
    const marketDataService = {
      getQuotes: jest.fn().mockResolvedValue([
        { symbol: 'AAPL', price: '150.00' },
        { symbol: 'MSFT', price: '200.00' },
      ]),
    };
    const tradingService = {};
    const portfolioService = {
      getSummary: jest
        .fn()
        .mockResolvedValueOnce({ totalValue: '10000.00' })
        .mockRejectedValueOnce(new Error('User deleted')),
    };
    const auditService = { record: jest.fn() };
    const socketGateway = {
      getActiveSubscribedSymbols: jest
        .fn()
        .mockReturnValueOnce([])
        .mockReturnValue(['AAPL', 'MSFT']),
    };
    const realtime = {
      emitOrderUpdate: jest.fn(),
      emitPortfolioUpdate: jest.fn(),
      emitQuoteUpdate: jest.fn(),
    };

    const scheduler = startBackgroundScheduler({
      marketDataService,
      tradingService,
      portfolioService,
      auditService,
      socketGateway,
      realtime,
    });

    expect(scheduler).toBeDefined();

    // Advance 2s for matcher & quote cycle
    await jest.advanceTimersByTimeAsync(2_000);
    expect(runLimitMatcherCycle).toHaveBeenCalledTimes(1);

    // Test notifyExecution callback passed to runLimitMatcherCycle
    const matcherOptions = runLimitMatcherCycle.mock.calls[0][0];
    expect(matcherOptions.onOrderExecuted).toBeInstanceOf(Function);

    // Call notifyExecution for success path
    await matcherOptions.onOrderExecuted({ userId: 'u1', symbol: 'AAPL', status: 'EXECUTED' });
    expect(realtime.emitOrderUpdate).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ symbol: 'AAPL' }),
    );
    expect(realtime.emitPortfolioUpdate).toHaveBeenCalledWith('u1', { totalValue: '10000.00' });

    // Call notifyExecution for rejected portfolio summary path (silent catch)
    await matcherOptions.onOrderExecuted({ userId: 'u2', symbol: 'MSFT', status: 'EXECUTED' });
    expect(realtime.emitOrderUpdate).toHaveBeenCalledWith(
      'u2',
      expect.objectContaining({ symbol: 'MSFT' }),
    );

    // Advance to 30s for expirer
    await jest.advanceTimersByTimeAsync(28_000);
    expect(runOrderExpirerCycle).toHaveBeenCalledTimes(1);
    const expirerOptions = runOrderExpirerCycle.mock.calls[0][0];
    expect(expirerOptions.onOrderExpired).toBeInstanceOf(Function);

    // Advance to next 2s ticker when symbols exist
    await jest.advanceTimersByTimeAsync(2_000);
    expect(realtime.emitQuoteUpdate).toHaveBeenCalledWith('AAPL', {
      symbol: 'AAPL',
      price: '150.00',
    });
    expect(realtime.emitQuoteUpdate).toHaveBeenCalledWith('MSFT', {
      symbol: 'MSFT',
      price: '200.00',
    });

    // Advance to 6 hours for reconciliation
    await jest.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
    expect(runReconciliation).toHaveBeenCalledTimes(1);

    // Stop and verify no more invocations
    const countAtStop = runLimitMatcherCycle.mock.calls.length;
    scheduler.stop();
    await jest.advanceTimersByTimeAsync(10_000);
    expect(runLimitMatcherCycle.mock.calls.length).toBe(countAtStop);
  });
});

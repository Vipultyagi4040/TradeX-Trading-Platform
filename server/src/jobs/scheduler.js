import { logger } from '../config/logger.js';
import { runLimitMatcherCycle } from './limitOrderMatcher.job.js';
import { runOrderExpirerCycle } from './orderExpirer.job.js';
import { runReconciliation } from './reconciliation.job.js';

function createSerialInterval(fn, intervalMs) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await fn();
    } catch (err) {
      logger.error({ err }, 'Scheduled background job failed');
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref?.();
  return timer;
}

/**
 * Coordinates background trading matcher, order expirer, ledger reconciliation,
 * and active-symbol quote broadcasts with overlap prevention and graceful shutdown.
 */
export function startBackgroundScheduler({
  marketDataService,
  tradingService,
  portfolioService,
  auditService,
  socketGateway,
  realtime,
}) {
  async function notifyExecution(order) {
    const uid = order.userId.toString();
    realtime.emitOrderUpdate(uid, order);
    try {
      const summary = await portfolioService.getSummary(uid);
      realtime.emitPortfolioUpdate(uid, summary);
    } catch {
      // Summary refresh skipped silently if user portfolio removed
    }
  }

  const matcherTimer = createSerialInterval(
    () =>
      runLimitMatcherCycle({
        marketDataService,
        onOrderExecuted: notifyExecution,
      }),
    2_000,
  );

  const expirerTimer = createSerialInterval(
    () =>
      runOrderExpirerCycle({
        tradingService,
        onOrderExpired: notifyExecution,
      }),
    30_000,
  );

  const quoteTimer = createSerialInterval(async () => {
    const symbols = socketGateway?.getActiveSubscribedSymbols?.() || [];
    if (symbols.length === 0) return;
    const quotes = await marketDataService.getQuotes(symbols);
    for (const q of quotes) {
      realtime.emitQuoteUpdate(q.symbol, q);
    }
  }, 2_000);

  const reconTimer = createSerialInterval(
    () => runReconciliation({ auditService }),
    6 * 60 * 60 * 1000,
  );

  return {
    stop() {
      clearInterval(matcherTimer);
      clearInterval(expirerTimer);
      clearInterval(quoteTimer);
      clearInterval(reconTimer);
    },
  };
}

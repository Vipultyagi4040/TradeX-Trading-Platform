import { randomUUID } from 'node:crypto';
import { runInTransaction } from '../config/db.js';
import { logger } from '../config/logger.js';
import {
  EXECUTION_SESSIONS,
  ORDER_SIDES,
  PRICE_SOURCES,
  TRANSACTION_REF_TYPES,
  TRANSACTION_TYPES,
} from '../constants/orderStatus.js';
import { Setting, User } from '../models/index.js';
import { holdingRepository } from '../repositories/holding.repository.js';
import { orderRepository } from '../repositories/order.repository.js';
import { portfolioRepository } from '../repositories/portfolio.repository.js';
import { tradeRepository } from '../repositories/trade.repository.js';
import { transactionRepository } from '../repositories/transaction.repository.js';
import {
  addMoney,
  cmpMoney,
  computeBuyCostBasis,
  computeSellProceeds,
  formatCash,
  mulPriceQty,
  negateMoney,
} from '../utils/money.js';

const STALE_LOCK_MS = 60_000;

function isLimitSatisfied(side, currentPrice, limitPrice) {
  if (side === ORDER_SIDES.BUY) {
    return cmpMoney(currentPrice, limitPrice) <= 0;
  }
  return cmpMoney(currentPrice, limitPrice) >= 0;
}

function formatLimitLedgerDescription(side, claimed, execPrice, executionSession) {
  const prefix =
    executionSession === EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS ? '[SIMULATED AFTER-HOURS] ' : '';
  return `${prefix}${side} LIMIT ${claimed.quantity} ${claimed.symbol} @ ${execPrice}`;
}

async function executeBuyLimitInTx(claimed, quote, commission, now, executionSession, session) {
  const execPrice = quote.price;
  const notionalExact = mulPriceQty(execPrice, claimed.quantity);
  const cashDebit = formatCash(addMoney(notionalExact, commission));
  const reservedAmount = claimed.reservedAmount.toString();
  const effectiveSource =
    executionSession === EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS
      ? PRICE_SOURCES.SIMULATED
      : quote.source;

  const updatedOrder = await orderRepository.markLimitExecutedAtomically(
    claimed._id,
    {
      filledQuantity: claimed.quantity,
      avgFillPrice: execPrice,
      executedAt: now,
      executionSession,
      priceSnapshot: {
        price: execPrice,
        asOf: new Date(quote.asOf),
        source: effectiveSource,
      },
    },
    session,
  );
  if (!updatedOrder) return null;

  const updatedPortfolio = await portfolioRepository.settleBuyLimitFill(
    claimed.userId,
    { cashDebitStr: cashDebit, reservedStr: reservedAmount },
    session,
  );
  if (!updatedPortfolio) {
    throw new Error(`Portfolio settlement failed for BUY LIMIT order ${claimed._id}`);
  }

  const prevHolding = await holdingRepository.findByUserAndSymbol(
    claimed.userId,
    claimed.symbol,
    session,
  );
  const costResult = computeBuyCostBasis({
    oldQty: prevHolding?.quantity ?? 0,
    oldTotalCost: prevHolding?.totalCost ? prevHolding.totalCost.toString() : '0.0000',
    fillPrice: execPrice,
    buyQty: claimed.quantity,
    commission,
  });

  await holdingRepository.upsertHoldingCost(
    claimed.userId,
    claimed.symbol,
    {
      quantity: costResult.newQty,
      avgCost: costResult.newAvgCost,
      totalCost: costResult.newTotalCost,
    },
    session,
  );

  const trade = await tradeRepository.create(
    {
      orderId: claimed._id,
      userId: claimed.userId,
      symbol: claimed.symbol,
      side: ORDER_SIDES.BUY,
      quantity: claimed.quantity,
      price: execPrice,
      notional: formatCash(notionalExact),
      commission,
      executedAt: now,
      priceSource: effectiveSource,
      executionSession,
      executionId: `limit:${claimed._id.toString()}`,
    },
    session,
  );

  await transactionRepository.appendEntry(
    {
      userId: claimed.userId,
      type: TRANSACTION_TYPES.BUY,
      amount: formatCash(negateMoney(cashDebit)),
      balanceAfter: updatedPortfolio.cash.toString(),
      reservedAfter: updatedPortfolio.reservedCash.toString(),
      refType: TRANSACTION_REF_TYPES.TRADE,
      refId: trade._id,
      description: formatLimitLedgerDescription(
        ORDER_SIDES.BUY,
        claimed,
        execPrice,
        executionSession,
      ),
    },
    session,
  );

  return updatedOrder.toJSON();
}

async function executeSellLimitInTx(claimed, quote, commission, now, executionSession, session) {
  const execPrice = quote.price;
  const effectiveSource =
    executionSession === EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS
      ? PRICE_SOURCES.SIMULATED
      : quote.source;
  const updatedOrder = await orderRepository.markLimitExecutedAtomically(
    claimed._id,
    {
      filledQuantity: claimed.quantity,
      avgFillPrice: execPrice,
      executedAt: now,
      executionSession,
      priceSnapshot: {
        price: execPrice,
        asOf: new Date(quote.asOf),
        source: effectiveSource,
      },
    },
    session,
  );
  if (!updatedOrder) return null;

  const prevHolding = await holdingRepository.consumeLockedSharesAtomically(
    claimed.userId,
    claimed.symbol,
    claimed.quantity,
    session,
  );
  if (!prevHolding) {
    throw new Error(`Holding settlement failed for SELL LIMIT order ${claimed._id}`);
  }

  const sellResult = computeSellProceeds({
    oldQty: prevHolding.quantity,
    oldTotalCost: prevHolding.totalCost.toString(),
    avgCost: prevHolding.avgCost.toString(),
    sellPrice: execPrice,
    sellQty: claimed.quantity,
    commission,
  });

  await holdingRepository.updateTotalsOrDelete(
    prevHolding._id,
    { newQty: sellResult.newQty, newTotalCost: sellResult.newTotalCost },
    session,
  );

  const updatedPortfolio = await portfolioRepository.creditSellProceeds(
    claimed.userId,
    { cashCreditStr: sellResult.cashCredit, realizedPnlStr: sellResult.realizedPnl },
    session,
  );

  const trade = await tradeRepository.create(
    {
      orderId: claimed._id,
      userId: claimed.userId,
      symbol: claimed.symbol,
      side: ORDER_SIDES.SELL,
      quantity: claimed.quantity,
      price: execPrice,
      notional: formatCash(sellResult.notionalExact),
      commission,
      realizedPnl: sellResult.realizedPnl,
      executedAt: now,
      priceSource: effectiveSource,
      executionSession,
      executionId: `limit:${claimed._id.toString()}`,
    },
    session,
  );

  await transactionRepository.appendEntry(
    {
      userId: claimed.userId,
      type: TRANSACTION_TYPES.SELL,
      amount: sellResult.cashCredit,
      balanceAfter: updatedPortfolio.cash.toString(),
      reservedAfter: updatedPortfolio.reservedCash.toString(),
      refType: TRANSACTION_REF_TYPES.TRADE,
      refId: trade._id,
      description: formatLimitLedgerDescription(
        ORDER_SIDES.SELL,
        claimed,
        execPrice,
        executionSession,
      ),
    },
    session,
  );

  return updatedOrder.toJSON();
}

async function isUserAllowedAfterHours(userId) {
  const user = await User.findById(userId).select('preferences.afterHoursSimulation').lean();
  return user?.preferences?.afterHoursSimulation !== false;
}

async function resolveMatcherQuote(marketDataService, symbol, executionSession) {
  if (
    executionSession === EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS &&
    typeof marketDataService.getSimulatedQuote === 'function'
  ) {
    return marketDataService.getSimulatedQuote(symbol);
  }
  return marketDataService.getQuote(symbol);
}

async function processSymbolOpenOrders({
  symbol,
  marketDataService,
  defaultCommission,
  executionSession,
  workerId,
  nowFn,
  onOrderExecuted,
}) {
  let quote;
  try {
    quote = await resolveMatcherQuote(marketDataService, symbol, executionSession);
  } catch {
    return { evaluated: 0, executed: 0 };
  }
  if (!quote || quote.isStale || quote.source === PRICE_SOURCES.STALE) {
    return { evaluated: 0, executed: 0 };
  }

  let evaluated = 0;
  let executed = 0;
  const openOrders = await orderRepository.listOpenLimitBySymbolOrdered(symbol);

  for (const candidate of openOrders) {
    if (
      executionSession === EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS &&
      !(await isUserAllowedAfterHours(candidate.userId))
    ) {
      continue;
    }

    evaluated += 1;
    if (!isLimitSatisfied(candidate.side, quote.price, candidate.limitPrice.toString())) {
      continue;
    }

    const now = new Date(nowFn());
    const claimed = await orderRepository.claimForExecution(
      candidate._id,
      workerId,
      now,
      new Date(now.getTime() - STALE_LOCK_MS),
    );
    if (!claimed) continue;

    const commission = claimed.commission ? claimed.commission.toString() : defaultCommission;
    try {
      const result = await runInTransaction(async (session) =>
        claimed.side === ORDER_SIDES.BUY
          ? executeBuyLimitInTx(claimed, quote, commission, now, executionSession, session)
          : executeSellLimitInTx(claimed, quote, commission, now, executionSession, session),
      );
      if (result) {
        executed += 1;
        if (onOrderExecuted) await onOrderExecuted(result);
      }
    } catch (err) {
      logger.error({ err, orderId: claimed._id.toString() }, 'Limit order execution failed');
      await orderRepository.releaseExecutionLock(claimed._id);
    }
  }

  return { evaluated, executed };
}

/**
 * Evaluates all OPEN LIMIT orders in time priority (`createdAt` asc, `_id` asc) against fresh quotes.
 * Enforces TR-STALE (no execution on stale/missing quotes) and exactly-once execution via `executionLock` + `executionId`.
 */
export async function runLimitMatcherCycle({
  marketDataService,
  workerId = randomUUID(),
  nowFn = () => Date.now(),
  onOrderExecuted,
} = {}) {
  const symbols = await orderRepository.listDistinctOpenLimitSymbols();
  if (symbols.length === 0) {
    return { evaluated: 0, executed: 0 };
  }

  const marketStatus = await marketDataService.getMarketStatus();
  if (!marketStatus.isOpen && !marketStatus.simulationMode) {
    return { evaluated: 0, executed: 0, skippedReason: 'MARKET_CLOSED' };
  }

  const executionSession = marketStatus.isOpen
    ? EXECUTION_SESSIONS.REGULAR
    : EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS;

  const commissionDoc = await Setting.findOne({ key: 'commission' }).lean();
  const defaultCommission = typeof commissionDoc?.value === 'string' ? commissionDoc.value : '0.00';

  let evaluated = 0;
  let executed = 0;

  for (const symbol of symbols) {
    const res = await processSymbolOpenOrders({
      symbol,
      marketDataService,
      defaultCommission,
      executionSession,
      workerId,
      nowFn,
      onOrderExecuted,
    });
    evaluated += res.evaluated;
    executed += res.executed;
  }

  return { evaluated, executed };
}

import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { runInTransaction } from '../config/db.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import {
  AUDIT_ACTIONS,
  EXECUTION_SESSIONS,
  ORDER_SIDES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PRICE_SOURCES,
  TIME_IN_FORCE,
  TRANSACTION_REF_TYPES,
  TRANSACTION_TYPES,
} from '../constants/orderStatus.js';
import { ACTOR_ROLES } from '../constants/roles.js';
import { Setting } from '../models/index.js';
import { holdingRepository } from '../repositories/holding.repository.js';
import { orderRepository } from '../repositories/order.repository.js';
import { portfolioRepository } from '../repositories/portfolio.repository.js';
import { stockRepository } from '../repositories/stock.repository.js';
import { tradeRepository } from '../repositories/trade.repository.js';
import { transactionRepository } from '../repositories/transaction.repository.js';
import { AppError } from '../utils/AppError.js';
import { sha256Hex } from '../utils/crypto.js';
import {
  addMoney,
  cmpMoney,
  computeBuyCostBasis,
  computeSellProceeds,
  formatCash,
  mulPriceQty,
  negateMoney,
  toDecimal,
} from '../utils/money.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const MAX_OPEN_ORDERS_PER_USER = 50;
const FAT_FINGER_LOW_FACTOR = '0.5';
const FAT_FINGER_HIGH_FACTOR = '1.5';

const REJECTABLE_CODES = new Set([
  ERROR_CODES.INSUFFICIENT_FUNDS,
  ERROR_CODES.INSUFFICIENT_SHARES,
  ERROR_CODES.MARKET_CLOSED,
  ERROR_CODES.PRICE_UNAVAILABLE,
  ERROR_CODES.SYMBOL_NOT_TRADABLE,
  ERROR_CODES.ACCOUNT_NOT_ACTIVE,
  ERROR_CODES.INVALID_LIMIT_PRICE,
  ERROR_CODES.TOO_MANY_OPEN_ORDERS,
]);

function getNewYorkParts(ms) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const map = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return {
    weekday: map.weekday,
    minutes: Number(map.hour) * 60 + Number(map.minute),
  };
}

/**
 * Computes expiry timestamp for DAY or GTC limit orders (PRD 20.6).
 */
export function computeOrderExpiry({ timeInForce, nowMs, orderMaxGtcDays = 30 }) {
  if (timeInForce === TIME_IN_FORCE.GTC) {
    return new Date(nowMs + orderMaxGtcDays * 24 * 60 * 60 * 1000);
  }
  // Find the next weekday 16:00 America/New_York close (stepping by 15 min max ~4 days)
  let cursor = Math.ceil(nowMs / (15 * 60_000)) * (15 * 60_000);
  for (let i = 0; i < 400; i += 1) {
    const { weekday, minutes } = getNewYorkParts(cursor);
    if (!['Sat', 'Sun'].includes(weekday) && minutes === 16 * 60) {
      return new Date(cursor);
    }
    cursor += 15 * 60_000;
  }
  return new Date(nowMs + 24 * 60 * 60 * 1000);
}

function buildPayloadHash(input) {
  return sha256Hex(
    JSON.stringify({
      symbol: input.symbol,
      side: input.side,
      type: input.type,
      quantity: input.quantity,
      limitPrice: input.limitPrice ?? null,
      timeInForce: input.timeInForce || TIME_IN_FORCE.DAY,
    }),
  );
}

function buildPriceSnapshot(quote, { forceSimulated = false } = {}) {
  if (!quote?.price) return undefined;
  return {
    price: quote.price,
    asOf: quote.asOf ? new Date(quote.asOf) : new Date(),
    source: forceSimulated ? PRICE_SOURCES.SIMULATED : quote.source || PRICE_SOURCES.SIMULATED,
  };
}

function isAfterHoursSimActive(marketStatus, allowAfterHoursSimulation) {
  return (
    !marketStatus?.isOpen &&
    Boolean(marketStatus?.simulationMode) &&
    allowAfterHoursSimulation !== false
  );
}

function resolveExecutionContext(marketStatus, allowAfterHoursSimulation) {
  const isSimulatedAfterHours = isAfterHoursSimActive(marketStatus, allowAfterHoursSimulation);
  return {
    isSimulatedAfterHours,
    executionSession: isSimulatedAfterHours
      ? EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS
      : EXECUTION_SESSIONS.REGULAR,
  };
}

function formatTradeLedgerDescription({ side, quantity, symbol, price, executionSession }) {
  const prefix =
    executionSession === EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS ? '[SIMULATED AFTER-HOURS] ' : '';
  return `${prefix}${side} ${quantity} ${symbol} @ ${price}`;
}

function assertLimitWithinFatFinger(limitPrice, quote) {
  if (!quote?.price) return;
  const minAllowed = toDecimal(quote.price).times(FAT_FINGER_LOW_FACTOR);
  const maxAllowed = toDecimal(quote.price).times(FAT_FINGER_HIGH_FACTOR);
  const limitDec = toDecimal(limitPrice);
  if (limitDec.lt(minAllowed) || limitDec.gt(maxAllowed)) {
    throw new AppError(
      ERROR_CODES.INVALID_LIMIT_PRICE,
      422,
      'Limit price deviates more than 50% from the current reference price',
    );
  }
}

function evaluateEstimateReason({
  stock,
  input,
  marketStatus,
  allowAfterHoursSimulation,
  quote,
  estimatedTotal,
  availableCash,
  availableShares,
}) {
  if (!stock.isTradable) return ERROR_CODES.SYMBOL_NOT_TRADABLE;
  const canExecuteClosed = isAfterHoursSimActive(marketStatus, allowAfterHoursSimulation);
  if (input.type === ORDER_TYPES.MARKET && !marketStatus.isOpen && !canExecuteClosed) {
    return ERROR_CODES.MARKET_CLOSED;
  }
  if (input.type === ORDER_TYPES.MARKET && (!quote || quote.isStale)) {
    return ERROR_CODES.PRICE_UNAVAILABLE;
  }
  if (
    input.side === ORDER_SIDES.BUY &&
    estimatedTotal &&
    cmpMoney(availableCash, estimatedTotal) < 0
  ) {
    return ERROR_CODES.INSUFFICIENT_FUNDS;
  }
  if (input.side === ORDER_SIDES.SELL && availableShares < input.quantity) {
    return ERROR_CODES.INSUFFICIENT_SHARES;
  }
  return null;
}

function resolveEstimatePrice(input, quote) {
  if (input.type === ORDER_TYPES.LIMIT) return input.limitPrice;
  return quote && !quote.isStale ? quote.price : null;
}

export function createTradingService({
  env,
  marketDataService,
  auditService,
  portfolioService = null,
  realtime = null,
  nowFn = () => Date.now(),
}) {
  async function notifyOrderChange(userId, order) {
    if (!realtime || !order) return;
    const uid = String(userId);
    realtime.emitOrderUpdate(uid, order);
    if (!portfolioService) return;
    try {
      const summary = await portfolioService.getSummary(uid);
      realtime.emitPortfolioUpdate(uid, summary);
    } catch {
      // Best-effort realtime summary refresh
    }
  }
  async function loadSettings() {
    const docs = await Setting.find({
      key: mongoose.trusted({ $in: ['commission', 'orderMaxGtcDays', 'maxOrderNotional'] }),
    }).lean();
    const map = new Map(docs.map((d) => [d.key, d.value]));
    return {
      commission: typeof map.get('commission') === 'string' ? map.get('commission') : '0.00',
      orderMaxGtcDays: Number(map.get('orderMaxGtcDays')) || 30,
      maxOrderNotional:
        typeof map.get('maxOrderNotional') === 'string'
          ? map.get('maxOrderNotional')
          : '1000000.00',
    };
  }

  async function resolveQuoteSafe(symbol, { preferSimulated = false } = {}) {
    try {
      if (preferSimulated && typeof marketDataService.getSimulatedQuote === 'function') {
        return await marketDataService.getSimulatedQuote(symbol);
      }
      return await marketDataService.getQuote(symbol);
    } catch {
      return null;
    }
  }

  function assertMaxOrderNotional(price, quantity, maxOrderNotional) {
    const notional = formatCash(mulPriceQty(price, quantity));
    if (cmpMoney(notional, maxOrderNotional) > 0) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        422,
        'Order notional exceeds maximum allowed order size',
      );
    }
  }

  function assertOrderPriceAndNotional({
    input,
    quote,
    marketStatus,
    isSimulatedAfterHours,
    maxOrderNotional,
  }) {
    if (input.type !== ORDER_TYPES.MARKET) {
      assertLimitWithinFatFinger(input.limitPrice, quote);
      assertMaxOrderNotional(input.limitPrice, input.quantity, maxOrderNotional);
      return;
    }

    if (!marketStatus.isOpen && !isSimulatedAfterHours) {
      throw new AppError(
        ERROR_CODES.MARKET_CLOSED,
        422,
        'Market orders require the market session to be open',
      );
    }
    if (!quote || quote.isStale || quote.source === PRICE_SOURCES.STALE) {
      throw new AppError(
        ERROR_CODES.PRICE_UNAVAILABLE,
        422,
        'Fresh market quote is unavailable for market order execution',
      );
    }
    assertMaxOrderNotional(quote.price, input.quantity, maxOrderNotional);
  }

  async function validateOrderInputs({
    userId,
    emailVerified,
    allowAfterHoursSimulation = true,
    input,
    settings,
  }) {
    if (env.REQUIRE_EMAIL_VERIFICATION && !emailVerified) {
      throw new AppError(
        ERROR_CODES.ACCOUNT_NOT_ACTIVE,
        422,
        'Email verification is required before trading',
      );
    }

    const stock = await stockRepository.findBySymbol(input.symbol);
    if (!stock) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, `Stock "${input.symbol}" not found`);
    }
    if (!stock.isTradable) {
      throw new AppError(
        ERROR_CODES.SYMBOL_NOT_TRADABLE,
        422,
        `Symbol "${input.symbol}" is not currently tradable`,
      );
    }

    const openCount = await orderRepository.countOpenByUser(userId);
    if (openCount >= MAX_OPEN_ORDERS_PER_USER) {
      throw new AppError(
        ERROR_CODES.TOO_MANY_OPEN_ORDERS,
        422,
        `Maximum of ${MAX_OPEN_ORDERS_PER_USER} open orders reached`,
      );
    }

    const [marketStatus, initialQuote] = await Promise.all([
      marketDataService.getMarketStatus(),
      resolveQuoteSafe(stock.symbol),
    ]);
    const { isSimulatedAfterHours, executionSession } = resolveExecutionContext(
      marketStatus,
      allowAfterHoursSimulation,
    );
    const quote =
      isSimulatedAfterHours && env?.MARKET_PROVIDER && env.MARKET_PROVIDER !== 'mock'
        ? await resolveQuoteSafe(stock.symbol, { preferSimulated: true })
        : initialQuote;

    assertOrderPriceAndNotional({
      input,
      quote,
      marketStatus,
      isSimulatedAfterHours,
      maxOrderNotional: settings.maxOrderNotional,
    });

    return { stock, quote, marketStatus, executionSession };
  }

  async function executeMarketBuy({
    userId,
    input,
    quote,
    commission,
    executionSession = EXECUTION_SESSIONS.REGULAR,
    idempotencyKey,
    payloadHash,
    now,
  }) {
    const execPrice = quote.price;
    const notionalExact = mulPriceQty(execPrice, input.quantity);
    const cashDebit = formatCash(addMoney(notionalExact, commission));
    const snapshot = buildPriceSnapshot(quote, {
      forceSimulated: executionSession === EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS,
    });

    return runInTransaction(async (session) => {
      const updatedPortfolio = await portfolioRepository.debitAvailableCashAtomically(
        userId,
        cashDebit,
        session,
      );
      if (!updatedPortfolio) {
        throw new AppError(ERROR_CODES.INSUFFICIENT_FUNDS, 422, 'Insufficient available cash');
      }

      const prevHolding = await holdingRepository.findByUserAndSymbol(
        userId,
        input.symbol,
        session,
      );
      const costResult = computeBuyCostBasis({
        oldQty: prevHolding?.quantity ?? 0,
        oldTotalCost: prevHolding?.totalCost ? prevHolding.totalCost.toString() : '0.0000',
        fillPrice: execPrice,
        buyQty: input.quantity,
        commission,
      });

      await holdingRepository.upsertHoldingCost(
        userId,
        input.symbol,
        {
          quantity: costResult.newQty,
          avgCost: costResult.newAvgCost,
          totalCost: costResult.newTotalCost,
        },
        session,
      );

      const order = await orderRepository.create(
        {
          userId,
          symbol: input.symbol,
          side: ORDER_SIDES.BUY,
          type: ORDER_TYPES.MARKET,
          quantity: input.quantity,
          filledQuantity: input.quantity,
          timeInForce: TIME_IN_FORCE.DAY,
          status: ORDER_STATUSES.EXECUTED,
          reservedAmount: '0.00',
          commission,
          avgFillPrice: execPrice,
          executedAt: now,
          executionSession,
          idempotencyKey,
          idempotencyPayloadHash: payloadHash,
          priceSnapshot: snapshot,
        },
        session,
      );

      const trade = await tradeRepository.create(
        {
          orderId: order._id,
          userId,
          symbol: input.symbol,
          side: ORDER_SIDES.BUY,
          quantity: input.quantity,
          price: execPrice,
          notional: formatCash(notionalExact),
          commission,
          executedAt: now,
          priceSource: snapshot.source,
          executionSession,
          executionId: randomUUID(),
        },
        session,
      );

      await transactionRepository.appendEntry(
        {
          userId,
          type: TRANSACTION_TYPES.BUY,
          amount: formatCash(negateMoney(cashDebit)),
          balanceAfter: updatedPortfolio.cash.toString(),
          reservedAfter: updatedPortfolio.reservedCash.toString(),
          refType: TRANSACTION_REF_TYPES.TRADE,
          refId: trade._id,
          description: formatTradeLedgerDescription({
            side: ORDER_SIDES.BUY,
            quantity: input.quantity,
            symbol: input.symbol,
            price: execPrice,
            executionSession,
          }),
        },
        session,
      );

      return order.toJSON();
    });
  }

  async function executeMarketSell({
    userId,
    input,
    quote,
    commission,
    executionSession = EXECUTION_SESSIONS.REGULAR,
    idempotencyKey,
    payloadHash,
    now,
  }) {
    const execPrice = quote.price;
    const snapshot = buildPriceSnapshot(quote, {
      forceSimulated: executionSession === EXECUTION_SESSIONS.SIMULATED_AFTER_HOURS,
    });

    return runInTransaction(async (session) => {
      const prevHolding = await holdingRepository.consumeAvailableSharesAtomically(
        userId,
        input.symbol,
        input.quantity,
        session,
      );
      if (!prevHolding) {
        throw new AppError(ERROR_CODES.INSUFFICIENT_SHARES, 422, 'Insufficient available shares');
      }

      const sellResult = computeSellProceeds({
        oldQty: prevHolding.quantity,
        oldTotalCost: prevHolding.totalCost.toString(),
        avgCost: prevHolding.avgCost.toString(),
        sellPrice: execPrice,
        sellQty: input.quantity,
        commission,
      });

      await holdingRepository.updateTotalsOrDelete(
        prevHolding._id,
        { newQty: sellResult.newQty, newTotalCost: sellResult.newTotalCost },
        session,
      );

      const updatedPortfolio = await portfolioRepository.creditSellProceeds(
        userId,
        { cashCreditStr: sellResult.cashCredit, realizedPnlStr: sellResult.realizedPnl },
        session,
      );

      const order = await orderRepository.create(
        {
          userId,
          symbol: input.symbol,
          side: ORDER_SIDES.SELL,
          type: ORDER_TYPES.MARKET,
          quantity: input.quantity,
          filledQuantity: input.quantity,
          timeInForce: TIME_IN_FORCE.DAY,
          status: ORDER_STATUSES.EXECUTED,
          reservedAmount: '0.00',
          commission,
          avgFillPrice: execPrice,
          executedAt: now,
          executionSession,
          idempotencyKey,
          idempotencyPayloadHash: payloadHash,
          priceSnapshot: snapshot,
        },
        session,
      );

      const trade = await tradeRepository.create(
        {
          orderId: order._id,
          userId,
          symbol: input.symbol,
          side: ORDER_SIDES.SELL,
          quantity: input.quantity,
          price: execPrice,
          notional: formatCash(sellResult.notionalExact),
          commission,
          realizedPnl: sellResult.realizedPnl,
          executedAt: now,
          priceSource: snapshot.source,
          executionSession,
          executionId: randomUUID(),
        },
        session,
      );

      await transactionRepository.appendEntry(
        {
          userId,
          type: TRANSACTION_TYPES.SELL,
          amount: sellResult.cashCredit,
          balanceAfter: updatedPortfolio.cash.toString(),
          reservedAfter: updatedPortfolio.reservedCash.toString(),
          refType: TRANSACTION_REF_TYPES.TRADE,
          refId: trade._id,
          description: formatTradeLedgerDescription({
            side: ORDER_SIDES.SELL,
            quantity: input.quantity,
            symbol: input.symbol,
            price: execPrice,
            executionSession,
          }),
        },
        session,
      );

      return order.toJSON();
    });
  }

  async function placeLimitOrder({
    userId,
    input,
    quote,
    settings,
    idempotencyKey,
    payloadHash,
    now,
  }) {
    const expiresAt = computeOrderExpiry({
      timeInForce: input.timeInForce,
      nowMs: now.getTime(),
      orderMaxGtcDays: settings.orderMaxGtcDays,
    });
    const snapshot = buildPriceSnapshot(quote);

    return runInTransaction(async (session) => {
      let reservedAmount = '0.00';
      let updatedPortfolio = null;

      if (input.side === ORDER_SIDES.BUY) {
        reservedAmount = formatCash(
          addMoney(mulPriceQty(input.limitPrice, input.quantity), settings.commission),
        );
        updatedPortfolio = await portfolioRepository.reserveCashAtomically(
          userId,
          reservedAmount,
          session,
        );
        if (!updatedPortfolio) {
          throw new AppError(ERROR_CODES.INSUFFICIENT_FUNDS, 422, 'Insufficient available cash');
        }
      } else {
        const locked = await holdingRepository.lockSharesAtomically(
          userId,
          input.symbol,
          input.quantity,
          session,
        );
        if (!locked) {
          throw new AppError(ERROR_CODES.INSUFFICIENT_SHARES, 422, 'Insufficient available shares');
        }
      }

      const order = await orderRepository.create(
        {
          userId,
          symbol: input.symbol,
          side: input.side,
          type: ORDER_TYPES.LIMIT,
          quantity: input.quantity,
          filledQuantity: 0,
          limitPrice: input.limitPrice,
          timeInForce: input.timeInForce,
          status: ORDER_STATUSES.OPEN,
          reservedAmount,
          commission: settings.commission,
          expiresAt,
          idempotencyKey,
          idempotencyPayloadHash: payloadHash,
          priceSnapshot: snapshot,
        },
        session,
      );

      if (input.side === ORDER_SIDES.BUY) {
        await transactionRepository.appendEntry(
          {
            userId,
            type: TRANSACTION_TYPES.RESERVE,
            amount: '0.00',
            balanceAfter: updatedPortfolio.cash.toString(),
            reservedAfter: updatedPortfolio.reservedCash.toString(),
            refType: TRANSACTION_REF_TYPES.ORDER,
            refId: order._id,
            description: `Reserve ${reservedAmount} for BUY LIMIT ${input.quantity} ${input.symbol} @ ${input.limitPrice}`,
          },
          session,
        );
      }

      return order.toJSON();
    });
  }

  async function recordRejectedOrder({
    userId,
    role,
    input,
    err,
    quote,
    idempotencyKey,
    payloadHash,
    context,
  }) {
    try {
      const rejected = await orderRepository.create({
        userId,
        symbol: input.symbol,
        side: input.side,
        type: input.type,
        quantity: input.quantity,
        limitPrice: input.limitPrice,
        timeInForce: input.timeInForce,
        status: ORDER_STATUSES.REJECTED,
        rejectReason: err.code,
        idempotencyKey,
        idempotencyPayloadHash: payloadHash,
        priceSnapshot: buildPriceSnapshot(quote),
      });
      await auditService.record({
        actorId: userId,
        actorRole: role || ACTOR_ROLES.USER,
        action: AUDIT_ACTIONS.ORDER_REJECTED,
        targetType: 'Order',
        targetId: rejected._id.toString(),
        metadata: { symbol: input.symbol, side: input.side, type: input.type, reason: err.code },
        requestId: context.requestId,
        ip: context.ip,
        userAgent: context.userAgent,
        hmacSecret: env.HMAC_IP_SECRET,
      });
    } catch {
      // Never mask original 422 business rejection on duplicate idempotency race
    }
  }

  async function releaseReservationInTx(order, targetStatus, fields, session) {
    const transitioned = await orderRepository.transitionToTerminalAtomically(
      order._id,
      order.userId,
      targetStatus,
      fields,
      session,
    );
    if (!transitioned) {
      return null;
    }

    if (order.type === ORDER_TYPES.LIMIT) {
      if (order.side === ORDER_SIDES.BUY && cmpMoney(order.reservedAmount.toString(), '0.00') > 0) {
        const updatedPortfolio = await portfolioRepository.releaseReservedCash(
          order.userId,
          order.reservedAmount.toString(),
          session,
        );
        if (updatedPortfolio) {
          await transactionRepository.appendEntry(
            {
              userId: order.userId,
              type: TRANSACTION_TYPES.RELEASE,
              amount: '0.00',
              balanceAfter: updatedPortfolio.cash.toString(),
              reservedAfter: updatedPortfolio.reservedCash.toString(),
              refType: TRANSACTION_REF_TYPES.ORDER,
              refId: order._id,
              description: `Release ${order.reservedAmount.toString()} from ${targetStatus} order`,
            },
            session,
          );
        }
      } else if (order.side === ORDER_SIDES.SELL) {
        await holdingRepository.unlockShares(order.userId, order.symbol, order.quantity, session);
      }
    }

    return transitioned.toJSON();
  }

  return {
    async placeOrder({
      userId,
      role,
      emailVerified,
      allowAfterHoursSimulation = true,
      idempotencyKey,
      input,
      context,
    }) {
      const payloadHash = buildPayloadHash(input);
      const existing = await orderRepository.findByIdempotencyKey(userId, idempotencyKey);
      if (existing) {
        if (existing.idempotencyPayloadHash !== payloadHash) {
          throw new AppError(
            ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
            409,
            'Idempotency-Key was already used with a different order payload',
          );
        }
        if (existing.status === ORDER_STATUSES.REJECTED) {
          throw new AppError(
            existing.rejectReason || ERROR_CODES.VALIDATION_ERROR,
            422,
            'Order was previously rejected',
          );
        }
        return { order: existing.toJSON(), idempotentReplay: true };
      }

      const settings = await loadSettings();
      const now = new Date(nowFn());
      let quoteForAudit = null;

      try {
        const { quote, executionSession } = await validateOrderInputs({
          userId,
          emailVerified,
          allowAfterHoursSimulation,
          input,
          settings,
        });
        quoteForAudit = quote;

        let order;
        if (input.type === ORDER_TYPES.MARKET) {
          order =
            input.side === ORDER_SIDES.BUY
              ? await executeMarketBuy({
                  userId,
                  input,
                  quote,
                  commission: settings.commission,
                  executionSession,
                  idempotencyKey,
                  payloadHash,
                  now,
                })
              : await executeMarketSell({
                  userId,
                  input,
                  quote,
                  commission: settings.commission,
                  executionSession,
                  idempotencyKey,
                  payloadHash,
                  now,
                });
        } else {
          order = await placeLimitOrder({
            userId,
            input,
            quote,
            settings,
            idempotencyKey,
            payloadHash,
            now,
          });
        }

        await notifyOrderChange(userId, order);
        return { order, idempotentReplay: false };
      } catch (err) {
        // Handle concurrent same-idempotencyKey race
        if (err?.code === 11000) {
          const raceExisting = await orderRepository.findByIdempotencyKey(userId, idempotencyKey);
          if (raceExisting) {
            if (raceExisting.idempotencyPayloadHash !== payloadHash) {
              throw new AppError(
                ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
                409,
                'Idempotency-Key was already used with a different order payload',
              );
            }
            return { order: raceExisting.toJSON(), idempotentReplay: true };
          }
        }

        if (err instanceof AppError && REJECTABLE_CODES.has(err.code)) {
          await recordRejectedOrder({
            userId,
            role,
            input,
            err,
            quote: quoteForAudit,
            idempotencyKey,
            payloadHash,
            context,
          });
        }
        throw err;
      }
    },

    async estimateOrder({ userId, input, allowAfterHoursSimulation = true }) {
      const stock = await stockRepository.findBySymbol(input.symbol);
      if (!stock) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, `Stock "${input.symbol}" not found`);
      }

      const [settings, marketStatus, portfolio, holding] = await Promise.all([
        loadSettings(),
        marketDataService.getMarketStatus(),
        portfolioRepository.findByUserId(userId),
        holdingRepository.findByUserAndSymbol(userId, stock.symbol),
      ]);
      const { isSimulatedAfterHours } = resolveExecutionContext(
        marketStatus,
        allowAfterHoursSimulation,
      );
      const quote = await resolveQuoteSafe(stock.symbol, {
        preferSimulated: isSimulatedAfterHours,
      });

      const refPrice = resolveEstimatePrice(input, quote);
      const notional = refPrice ? formatCash(mulPriceQty(refPrice, input.quantity)) : null;
      const estimatedTotal = notional
        ? formatCash(
            input.side === ORDER_SIDES.BUY
              ? addMoney(notional, settings.commission)
              : addMoney(notional, negateMoney(settings.commission)),
          )
        : null;

      const availableCash = portfolio
        ? formatCash(
            addMoney(portfolio.cash.toString(), negateMoney(portfolio.reservedCash.toString())),
          )
        : '0.00';
      const availableShares = holding ? holding.quantity - holding.lockedQuantity : 0;

      const reason = evaluateEstimateReason({
        stock,
        input,
        marketStatus,
        allowAfterHoursSimulation,
        quote,
        estimatedTotal,
        availableCash,
        availableShares,
      });

      return {
        symbol: stock.symbol,
        side: input.side,
        type: input.type,
        quantity: input.quantity,
        estimatedPrice: refPrice,
        notional,
        commission: settings.commission,
        estimatedTotal,
        availableCash,
        availableShares,
        canExecute: reason === null && Boolean(refPrice),
        reason,
        simulationMode: isSimulatedAfterHours,
        marketOpen: Boolean(marketStatus.isOpen),
        priceSnapshot: buildPriceSnapshot(quote, { forceSimulated: isSimulatedAfterHours }) || null,
      };
    },

    async listOrders(userId, query) {
      const { page, limit, skip } = parsePagination(query);
      const { items, total } = await orderRepository.listByUser(userId, {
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

    async getOrder(userId, orderId) {
      const order = await orderRepository.findByIdAndUser(orderId, userId);
      if (!order) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Order not found');
      }
      return order.toJSON();
    },

    async cancelOrder(userId, orderId, role = ACTOR_ROLES.USER, context = {}) {
      const cancelled = await runInTransaction(async (session) => {
        const order = await orderRepository.findByIdAndUser(orderId, userId, session);
        if (!order) {
          throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Order not found');
        }
        const result = await releaseReservationInTx(
          order,
          ORDER_STATUSES.CANCELLED,
          { cancelledAt: new Date(nowFn()) },
          session,
        );
        if (!result) {
          throw new AppError(
            ERROR_CODES.INVALID_STATE_TRANSITION,
            409,
            'Order cannot be cancelled in its current state',
          );
        }
        return result;
      });

      await auditService.record({
        actorId: userId,
        actorRole: role,
        action: AUDIT_ACTIONS.ORDER_CANCELLED,
        targetType: 'Order',
        targetId: orderId,
        requestId: context.requestId,
        ip: context.ip,
        userAgent: context.userAgent,
        hmacSecret: env.HMAC_IP_SECRET,
      });

      await notifyOrderChange(userId, cancelled);
      return cancelled;
    },

    releaseReservationInTx,
  };
}

import { ERROR_CODES } from '../constants/errorCodes.js';
import { ORDER_SIDES, PRICE_SOURCES } from '../constants/orderStatus.js';
import { holdingRepository } from '../repositories/holding.repository.js';
import { portfolioRepository } from '../repositories/portfolio.repository.js';
import { stockRepository } from '../repositories/stock.repository.js';
import { tradeRepository } from '../repositories/trade.repository.js';
import { transactionRepository } from '../repositories/transaction.repository.js';
import { AppError } from '../utils/AppError.js';
import {
  addMoney,
  computeAllocationPercentages,
  computeDailyPnl,
  computeHoldingValuation,
  computePercentage,
  computePortfolioTotals,
  formatCash,
  formatPrice,
  fromDecimal128,
  mulPriceQty,
  subMoney,
  toDecimal,
} from '../utils/money.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const TRADING_SIMULATION_DISCLAIMER =
  'TradeX is an educational paper-trading simulator. All balances, holdings, and P/L values represent simulated positions with no real money.';

const RANGE_WINDOWS_MS = Object.freeze({
  '1D': 24 * 60 * 60 * 1000,
  '1W': 7 * 24 * 60 * 60 * 1000,
  '1M': 30 * 24 * 60 * 60 * 1000,
  '3M': 90 * 24 * 60 * 60 * 1000,
  '6M': 180 * 24 * 60 * 60 * 1000,
  '1Y': 365 * 24 * 60 * 60 * 1000,
});

/**
 * Computes UTC Date corresponding to `00:00:00 America/New_York` for `nowMs`.
 * @param {number} nowMs
 * @returns {Date}
 */
export function getTradingDayStart(nowMs) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(new Date(nowMs)).map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour) % 24;
  const secOfDay = hour * 3600 + Number(parts.minute) * 60 + Number(parts.second);
  const guessMs = Math.floor(nowMs / 1000) * 1000 - secOfDay * 1000;
  const check = Object.fromEntries(
    fmt.formatToParts(new Date(guessMs)).map((p) => [p.type, p.value]),
  );
  const checkHour = Number(check.hour) % 24;
  if (checkHour === 23) return new Date(guessMs + 3600 * 1000);
  if (checkHour === 1) return new Date(guessMs - 3600 * 1000);
  return new Date(guessMs);
}

function normalizeTradeRecord(trade) {
  return {
    symbol: trade.symbol,
    side: trade.side,
    quantity: trade.quantity,
    price: fromDecimal128(trade.price, 4),
    commission: fromDecimal128(trade.commission, 2),
    executedAt: trade.executedAt,
  };
}

function buildFallbackQuote(symbol, holding, nowIso) {
  return {
    symbol,
    price: holding ? fromDecimal128(holding.avgCost, 4) : null,
    previousClose: null,
    asOf: nowIso,
    source: PRICE_SOURCES.STALE,
    isStale: true,
  };
}

async function resolveSymbolQuote(symbol, holding, marketDataService, nowIso) {
  try {
    const quote = await marketDataService.getQuote(symbol);
    return {
      symbol,
      price: formatPrice(quote.price),
      previousClose: quote.previousClose ? formatPrice(quote.previousClose) : null,
      asOf: quote.asOf,
      source: quote.source,
      isStale: Boolean(quote.isStale),
    };
  } catch {
    return buildFallbackQuote(symbol, holding, nowIso);
  }
}

function buildHoldingView(holding, quote, stock) {
  const avgCost = fromDecimal128(holding.avgCost, 4);
  const totalCost = fromDecimal128(holding.totalCost, 4);
  const lastPrice = quote.price;
  const valuation = computeHoldingValuation({
    quantity: holding.quantity,
    totalCost,
    lastPrice,
  });

  const dailyChange =
    quote.previousClose !== null
      ? formatCash(mulPriceQty(subMoney(lastPrice, quote.previousClose), holding.quantity))
      : null;

  return {
    symbol: holding.symbol,
    name: stock.name,
    exchange: stock.exchange || null,
    sector: stock.sector || null,
    quantity: holding.quantity,
    lockedQuantity: holding.lockedQuantity,
    availableQuantity: holding.quantity - holding.lockedQuantity,
    avgCost,
    totalCost,
    lastPrice,
    previousClose: quote.previousClose,
    marketValue: valuation.marketValue,
    unrealizedPnl: valuation.unrealizedPnl,
    unrealizedPnlPct: valuation.unrealizedPnlPct,
    dailyChange,
    priceSource: quote.source,
    isStale: quote.isStale,
    asOf: quote.asOf,
    _exact: {
      totalCost,
      marketValueExact: valuation.marketValueExact,
    },
  };
}

function findCandleCloseAtOrBefore(candles, targetMs) {
  let matched = null;
  for (const c of candles) {
    if (new Date(c.time).getTime() <= targetMs) {
      matched = c.close;
    } else {
      break;
    }
  }
  return matched;
}

function buildSampleTimestamps(startMs, endMs, stepCount = 24) {
  const points = [];
  if (endMs > startMs) {
    const stepMs = Math.max(60_000, Math.floor((endMs - startMs) / stepCount));
    for (let ts = startMs; ts < endMs; ts += stepMs) {
      points.push(ts);
    }
  }
  points.push(endMs);
  return points;
}

function replayPortfolioAtTimestamp({
  tsMs,
  transactions,
  trades,
  historyBySymbol,
  fallbackPriceMap,
}) {
  let cash = '0.00';
  for (const tx of transactions) {
    if (new Date(tx.createdAt).getTime() <= tsMs) {
      cash = fromDecimal128(tx.balanceAfter, 2);
    } else {
      break;
    }
  }

  const qtyBySymbol = new Map();
  for (const t of trades) {
    if (new Date(t.executedAt).getTime() > tsMs) break;
    const prev = qtyBySymbol.get(t.symbol) || 0;
    const delta = t.side === ORDER_SIDES.BUY ? t.quantity : -t.quantity;
    const nextQty = prev + delta;
    if (nextQty > 0) {
      qtyBySymbol.set(t.symbol, nextQty);
    } else {
      qtyBySymbol.delete(t.symbol);
    }
  }

  let equityValue = toDecimal('0.00');
  for (const [sym, qty] of qtyBySymbol.entries()) {
    const price =
      findCandleCloseAtOrBefore(historyBySymbol.get(sym), tsMs) || fallbackPriceMap.get(sym);
    equityValue = equityValue.plus(mulPriceQty(price, qty));
  }

  const cashFormatted = formatCash(cash);
  const marketFormatted = formatCash(equityValue);
  return {
    timestamp: new Date(tsMs).toISOString(),
    cash: cashFormatted,
    marketValue: marketFormatted,
    totalValue: formatCash(addMoney(cashFormatted, marketFormatted)),
  };
}

/**
 * Portfolio valuation, holdings, allocation, performance, and ledger history service
 * (PRD Sections 18.6, 20.9, 20.10, and 25).
 */
export function createPortfolioService({
  marketDataService,
  portfolioRepo = portfolioRepository,
  holdingRepo = holdingRepository,
  stockRepo = stockRepository,
  tradeRepo = tradeRepository,
  transactionRepo = transactionRepository,
  nowFn = () => Date.now(),
}) {
  async function loadPortfolioValuation(userId) {
    const portfolio = await portfolioRepo.findByUserId(userId);
    if (!portfolio) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Portfolio not found');
    }

    const nowMs = nowFn();
    const nowIso = new Date(nowMs).toISOString();
    const dayStart = getTradingDayStart(nowMs);

    const [holdings, todayTradeDocs] = await Promise.all([
      holdingRepo.listByUser(userId),
      tradeRepo.listExecutedBetween(userId, { from: dayStart, to: new Date(nowMs) }),
    ]);

    const todayTrades = todayTradeDocs.map(normalizeTradeRecord);
    const activeSymbols = [
      ...new Set([...holdings.map((h) => h.symbol), ...todayTrades.map((t) => t.symbol)]),
    ];

    const stockDocs = await stockRepo.findBySymbols(activeSymbols);
    const stockMap = new Map(stockDocs.map((s) => [s.symbol, s]));
    const holdingMap = new Map(holdings.map((h) => [h.symbol, h]));

    const quoteEntries = await Promise.all(
      activeSymbols.map(async (sym) => [
        sym,
        await resolveSymbolQuote(sym, holdingMap.get(sym), marketDataService, nowIso),
      ]),
    );
    const quoteMap = new Map(quoteEntries);

    const holdingViews = holdings.map((h) =>
      buildHoldingView(h, quoteMap.get(h.symbol), stockMap.get(h.symbol)),
    );

    const totals = computePortfolioTotals({
      cash: fromDecimal128(portfolio.cash, 2),
      reservedCash: fromDecimal128(portfolio.reservedCash, 2),
      startingCash: fromDecimal128(portfolio.startingCash, 2),
      netAdjustments: fromDecimal128(portfolio.netAdjustments, 2),
      realizedPnl: fromDecimal128(portfolio.realizedPnl, 2),
      holdings: holdingViews.map((h) => h._exact),
    });

    const dailyPositions = activeSymbols.map((sym) => {
      const h = holdingMap.get(sym);
      const q = quoteMap.get(sym);
      return {
        symbol: sym,
        quantity: h ? h.quantity : 0,
        lastPrice: q.price,
        previousClose: q.previousClose,
      };
    });

    const daily = computeDailyPnl({
      positions: dailyPositions,
      todayTrades,
      totalValue: totals.totalValue,
    });

    const priceSources = [...new Set(holdingViews.map((h) => h.priceSource))];
    const isStale = holdingViews.some((h) => h.isStale);

    return {
      portfolio,
      totals,
      daily,
      holdingViews,
      isStale,
      priceSources,
      asOf: nowIso,
    };
  }

  return {
    async getSummary(userId) {
      const { totals, daily, holdingViews, isStale, priceSources, asOf } =
        await loadPortfolioValuation(userId);

      return {
        ...totals,
        dailyPnl: daily.dailyPnl,
        dailyPnlPct: daily.dailyPnlPct,
        dailyPnlReason: daily.reason,
        positionsCount: holdingViews.length,
        isStale,
        priceSources,
        asOf,
        disclaimer: TRADING_SIMULATION_DISCLAIMER,
      };
    },

    async getHoldings(userId) {
      const { totals, holdingViews, isStale, asOf } = await loadPortfolioValuation(userId);

      const slices = computeAllocationPercentages([
        ...holdingViews.map((h) => ({ key: h.symbol, value: h.marketValue })),
        { key: 'CASH', value: totals.cash },
      ]);
      const weightBySymbol = new Map(slices.map((s) => [s.key, s.percentage]));

      const holdings = holdingViews.map(({ _exact, ...item }) => ({
        ...item,
        weightPct: weightBySymbol.get(item.symbol),
      }));

      return {
        holdings,
        summary: {
          invested: totals.invested,
          marketValue: totals.marketValue,
          unrealizedPnl: totals.unrealizedPnl,
          unrealizedPnlPct: totals.unrealizedPnlPct,
          positionsCount: holdings.length,
          isStale,
          asOf,
        },
      };
    },

    async getAllocation(userId) {
      const { totals, holdingViews, isStale, asOf } = await loadPortfolioValuation(userId);

      const rawSlices = [
        ...holdingViews.map((h) => ({
          key: h.symbol,
          symbol: h.symbol,
          name: h.name,
          sector: h.sector || 'Unclassified',
          value: h.marketValue,
        })),
        {
          key: 'CASH',
          symbol: 'CASH',
          name: 'Cash Balance',
          sector: 'Cash',
          value: totals.cash,
        },
      ];

      const computed = computeAllocationPercentages(
        rawSlices.map((s) => ({ key: s.key, value: s.value })),
      );
      const pctByKey = new Map(computed.map((c) => [c.key, c.percentage]));

      return {
        totalValue: totals.totalValue,
        cash: totals.cash,
        marketValue: totals.marketValue,
        isStale,
        asOf,
        slices: rawSlices.map((s) => ({
          symbol: s.symbol,
          name: s.name,
          sector: s.sector,
          value: s.value,
          percentage: pctByKey.get(s.key),
        })),
      };
    },

    async getPerformance(userId, query) {
      const range = query.range;
      const { totals, holdingViews, asOf } = await loadPortfolioValuation(userId);
      const nowMs = nowFn();

      const [transactions, trades] = await Promise.all([
        transactionRepo.findAllForUserAsc(userId),
        tradeRepo.listExecutedBetween(userId, {}),
      ]);

      const windowMs = RANGE_WINDOWS_MS[range];
      const earliestMs = transactions[0] ? new Date(transactions[0].createdAt).getTime() : nowMs;
      const startMs = windowMs ? Math.max(nowMs - windowMs, earliestMs) : earliestMs;

      const allSymbols = [
        ...new Set([...holdingViews.map((h) => h.symbol), ...trades.map((t) => t.symbol)]),
      ];
      const historyRange = range === 'ALL' ? '5Y' : range;
      const historyEntries = await Promise.all(
        allSymbols.map(async (sym) => {
          try {
            const hist = await marketDataService.getHistory(sym, historyRange);
            return [sym, hist.candles];
          } catch {
            return [sym, []];
          }
        }),
      );
      const historyBySymbol = new Map(historyEntries);

      const fallbackPriceMap = new Map();
      for (const t of trades) {
        fallbackPriceMap.set(t.symbol, fromDecimal128(t.price, 4));
      }
      for (const h of holdingViews) {
        fallbackPriceMap.set(h.symbol, h.lastPrice);
      }

      const timestamps = buildSampleTimestamps(startMs, nowMs);
      const points = timestamps.map((tsMs) =>
        replayPortfolioAtTimestamp({
          tsMs,
          transactions,
          trades,
          historyBySymbol,
          fallbackPriceMap,
        }),
      );

      // Anchor final point strictly to live summary valuation
      points[points.length - 1] = {
        timestamp: asOf,
        cash: totals.cash,
        marketValue: totals.marketValue,
        totalValue: totals.totalValue,
      };

      const startValue = points[0].totalValue;
      const change = formatCash(subMoney(totals.totalValue, startValue));
      const changePct = computePercentage(change, startValue);

      return {
        range,
        startValue,
        currentValue: totals.totalValue,
        change,
        changePct,
        points,
        disclaimer: TRADING_SIMULATION_DISCLAIMER,
      };
    },

    async listTransactions(userId, query) {
      const { page, limit, skip } = parsePagination(query);
      const { items, total } = await transactionRepo.listByUser(userId, {
        type: query.type,
        q: query.q,
        from: query.from,
        to: query.to,
        skip,
        limit,
      });

      return {
        transactions: items,
        meta: buildPaginationMeta({ page, limit, total }),
      };
    },

    async listTrades(userId, query) {
      const { page, limit, skip } = parsePagination(query);
      const { items, total } = await tradeRepo.listByUser(userId, {
        symbol: query.symbol,
        side: query.side,
        q: query.q,
        from: query.from,
        to: query.to,
        skip,
        limit,
      });

      return {
        trades: items,
        meta: buildPaginationMeta({ page, limit, total }),
      };
    },
  };
}

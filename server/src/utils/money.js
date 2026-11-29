import Decimal from 'decimal.js';
import mongoose from 'mongoose';

/**
 * Authoritative monetary math module (ADR-002, PRD Sections 17, 20.9, 20.10).
 * - Precision: 28 significant digits, ROUND_HALF_EVEN (banker's rounding).
 * - Cash scale: 2 decimal places ("1234.56").
 * - Price / avgCost / totalCost scale: 4 decimal places ("190.1234").
 * - Plain JS numbers are rejected for monetary values to prevent IEEE-754 float drift.
 */
const MoneyDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_EVEN,
});

export const CASH_SCALE = 2;
export const PRICE_SCALE = 4;
const DECIMAL_STRING_RE = /^[+-]?(?:\d+\.\d+|\d+|\.\d+)$/;

/**
 * Converts a string, Decimal, or Mongoose Decimal128 into a high-precision MoneyDecimal.
 * Rejects plain JS `number` values to prevent accidental floating-point arithmetic.
 * @param {string | Decimal | import('mongoose').Types.Decimal128} value
 * @returns {Decimal}
 */
export function toDecimal(value) {
  if (typeof value === 'number') {
    throw new TypeError('Plain JS numbers are forbidden for money values; pass a decimal string');
  }
  if (value === null || value === undefined) {
    throw new TypeError('Money value cannot be null or undefined');
  }
  if (value instanceof MoneyDecimal || Decimal.isDecimal(value)) {
    const dec = new MoneyDecimal(value.toString());
    if (!dec.isFinite()) throw new RangeError('Money value must be finite');
    return dec;
  }
  if (typeof value === 'object' && value._bsontype === 'Decimal128') {
    return new MoneyDecimal(value.toString());
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!DECIMAL_STRING_RE.test(trimmed)) {
      throw new TypeError(`Invalid decimal money string: "${value}"`);
    }
    return new MoneyDecimal(trimmed);
  }
  throw new TypeError(`Unsupported money value type: ${typeof value}`);
}

/**
 * Validates a whole-share integer quantity.
 * @param {number} qty
 * @param {{ allowZero?: boolean }} [options]
 * @returns {number}
 */
export function assertShareQuantity(qty, { allowZero = false } = {}) {
  if (!Number.isSafeInteger(qty) || (allowZero ? qty < 0 : qty <= 0)) {
    throw new RangeError(
      `Share quantity must be a safe ${allowZero ? 'non-negative' : 'positive'} integer`,
    );
  }
  return qty;
}

/**
 * Rounds a monetary value to 2 decimal places using ROUND_HALF_EVEN.
 * @param {string | Decimal | import('mongoose').Types.Decimal128} value
 * @returns {Decimal}
 */
export function roundCash(value) {
  return toDecimal(value).toDecimalPlaces(CASH_SCALE, Decimal.ROUND_HALF_EVEN);
}

/**
 * Rounds a price or cost-basis value to 4 decimal places using ROUND_HALF_EVEN.
 * @param {string | Decimal | import('mongoose').Types.Decimal128} value
 * @returns {Decimal}
 */
export function roundPrice(value) {
  return toDecimal(value).toDecimalPlaces(PRICE_SCALE, Decimal.ROUND_HALF_EVEN);
}

/**
 * Formats a cash value as a fixed 2-decimal-place string.
 * @param {string | Decimal | import('mongoose').Types.Decimal128} value
 * @returns {string}
 */
export function formatCash(value) {
  return roundCash(value).toFixed(CASH_SCALE);
}

/**
 * Formats a price or avgCost value as a fixed 4-decimal-place string.
 * @param {string | Decimal | import('mongoose').Types.Decimal128} value
 * @returns {string}
 */
export function formatPrice(value) {
  return roundPrice(value).toFixed(PRICE_SCALE);
}

/**
 * Converts a monetary value into Mongoose Decimal128 rounded to the specified scale.
 * @param {string | Decimal | import('mongoose').Types.Decimal128} value
 * @param {2 | 4} [scale=2]
 * @returns {import('mongoose').Types.Decimal128}
 */
export function toDecimal128(value, scale = CASH_SCALE) {
  const rounded =
    scale === PRICE_SCALE
      ? formatPrice(value)
      : toDecimal(value).toDecimalPlaces(scale, Decimal.ROUND_HALF_EVEN).toFixed(scale);
  return mongoose.Types.Decimal128.fromString(rounded);
}

/**
 * Converts a Mongoose Decimal128 (or string/Decimal) to a plain string for API serialization.
 * Returns null if value is null/undefined.
 * @param {import('mongoose').Types.Decimal128 | string | Decimal | null | undefined} value
 * @param {number} [fixedScale]
 * @returns {string | null}
 */
export function fromDecimal128(value, fixedScale) {
  if (value === null || value === undefined) return null;
  const dec = toDecimal(value);
  return fixedScale !== undefined
    ? dec.toDecimalPlaces(fixedScale, Decimal.ROUND_HALF_EVEN).toFixed(fixedScale)
    : dec.toString();
}

/** @returns {Decimal} */
export function addMoney(a, b) {
  return toDecimal(a).plus(toDecimal(b));
}

/** @returns {Decimal} */
export function subMoney(a, b) {
  return toDecimal(a).minus(toDecimal(b));
}

/**
 * Multiplies a price (or per-share monetary amount) by a whole-share integer quantity.
 * @param {string | Decimal | import('mongoose').Types.Decimal128} price
 * @param {number} quantity
 * @returns {Decimal}
 */
export function mulPriceQty(price, quantity) {
  const q = assertShareQuantity(quantity, { allowZero: true });
  return toDecimal(price).times(q);
}

/** @returns {Decimal} */
export function divMoney(a, b) {
  const divisor = toDecimal(b);
  if (divisor.isZero()) {
    throw new RangeError('Division by zero in money calculation');
  }
  return toDecimal(a).div(divisor);
}

/** @returns {Decimal} */
export function negateMoney(a) {
  return toDecimal(a).negated();
}

/** @returns {Decimal} */
export function absMoney(a) {
  return toDecimal(a).abs();
}

/**
 * Compares two monetary values (-1, 0, 1).
 * @returns {-1 | 0 | 1}
 */
export function cmpMoney(a, b) {
  return toDecimal(a).cmp(toDecimal(b));
}

/** @returns {boolean} */
export function isPositiveMoney(a) {
  return toDecimal(a).gt(0);
}

/** @returns {boolean} */
export function isNonNegativeMoney(a) {
  return toDecimal(a).gte(0);
}

/** @returns {boolean} */
export function isZeroMoney(a) {
  return toDecimal(a).isZero();
}

/**
 * Sums an iterable of monetary values exactly.
 * @param {Iterable<string | Decimal | import('mongoose').Types.Decimal128>} values
 * @returns {Decimal}
 */
export function sumMoney(values) {
  let acc = new MoneyDecimal(0);
  for (const val of values) {
    acc = acc.plus(toDecimal(val));
  }
  return acc;
}

/**
 * Computes updated holding cost basis on a BUY execution (PRD 20.9 & 20.10).
 * Commission is capitalized into totalCost and avgCost.
 * @param {{ oldQty: number, oldTotalCost: string | Decimal, fillPrice: string | Decimal, buyQty: number, commission?: string | Decimal }} params
 * @returns {{ newQty: number, notionalExact: Decimal, cashDebit: string, newTotalCost: string, newAvgCost: string }}
 */
export function computeBuyCostBasis({
  oldQty,
  oldTotalCost,
  fillPrice,
  buyQty,
  commission = '0.00',
}) {
  const prevQty = assertShareQuantity(oldQty, { allowZero: true });
  const qty = assertShareQuantity(buyQty);
  const prevCost = toDecimal(oldTotalCost);
  const fee = toDecimal(commission);
  const notionalExact = mulPriceQty(fillPrice, qty);
  const cashDebit = formatCash(notionalExact.plus(fee));
  const updatedTotalCost = roundPrice(prevCost.plus(notionalExact).plus(fee));
  const newQty = prevQty + qty;
  const newAvgCost = formatPrice(updatedTotalCost.div(newQty));

  return {
    newQty,
    notionalExact,
    cashDebit,
    newTotalCost: formatPrice(updatedTotalCost),
    newAvgCost,
  };
}

/**
 * Computes realized P/L and remaining holding cost basis on a SELL execution (PRD 20.9 & 20.10).
 * @param {{ oldQty: number, oldTotalCost: string | Decimal, avgCost: string | Decimal, sellPrice: string | Decimal, sellQty: number, commission?: string | Decimal }} params
 * @returns {{ newQty: number, notionalExact: Decimal, cashCredit: string, realizedPnl: string, newTotalCost: string }}
 */
export function computeSellProceeds({
  oldQty,
  oldTotalCost,
  avgCost,
  sellPrice,
  sellQty,
  commission = '0.00',
}) {
  const prevQty = assertShareQuantity(oldQty);
  const qty = assertShareQuantity(sellQty);
  if (qty > prevQty) {
    throw new RangeError('Cannot sell more shares than currently held');
  }
  const fee = toDecimal(commission);
  const notionalExact = mulPriceQty(sellPrice, qty);
  const cashCredit = formatCash(notionalExact.minus(fee));
  const perShareDiff = subMoney(sellPrice, avgCost);
  const realizedPnl = formatCash(perShareDiff.times(qty).minus(fee));
  const newQty = prevQty - qty;
  const newTotalCost =
    newQty === 0
      ? '0.0000'
      : formatPrice(roundPrice(subMoney(oldTotalCost, mulPriceQty(avgCost, qty))));

  return {
    newQty,
    notionalExact,
    cashCredit,
    realizedPnl,
    newTotalCost,
  };
}

/**
 * Computes portfolio allocation percentages using largest-remainder (Hamilton) rounding
 * so the slices sum cleanly to "100.00" when totalValue > 0 (PRD 20.9).
 * @param {Array<{ key: string, value: string | Decimal }>} slices
 * @returns {Array<{ key: string, value: string, percentage: string }>}
 */
export function computeAllocationPercentages(slices) {
  const parsed = slices.map((slice) => ({
    key: slice.key,
    val: toDecimal(slice.value),
  }));
  const total = sumMoney(parsed.map((s) => s.val));
  if (total.lte(0)) {
    return parsed.map((s) => ({
      key: s.key,
      value: formatCash(s.val),
      percentage: '0.00',
    }));
  }

  const TARGET_BASIS_POINTS = 10000;
  const rows = parsed.map((s, idx) => {
    const exactBp = s.val.div(total).times(TARGET_BASIS_POINTS);
    const flooredBp = exactBp.floor().toNumber();
    const remainder = exactBp.minus(flooredBp);
    return { idx, key: s.key, val: s.val, flooredBp, remainder };
  });

  let remainingBp = TARGET_BASIS_POINTS - rows.reduce((sum, r) => sum + r.flooredBp, 0);
  const sortedByRemainder = [...rows].sort((a, b) => {
    const diff = b.remainder.cmp(a.remainder);
    return diff !== 0 ? diff : a.idx - b.idx;
  });

  for (let i = 0; i < sortedByRemainder.length && remainingBp > 0; i += 1) {
    sortedByRemainder[i].flooredBp += 1;
    remainingBp -= 1;
  }

  return rows.map((r) => ({
    key: r.key,
    value: formatCash(r.val),
    percentage: (r.flooredBp / 100).toFixed(2),
  }));
}

/**
 * Computes a formatted 2-dp percentage `(numerator / denominator) * 100`, returning `"0.00"`
 * when `denominator <= 0`.
 * @param {string | Decimal | import('mongoose').Types.Decimal128} numerator
 * @param {string | Decimal | import('mongoose').Types.Decimal128} denominator
 * @returns {string}
 */
export function computePercentage(numerator, denominator) {
  const denom = toDecimal(denominator);
  if (denom.lte(0)) {
    return '0.00';
  }
  return formatCash(toDecimal(numerator).div(denom).times('100'));
}

/**
 * Computes single-holding market valuation and unrealized P/L (PRD 20.9).
 * @param {{ quantity: number, totalCost: string | Decimal | import('mongoose').Types.Decimal128, lastPrice: string | Decimal | import('mongoose').Types.Decimal128 }} params
 * @returns {{ marketValueExact: Decimal, marketValue: string, unrealizedPnlExact: Decimal, unrealizedPnl: string, unrealizedPnlPct: string }}
 */
export function computeHoldingValuation({ quantity, totalCost, lastPrice }) {
  const qty = assertShareQuantity(quantity, { allowZero: true });
  const cost = toDecimal(totalCost);
  const marketValueExact = mulPriceQty(lastPrice, qty);
  const unrealizedPnlExact = marketValueExact.minus(cost);

  return {
    marketValueExact,
    marketValue: formatCash(marketValueExact),
    unrealizedPnlExact,
    unrealizedPnl: formatCash(unrealizedPnlExact),
    unrealizedPnlPct: computePercentage(unrealizedPnlExact, cost),
  };
}

/**
 * Computes portfolio summary totals from cash balances, adjustments, and holding valuations (PRD 20.9).
 * @param {{
 *   cash: string | Decimal,
 *   reservedCash: string | Decimal,
 *   startingCash: string | Decimal,
 *   netAdjustments?: string | Decimal,
 *   realizedPnl?: string | Decimal,
 *   holdings: Array<{ totalCost: string | Decimal, marketValueExact: Decimal }>
 * }} params
 */
export function computePortfolioTotals({
  cash,
  reservedCash,
  startingCash,
  netAdjustments = '0.00',
  realizedPnl = '0.00',
  holdings = [],
}) {
  const cashDec = toDecimal(cash);
  const reservedDec = toDecimal(reservedCash);
  const availableDec = cashDec.minus(reservedDec);
  const investedExact = holdings.reduce(
    (acc, h) => acc.plus(toDecimal(h.totalCost)),
    new MoneyDecimal(0),
  );
  const marketValueExact = holdings.reduce(
    (acc, h) => acc.plus(toDecimal(h.marketValueExact)),
    new MoneyDecimal(0),
  );
  const totalValueExact = cashDec.plus(marketValueExact);
  const unrealizedExact = marketValueExact.minus(investedExact);
  const capitalBase = toDecimal(startingCash).plus(toDecimal(netAdjustments));
  const totalPnlExact = totalValueExact.minus(capitalBase);

  return {
    cash: formatCash(cashDec),
    availableCash: formatCash(availableDec),
    reservedCash: formatCash(reservedDec),
    invested: formatCash(investedExact),
    marketValue: formatCash(marketValueExact),
    totalValue: formatCash(totalValueExact),
    startingCash: formatCash(startingCash),
    netAdjustments: formatCash(netAdjustments),
    realizedPnl: formatCash(realizedPnl),
    unrealizedPnl: formatCash(unrealizedExact),
    unrealizedPnlPct: computePercentage(unrealizedExact, investedExact),
    totalPnl: formatCash(totalPnlExact),
    totalPnlPct: computePercentage(totalPnlExact, capitalBase),
  };
}

function accumulateDailySymbolTrades(todayTrades) {
  const bySymbol = new Map();
  for (const trade of todayTrades) {
    const sym = String(trade.symbol).toUpperCase();
    if (!bySymbol.has(sym)) {
      bySymbol.set(sym, { boughtQty: 0, soldQty: 0, buys: [], sells: [] });
    }
    const bucket = bySymbol.get(sym);
    if (trade.side === 'BUY') {
      bucket.boughtQty += trade.quantity;
      bucket.buys.push(trade);
    } else {
      bucket.soldQty += trade.quantity;
      bucket.sells.push(trade);
    }
  }
  return bySymbol;
}

function computeRoundTripIntradayPnl(buys, sells) {
  let proceeds = new MoneyDecimal(0);
  let cost = new MoneyDecimal(0);
  for (const t of sells) {
    proceeds = proceeds
      .plus(mulPriceQty(t.price, t.quantity))
      .minus(toDecimal(t.commission || '0'));
  }
  for (const t of buys) {
    cost = cost.plus(mulPriceQty(t.price, t.quantity)).plus(toDecimal(t.commission || '0'));
  }
  return proceeds.minus(cost);
}

function computeTradeLegAdjustment(trades, lastDec, addCommission) {
  let acc = new MoneyDecimal(0);
  for (const t of trades) {
    const diff = lastDec.minus(toDecimal(t.price)).times(t.quantity);
    const fee = toDecimal(t.commission || '0');
    acc = addCommission ? acc.plus(diff).plus(fee) : acc.plus(diff).minus(fee);
  }
  return acc;
}

function isMissingPrice(value) {
  return value === null || value === undefined;
}

function computeSymbolDailyPnl(pos, tradeStats) {
  const qtyCurrent = pos?.quantity ?? 0;
  const qtyPriorClose = qtyCurrent - tradeStats.boughtQty + tradeStats.soldQty;

  if (qtyCurrent === 0 && qtyPriorClose === 0) {
    return computeRoundTripIntradayPnl(tradeStats.buys, tradeStats.sells);
  }

  if (isMissingPrice(pos?.lastPrice) || isMissingPrice(pos?.previousClose)) {
    return null;
  }

  const lastDec = toDecimal(pos.lastPrice);
  const prevDec = toDecimal(pos.previousClose);
  const priorCloseMove = lastDec.minus(prevDec).times(qtyPriorClose);
  const buysMove = computeTradeLegAdjustment(tradeStats.buys, lastDec, false);
  const sellsMove = computeTradeLegAdjustment(tradeStats.sells, lastDec, true);
  return priorCloseMove.plus(buysMove).minus(sellsMove);
}

/**
 * Computes exact daily P/L across prior-close positions and intraday trades (PRD 20.9).
 * Returns `{ dailyPnl: null, dailyPnlPct: null, reason }` if `previousClose` or `lastPrice`
 * is missing for any active/prior-close symbol.
 * @param {{
 *   positions: Array<{ symbol: string, quantity: number, lastPrice?: string | null, previousClose?: string | null }>,
 *   todayTrades?: Array<{ symbol: string, side: 'BUY' | 'SELL', quantity: number, price: string, commission?: string }>,
 *   totalValue: string | Decimal
 * }} params
 * @returns {{ dailyPnl: string | null, dailyPnlPct: string | null, reason: string | null }}
 */
export function computeDailyPnl({ positions = [], todayTrades = [], totalValue }) {
  const posMap = new Map(positions.map((p) => [String(p.symbol).toUpperCase(), p]));
  const tradesMap = accumulateDailySymbolTrades(todayTrades);
  const allSymbols = new Set([...posMap.keys(), ...tradesMap.keys()]);

  let totalDailyPnl = new MoneyDecimal(0);
  const emptyStats = { boughtQty: 0, soldQty: 0, buys: [], sells: [] };

  for (const sym of allSymbols) {
    const symPnl = computeSymbolDailyPnl(posMap.get(sym), tradesMap.get(sym) || emptyStats);
    if (symPnl === null) {
      return {
        dailyPnl: null,
        dailyPnlPct: null,
        reason: 'Previous close price unavailable for one or more positions',
      };
    }
    totalDailyPnl = totalDailyPnl.plus(symPnl);
  }

  const dailyPnlStr = formatCash(totalDailyPnl);
  const baseline = toDecimal(totalValue).minus(totalDailyPnl);
  return {
    dailyPnl: dailyPnlStr,
    dailyPnlPct: computePercentage(totalDailyPnl, baseline),
    reason: null,
  };
}

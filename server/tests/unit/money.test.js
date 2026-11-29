import mongoose from 'mongoose';
import {
  absMoney,
  addMoney,
  assertShareQuantity,
  cmpMoney,
  computeAllocationPercentages,
  computeBuyCostBasis,
  computeDailyPnl,
  computeHoldingValuation,
  computePercentage,
  computePortfolioTotals,
  computeSellProceeds,
  divMoney,
  formatCash,
  formatPrice,
  fromDecimal128,
  isNonNegativeMoney,
  isPositiveMoney,
  isZeroMoney,
  mulPriceQty,
  negateMoney,
  roundCash,
  roundPrice,
  subMoney,
  sumMoney,
  toDecimal,
  toDecimal128,
} from '../../src/utils/money.js';

describe('utils/money.js (TR-MONEY & ADR-002)', () => {
  test('rejects plain JS numbers, null, undefined, objects, and invalid strings', () => {
    expect(() => toDecimal(0.1)).toThrow(TypeError);
    expect(() => toDecimal(100)).toThrow(TypeError);
    expect(() => toDecimal(Number.NaN)).toThrow(TypeError);
    expect(() => toDecimal(null)).toThrow(TypeError);
    expect(() => toDecimal(undefined)).toThrow(TypeError);
    expect(() => toDecimal({})).toThrow(TypeError);
    expect(() => toDecimal('')).toThrow(TypeError);
    expect(() => toDecimal('12.34.56')).toThrow(TypeError);
    expect(() => toDecimal('abc')).toThrow(TypeError);
  });

  test('solves floating-point edge cases exactly (0.1 + 0.2)', () => {
    expect(formatCash(addMoney('0.1', '0.2'))).toBe('0.30');
    expect(formatCash(subMoney('1000.00', '999.99'))).toBe('0.01');
    expect(formatPrice(addMoney('19.9999', '0.0001'))).toBe('20.0000');
  });

  test('applies ROUND_HALF_EVEN (banker rounding) at 2dp cash and 4dp price boundaries', () => {
    expect(roundCash('10.005').toFixed(2)).toBe('10.00');
    expect(roundCash('10.015').toFixed(2)).toBe('10.02');
    expect(roundCash('10.025').toFixed(2)).toBe('10.02');
    expect(roundCash('10.035').toFixed(2)).toBe('10.04');

    expect(roundPrice('1.00005').toFixed(4)).toBe('1.0000');
    expect(roundPrice('1.00015').toFixed(4)).toBe('1.0002');
  });

  test('validates whole-share integer quantities strictly', () => {
    expect(assertShareQuantity(1)).toBe(1);
    expect(assertShareQuantity(0, { allowZero: true })).toBe(0);
    expect(() => assertShareQuantity(0)).toThrow(RangeError);
    expect(() => assertShareQuantity(-5)).toThrow(RangeError);
    expect(() => assertShareQuantity(1.5)).toThrow(RangeError);
    expect(() => assertShareQuantity('10')).toThrow(RangeError);
  });

  test('converts to and from Mongoose Decimal128 cleanly', () => {
    const d128Cash = toDecimal128('1234.567', 2);
    expect(d128Cash).toBeInstanceOf(mongoose.Types.Decimal128);
    expect(fromDecimal128(d128Cash, 2)).toBe('1234.57');

    const d128Price = toDecimal128('190.12345', 4);
    expect(fromDecimal128(d128Price, 4)).toBe('190.1234');
    expect(fromDecimal128(d128Price)).toBe('190.1234');
    expect(fromDecimal128(null)).toBeNull();
    expect(fromDecimal128(undefined)).toBeNull();
  });

  test('supports arithmetic, comparison, negation, abs, division, and sum helpers', () => {
    expect(mulPriceQty('10.1234', 3).toString()).toBe('30.3702');
    expect(divMoney('100.00', '4').toFixed(2)).toBe('25.00');
    expect(() => divMoney('10.00', '0')).toThrow(RangeError);
    expect(negateMoney('50.25').toFixed(2)).toBe('-50.25');
    expect(absMoney('-50.25').toFixed(2)).toBe('50.25');
    expect(cmpMoney('10.00', '10.0')).toBe(0);
    expect(cmpMoney('10.01', '10.00')).toBe(1);
    expect(cmpMoney('9.99', '10.00')).toBe(-1);
    expect(isPositiveMoney('0.01')).toBe(true);
    expect(isPositiveMoney('0.00')).toBe(false);
    expect(isNonNegativeMoney('0.00')).toBe(true);
    expect(isNonNegativeMoney('-0.01')).toBe(false);
    expect(isZeroMoney('0.0000')).toBe(true);
    expect(formatCash(sumMoney(['10.10', '20.20', '-5.05']))).toBe('25.25');
    expect(formatCash(toDecimal(roundCash('12.34')))).toBe('12.34');
  });

  test('matches PRD Section 20.10 Scenario 1 & 2 exact fixtures', () => {
    const buy1 = computeBuyCostBasis({
      oldQty: 0,
      oldTotalCost: '0.0000',
      fillPrice: '190.1234',
      buyQty: 10,
      commission: '0.00',
    });
    expect(buy1.newQty).toBe(10);
    expect(buy1.cashDebit).toBe('1901.23');
    expect(buy1.newTotalCost).toBe('1901.2340');
    expect(buy1.newAvgCost).toBe('190.1234');

    const buy2 = computeBuyCostBasis({
      oldQty: buy1.newQty,
      oldTotalCost: buy1.newTotalCost,
      fillPrice: '200.0000',
      buyQty: 10,
      commission: '0.00',
    });
    expect(buy2.newQty).toBe(20);
    expect(buy2.cashDebit).toBe('2000.00');
    expect(buy2.newTotalCost).toBe('3901.2340');
    expect(buy2.newAvgCost).toBe('195.0617');

    const sell1 = computeSellProceeds({
      oldQty: buy2.newQty,
      oldTotalCost: buy2.newTotalCost,
      avgCost: buy2.newAvgCost,
      sellPrice: '210.0000',
      sellQty: 5,
      commission: '0.00',
    });
    expect(sell1.newQty).toBe(15);
    expect(sell1.cashCredit).toBe('1050.00');
    expect(sell1.realizedPnl).toBe('74.69');
    expect(sell1.newTotalCost).toBe('2925.9255');

    const sellAll = computeSellProceeds({
      oldQty: 5,
      oldTotalCost: '500.0000',
      avgCost: '100.0000',
      sellPrice: '110.0000',
      sellQty: 5,
    });
    expect(sellAll.newQty).toBe(0);
    expect(sellAll.newTotalCost).toBe('0.0000');

    expect(() =>
      computeSellProceeds({
        oldQty: 5,
        oldTotalCost: '500.0000',
        avgCost: '100.0000',
        sellPrice: '110.0000',
        sellQty: 6,
      }),
    ).toThrow(RangeError);
  });

  test('computes allocation percentages summing to exactly 100.00', () => {
    const equalThree = computeAllocationPercentages([
      { key: 'AAPL', value: '100.00' },
      { key: 'MSFT', value: '100.00' },
      { key: 'CASH', value: '100.00' },
    ]);
    const totalPct = sumMoney(equalThree.map((s) => s.percentage));
    expect(formatCash(totalPct)).toBe('100.00');
    expect(equalThree[0].percentage).toBe('33.34');
    expect(equalThree[1].percentage).toBe('33.33');
    expect(equalThree[2].percentage).toBe('33.33');

    const zeroTotal = computeAllocationPercentages([{ key: 'CASH', value: '0.00' }]);
    expect(zeroTotal[0].percentage).toBe('0.00');
  });

  test('computes percentages, holding valuations, and portfolio totals with adjustments neutralized', () => {
    expect(computePercentage('25.00', '200.00')).toBe('12.50');
    expect(computePercentage('25.00', '0.00')).toBe('0.00');

    const hv = computeHoldingValuation({
      quantity: 15,
      totalCost: '2925.9255',
      lastPrice: '215.0000',
    });
    expect(hv.marketValue).toBe('3225.00');
    expect(hv.unrealizedPnl).toBe('299.07');
    expect(hv.unrealizedPnlPct).toBe('10.22');

    const totals = computePortfolioTotals({
      cash: '104222.54',
      reservedCash: '5000.00',
      startingCash: '100000.00',
      netAdjustments: '2500.00',
      realizedPnl: '74.69',
      holdings: [{ totalCost: '2925.9255', marketValueExact: hv.marketValueExact }],
    });
    expect(totals.availableCash).toBe('99222.54');
    expect(totals.invested).toBe('2925.93');
    expect(totals.marketValue).toBe('3225.00');
    expect(totals.totalValue).toBe('107447.54');
    // totalPnl = 107447.54 - (100000 + 2500) = 4947.54 (admin credit excluded from profit)
    expect(totals.totalPnl).toBe('4947.54');
    expect(totals.totalPnlPct).toBe('4.83');

    const minimalTotals = computePortfolioTotals({
      cash: '1000.00',
      reservedCash: '0.00',
      startingCash: '1000.00',
    });
    expect(minimalTotals.netAdjustments).toBe('0.00');
    expect(minimalTotals.realizedPnl).toBe('0.00');
    expect(minimalTotals.marketValue).toBe('0.00');
  });

  test('computes daily P/L across prior-close holdings, intraday buys/sells, round-trips, and missing previousClose', () => {
    // Empty portfolio with defaults
    expect(computeDailyPnl({ totalValue: '100000.00' })).toEqual({
      dailyPnl: '0.00',
      dailyPnlPct: '0.00',
      reason: null,
    });

    // Held 10 @ prevClose=100, sold 4 @ 105, bought 2 @ 103, ended with qty=8 @ lastPrice=104 (omitted commission defaults)
    // Prior gain: 10*(104-100)=40; buy gain: 2*(104-103)=2; sell adjust: -4*(104-105)=+4 => 46.00
    const mixed = computeDailyPnl({
      positions: [
        { symbol: 'AAPL', quantity: 8, lastPrice: '104.0000', previousClose: '100.0000' },
      ],
      todayTrades: [
        { symbol: 'AAPL', side: 'SELL', quantity: 4, price: '105.0000' },
        { symbol: 'AAPL', side: 'BUY', quantity: 2, price: '103.0000' },
      ],
      totalValue: '100046.00',
    });
    expect(mixed).toEqual({
      dailyPnl: '46.00',
      dailyPnlPct: '0.05',
      reason: null,
    });

    // Pure intraday round-trip without needing previousClose (omitted commission defaults)
    const roundTrip = computeDailyPnl({
      positions: [],
      todayTrades: [
        { symbol: 'MSFT', side: 'BUY', quantity: 5, price: '100.0000' },
        { symbol: 'MSFT', side: 'SELL', quantity: 5, price: '104.0000' },
      ],
      totalValue: '100020.00',
    });
    expect(roundTrip).toEqual({
      dailyPnl: '20.00',
      dailyPnlPct: '0.02',
      reason: null,
    });

    // Missing previousClose or missing lastPrice on open position returns null + reason
    const missingPrev = computeDailyPnl({
      positions: [{ symbol: 'NVDA', quantity: 5, lastPrice: '130.0000', previousClose: null }],
      todayTrades: [],
      totalValue: '100000.00',
    });
    expect(missingPrev.dailyPnl).toBeNull();
    expect(missingPrev.dailyPnlPct).toBeNull();
    expect(missingPrev.reason).toContain('Previous close');

    const missingLast = computeDailyPnl({
      positions: [{ symbol: 'NVDA', quantity: 5, lastPrice: null, previousClose: '125.0000' }],
      todayTrades: [],
      totalValue: '100000.00',
    });
    expect(missingLast.dailyPnl).toBeNull();
  });
});

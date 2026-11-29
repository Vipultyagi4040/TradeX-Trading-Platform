import mongoose from 'mongoose';
import { Portfolio } from '../models/index.js';
import { toDecimal128 } from '../utils/money.js';

export const portfolioRepository = {
  async findByUserId(userId, session) {
    const query = Portfolio.findOne({ userId });
    if (session) query.session(session);
    return query;
  },

  /**
   * Atomically debits available cash (`cash - reservedCash >= debit`) inside a transaction.
   * Returns updated portfolio or `null` if funds are insufficient.
   */
  async debitAvailableCashAtomically(userId, debitStr, session) {
    const debitDec = toDecimal128(debitStr, 2);
    const negDebitDec = toDecimal128(`-${debitStr}`, 2);

    return Portfolio.findOneAndUpdate(
      {
        userId,
        $expr: mongoose.trusted({
          $gte: [{ $subtract: ['$cash', '$reservedCash'] }, debitDec],
        }),
      },
      { $inc: { cash: negDebitDec, version: 1 } },
      { new: true, session },
    );
  },

  /**
   * Atomically reserves available cash (`cash - reservedCash >= reserve`) for a BUY LIMIT order.
   */
  async reserveCashAtomically(userId, reserveStr, session) {
    const reserveDec = toDecimal128(reserveStr, 2);

    return Portfolio.findOneAndUpdate(
      {
        userId,
        $expr: mongoose.trusted({
          $gte: [{ $subtract: ['$cash', '$reservedCash'] }, reserveDec],
        }),
      },
      { $inc: { reservedCash: reserveDec, version: 1 } },
      { new: true, session },
    );
  },

  /**
   * Releases reserved cash when a BUY LIMIT order is cancelled or expired.
   */
  async releaseReservedCash(userId, releaseStr, session) {
    const releaseDec = toDecimal128(releaseStr, 2);
    const negReleaseDec = toDecimal128(`-${releaseStr}`, 2);

    return Portfolio.findOneAndUpdate(
      {
        userId,
        reservedCash: mongoose.trusted({ $gte: releaseDec }),
      },
      { $inc: { reservedCash: negReleaseDec, version: 1 } },
      { new: true, session },
    );
  },

  /**
   * Settles an OPEN BUY LIMIT order fill: debits cash by `cashDebitStr` and releases `reservedStr`.
   */
  async settleBuyLimitFill(userId, { cashDebitStr, reservedStr }, session) {
    const debitDec = toDecimal128(cashDebitStr, 2);
    const negDebitDec = toDecimal128(`-${cashDebitStr}`, 2);
    const reserveDec = toDecimal128(reservedStr, 2);
    const negReserveDec = toDecimal128(`-${reservedStr}`, 2);

    return Portfolio.findOneAndUpdate(
      {
        userId,
        cash: mongoose.trusted({ $gte: debitDec }),
        reservedCash: mongoose.trusted({ $gte: reserveDec }),
      },
      { $inc: { cash: negDebitDec, reservedCash: negReserveDec, version: 1 } },
      { new: true, session },
    );
  },

  /**
   * Credits cash proceeds and realized P/L from a SELL execution.
   */
  async creditSellProceeds(userId, { cashCreditStr, realizedPnlStr }, session) {
    return Portfolio.findOneAndUpdate(
      { userId },
      {
        $inc: {
          cash: toDecimal128(cashCreditStr, 2),
          realizedPnl: toDecimal128(realizedPnlStr, 2),
          version: 1,
        },
      },
      { new: true, session },
    );
  },

  /**
   * Atomically applies an admin virtual balance adjustment (`cash + delta >= reservedCash`).
   */
  async adjustCashAtomically(userId, deltaStr, session) {
    const deltaDec = toDecimal128(deltaStr, 2);
    return Portfolio.findOneAndUpdate(
      {
        userId,
        $expr: mongoose.trusted({
          $gte: [{ $add: ['$cash', deltaDec] }, '$reservedCash'],
        }),
      },
      {
        $inc: {
          cash: deltaDec,
          netAdjustments: deltaDec,
          version: 1,
        },
      },
      { new: true, session },
    );
  },
};

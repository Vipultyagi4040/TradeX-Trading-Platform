import mongoose from 'mongoose';
import { Holding } from '../models/index.js';
import { toDecimal128 } from '../utils/money.js';

export const holdingRepository = {
  async findByUserAndSymbol(userId, symbol, session) {
    const query = Holding.findOne({ userId, symbol: symbol.toUpperCase() });
    if (session) query.session(session);
    return query;
  },

  async listByUser(userId) {
    return Holding.find({ userId }).sort({ symbol: 1 }).lean();
  },

  async upsertHoldingCost(userId, symbol, { quantity, avgCost, totalCost }, session) {
    return Holding.findOneAndUpdate(
      { userId, symbol: symbol.toUpperCase() },
      {
        $set: {
          quantity,
          avgCost: toDecimal128(avgCost, 4),
          totalCost: toDecimal128(totalCost, 4),
        },
        $setOnInsert: {
          userId,
          symbol: symbol.toUpperCase(),
          lockedQuantity: 0,
        },
      },
      { upsert: true, new: true, session },
    );
  },

  /**
   * Atomically locks available shares (`quantity - lockedQuantity >= qty`) for a SELL LIMIT order.
   */
  async lockSharesAtomically(userId, symbol, qty, session) {
    return Holding.findOneAndUpdate(
      {
        userId,
        symbol: symbol.toUpperCase(),
        $expr: mongoose.trusted({
          $gte: [{ $subtract: ['$quantity', '$lockedQuantity'] }, qty],
        }),
      },
      { $inc: { lockedQuantity: qty } },
      { new: true, session },
    );
  },

  /**
   * Unlocks shares when a SELL LIMIT order is cancelled or expired.
   */
  async unlockShares(userId, symbol, qty, session) {
    return Holding.findOneAndUpdate(
      {
        userId,
        symbol: symbol.toUpperCase(),
        lockedQuantity: mongoose.trusted({ $gte: qty }),
      },
      { $inc: { lockedQuantity: -qty } },
      { new: true, session },
    );
  },

  /**
   * Atomically decrements available shares for a MARKET SELL order (`quantity - lockedQuantity >= qty`).
   */
  async consumeAvailableSharesAtomically(userId, symbol, qty, session) {
    return Holding.findOneAndUpdate(
      {
        userId,
        symbol: symbol.toUpperCase(),
        $expr: mongoose.trusted({
          $gte: [{ $subtract: ['$quantity', '$lockedQuantity'] }, qty],
        }),
      },
      { $inc: { quantity: -qty } },
      { new: false, session },
    );
  },

  /**
   * Atomically consumes both `quantity` and `lockedQuantity` when a SELL LIMIT order executes.
   */
  async consumeLockedSharesAtomically(userId, symbol, qty, session) {
    return Holding.findOneAndUpdate(
      {
        userId,
        symbol: symbol.toUpperCase(),
        quantity: mongoose.trusted({ $gte: qty }),
        lockedQuantity: mongoose.trusted({ $gte: qty }),
      },
      { $inc: { quantity: -qty, lockedQuantity: -qty } },
      { new: false, session },
    );
  },

  async updateTotalsOrDelete(holdingId, { newQty, newTotalCost }, session) {
    if (newQty <= 0) {
      return Holding.deleteOne({ _id: holdingId }, { session });
    }
    return Holding.updateOne(
      { _id: holdingId },
      { $set: { totalCost: toDecimal128(newTotalCost, 4) } },
      { session },
    );
  },
};

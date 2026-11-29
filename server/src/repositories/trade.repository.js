import mongoose from 'mongoose';
import { Trade } from '../models/index.js';
import { escapeRegex } from '../utils/pagination.js';

export const tradeRepository = {
  async create(doc, session) {
    const [trade] = await Trade.create([doc], session ? { session } : {});
    return trade;
  },

  async listByUser(userId, { symbol, side, q, from, to, skip = 0, limit = 20 } = {}) {
    const filter = { userId };
    if (symbol) filter.symbol = symbol.toUpperCase();
    if (side) filter.side = side;
    if (q) {
      const safe = escapeRegex(q);
      // eslint-disable-next-line security/detect-non-literal-regexp -- `safe` is escaped via escapeRegex()
      const regex = new RegExp(safe, 'i');
      filter.$or = [{ symbol: regex }, { side: regex }];
    }
    if (from || to) {
      const range = {};
      if (from) range.$gte = new Date(from);
      if (to) range.$lte = new Date(to);
      filter.executedAt = mongoose.trusted(range);
    }

    const [items, total] = await Promise.all([
      Trade.find(filter).sort({ executedAt: -1 }).skip(skip).limit(limit),
      Trade.countDocuments(filter),
    ]);
    return { items: items.map((d) => d.toJSON()), total };
  },

  async listExecutedBetween(userId, { from, to } = {}) {
    const filter = { userId };
    if (from || to) {
      const range = {};
      if (from) range.$gte = new Date(from);
      if (to) range.$lte = new Date(to);
      filter.executedAt = mongoose.trusted(range);
    }
    return Trade.find(filter).sort({ executedAt: 1 }).lean();
  },
};

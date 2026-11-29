import { Watchlist } from '../models/index.js';

export const watchlistRepository = {
  async listByUser(userId) {
    return Watchlist.find({ userId }).sort({ addedAt: -1 }).lean();
  },

  async findOneByUserAndSymbol(userId, symbol) {
    return Watchlist.findOne({ userId, symbol: symbol.toUpperCase() }).lean();
  },

  async countByUser(userId) {
    return Watchlist.countDocuments({ userId });
  },

  async createEntry({ userId, symbol }) {
    const doc = await Watchlist.create({
      userId,
      symbol: symbol.toUpperCase(),
      addedAt: new Date(),
    });
    return doc.toJSON();
  },

  async deleteByUserAndSymbol(userId, symbol) {
    return Watchlist.deleteOne({ userId, symbol: symbol.toUpperCase() });
  },
};

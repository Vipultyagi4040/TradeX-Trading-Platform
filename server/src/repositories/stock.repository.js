import mongoose from 'mongoose';
import { Setting, Stock } from '../models/index.js';
import { escapeRegex } from '../utils/pagination.js';

const SORT_ALLOWLIST = new Set([
  'symbol',
  '-symbol',
  'name',
  '-name',
  'lastQuote.changePercent',
  '-lastQuote.changePercent',
  'lastQuote.price',
  '-lastQuote.price',
]);

export const stockRepository = {
  async list({ q, sector, exchange, sort = 'symbol', skip = 0, limit = 20 }) {
    const filter = { isActive: true };
    if (sector) {
      filter.sector = sector;
    }
    if (exchange) {
      filter.exchange = exchange.toUpperCase();
    }
    if (q) {
      const safe = escapeRegex(q);
      // eslint-disable-next-line security/detect-non-literal-regexp -- `safe` is escaped by escapeRegex()
      const regex = new RegExp(safe, 'i');
      filter.$or = [{ symbol: regex }, { name: regex }];
    }

    const safeSort = SORT_ALLOWLIST.has(sort) ? sort : 'symbol';

    const [items, total] = await Promise.all([
      Stock.find(filter).sort(safeSort).skip(skip).limit(limit).lean(),
      Stock.countDocuments(filter),
    ]);
    return { items, total };
  },

  async findBySymbol(symbol) {
    return Stock.findOne({ symbol: symbol.toUpperCase(), isActive: true }).lean();
  },

  async findBySymbols(symbols) {
    if (!symbols || symbols.length === 0) return [];
    const upper = [...new Set(symbols.map((s) => s.toUpperCase()))];
    return Stock.find({ symbol: mongoose.trusted({ $in: upper }) }).lean();
  },

  async listAllActiveTradable() {
    return Stock.find({ isActive: true, isTradable: true }).sort('symbol').lean();
  },

  async updateLastQuote(symbol, quote) {
    return Stock.updateOne(
      { symbol: symbol.toUpperCase() },
      {
        $set: {
          lastQuote: {
            price: quote.price,
            change: quote.change,
            changePercent: quote.changePercent,
            previousClose: quote.previousClose,
            volume: quote.volume,
            marketCap: quote.marketCap,
            asOf: new Date(quote.asOf),
            source: quote.source,
          },
        },
      },
    );
  },

  async getMarketHoursOverride() {
    const setting = await Setting.findOne({ key: 'marketHoursOverride' }).lean();
    return setting?.value || 'default';
  },

  async getSimulationMode(defaultValue = false) {
    const setting = await Setting.findOne({ key: 'paperTradingSimulationMode' }).lean();
    return typeof setting?.value === 'boolean' ? setting.value : Boolean(defaultValue);
  },

  async getMarketSessionSettings(defaultSimulationMode = false) {
    const docs = await Setting.find({
      key: mongoose.trusted({ $in: ['marketHoursOverride', 'paperTradingSimulationMode'] }),
    }).lean();
    const map = new Map(docs.map((d) => [d.key, d.value]));
    const override = map.get('marketHoursOverride') || 'default';
    const simRaw = map.get('paperTradingSimulationMode');
    return {
      override,
      simulationMode: typeof simRaw === 'boolean' ? simRaw : Boolean(defaultSimulationMode),
    };
  },

  async findAnyBySymbol(symbol, session) {
    const query = Stock.findOne({ symbol: symbol.toUpperCase() });
    if (session) query.session(session);
    return query;
  },

  async listAdmin({ q, sector, isActive, isTradable, skip = 0, limit = 20 } = {}) {
    const filter = {};
    if (sector) filter.sector = sector;
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (isTradable !== undefined) filter.isTradable = isTradable === 'true';
    if (q) {
      const safe = escapeRegex(q);
      // eslint-disable-next-line security/detect-non-literal-regexp -- `safe` is escaped via escapeRegex()
      const regex = new RegExp(safe, 'i');
      filter.$or = [{ symbol: regex }, { name: regex }];
    }

    const [items, total] = await Promise.all([
      Stock.find(filter).sort({ symbol: 1 }).skip(skip).limit(limit),
      Stock.countDocuments(filter),
    ]);
    return { items: items.map((d) => d.toJSON()), total };
  },

  async createStock(data) {
    return Stock.create(data);
  },

  async updateStock(symbol, updates, session) {
    return Stock.findOneAndUpdate(
      { symbol: symbol.toUpperCase() },
      { $set: updates },
      { new: true, runValidators: true, ...(session ? { session } : {}) },
    );
  },
};

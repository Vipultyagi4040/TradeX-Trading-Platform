import mongoose from 'mongoose';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { Stock } from '../models/index.js';
import { stockRepository } from '../repositories/stock.repository.js';
import { watchlistRepository } from '../repositories/watchlist.repository.js';
import { AppError } from '../utils/AppError.js';

export const MAX_WATCHLIST_SYMBOLS = 100;

export function createWatchlistService({
  marketDataService,
  watchlistRepo = watchlistRepository,
  stockRepo = stockRepository,
}) {
  return {
    async list(userId) {
      const entries = await watchlistRepo.listByUser(userId);
      if (entries.length === 0) {
        return [];
      }

      const symbols = entries.map((e) => e.symbol);
      const stockDocs = await Stock.find({
        symbol: mongoose.trusted({ $in: symbols }),
        isActive: true,
      }).lean();
      const stockMap = new Map(stockDocs.map((s) => [s.symbol, s]));

      const enriched = await Promise.all(
        entries.map(async (entry) => {
          const stock = stockMap.get(entry.symbol);
          let quote = null;
          try {
            quote = await marketDataService.getQuote(entry.symbol);
          } catch {
            quote = null;
          }
          return {
            symbol: entry.symbol,
            name: stock?.name || entry.symbol,
            exchange: stock?.exchange || null,
            sector: stock?.sector || null,
            isTradable: stock?.isTradable ?? false,
            addedAt: entry.addedAt,
            quote,
          };
        }),
      );

      return enriched;
    },

    async add(userId, symbol) {
      const upper = symbol.toUpperCase();
      const stock = await stockRepo.findBySymbol(upper);
      if (!stock) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, `Stock "${upper}" not found`);
      }

      const existing = await watchlistRepo.findOneByUserAndSymbol(userId, upper);
      if (existing) {
        return {
          created: false,
          item: {
            symbol: existing.symbol,
            name: stock.name,
            exchange: stock.exchange || null,
            sector: stock.sector || null,
            isTradable: stock.isTradable,
            addedAt: existing.addedAt,
          },
        };
      }

      const currentCount = await watchlistRepo.countByUser(userId);
      if (currentCount >= MAX_WATCHLIST_SYMBOLS) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          422,
          `Watchlist cannot exceed ${MAX_WATCHLIST_SYMBOLS} symbols`,
        );
      }

      try {
        const entry = await watchlistRepo.createEntry({ userId, symbol: upper });
        return {
          created: true,
          item: {
            symbol: entry.symbol,
            name: stock.name,
            exchange: stock.exchange || null,
            sector: stock.sector || null,
            isTradable: stock.isTradable,
            addedAt: entry.addedAt,
          },
        };
      } catch (err) {
        // Handle concurrent duplicate add cleanly & idempotently
        if (err?.code === 11000) {
          const raceExisting = await watchlistRepo.findOneByUserAndSymbol(userId, upper);
          return {
            created: false,
            item: {
              symbol: upper,
              name: stock.name,
              sector: stock.sector || null,
              isTradable: stock.isTradable,
              addedAt: raceExisting?.addedAt || new Date(),
            },
          };
        }
        throw err;
      }
    },

    async remove(userId, symbol) {
      await watchlistRepo.deleteByUserAndSymbol(userId, symbol.toUpperCase());
    },
  };
}

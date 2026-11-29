import mongoose from 'mongoose';
import { configureSchemaSerialization } from './helpers.js';

const watchlistSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: [/^[A-Z.-]{1,10}$/, 'Invalid symbol'],
    },
    addedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false, strict: true },
);

watchlistSchema.index({ userId: 1, symbol: 1 }, { unique: true });

configureSchemaSerialization(watchlistSchema);

export const Watchlist = mongoose.model('Watchlist', watchlistSchema);

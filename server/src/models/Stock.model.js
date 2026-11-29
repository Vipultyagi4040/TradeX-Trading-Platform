import mongoose from 'mongoose';
import { PRICE_SOURCE_VALUES } from '../constants/orderStatus.js';
import {
  cashDecimalField,
  configureSchemaSerialization,
  priceDecimalField,
  stripControlChars,
} from './helpers.js';

const SYMBOL_RE = /^[A-Z.-]{1,10}$/;

const lastQuoteSchema = new mongoose.Schema(
  {
    price: priceDecimalField({ minZero: true }),
    change: priceDecimalField(),
    changePercent: cashDecimalField(),
    previousClose: priceDecimalField({ minZero: true }),
    volume: { type: Number, min: 0 },
    marketCap: cashDecimalField({ minZero: true }),
    asOf: { type: Date },
    source: { type: String, enum: PRICE_SOURCE_VALUES },
  },
  { _id: false },
);

const stockSchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: [SYMBOL_RE, 'Symbol must be 1-10 uppercase characters (A-Z, ., -)'],
    },
    name: {
      type: String,
      required: true,
      minlength: 1,
      maxlength: 120,
      set: stripControlChars,
    },
    exchange: { type: String, trim: true, maxlength: 30 },
    sector: { type: String, trim: true, maxlength: 60 },
    industry: { type: String, trim: true, maxlength: 80 },
    currency: { type: String, required: true, default: 'USD', uppercase: true, maxlength: 3 },
    isActive: { type: Boolean, required: true, default: true },
    isTradable: { type: Boolean, required: true, default: true },
    providerSymbol: { type: String, trim: true, maxlength: 20 },
    logoUrl: {
      type: String,
      trim: true,
      maxlength: 512,
      validate: {
        validator: (val) => {
          if (!val) return true;
          try {
            const parsed = new URL(val);
            return parsed.protocol === 'https:';
          } catch {
            return false;
          }
        },
        message: 'logoUrl must be a valid https URL',
      },
    },
    lastQuote: { type: lastQuoteSchema },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, strict: true },
);

stockSchema.index({ symbol: 1 }, { unique: true });
stockSchema.index({ symbol: 'text', name: 'text' });
stockSchema.index({ sector: 1, isActive: 1 });
stockSchema.index({ 'lastQuote.changePercent': -1 });

configureSchemaSerialization(stockSchema);

export const Stock = mongoose.model('Stock', stockSchema);

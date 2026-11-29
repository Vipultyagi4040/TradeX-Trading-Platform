import mongoose from 'mongoose';
import {
  EXECUTION_SESSIONS,
  EXECUTION_SESSION_VALUES,
  ORDER_SIDE_VALUES,
  PRICE_SOURCE_VALUES,
} from '../constants/orderStatus.js';
import {
  attachImmutableHooks,
  cashDecimalField,
  configureSchemaSerialization,
  priceDecimalField,
} from './helpers.js';

const tradeSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: [/^[A-Z.-]{1,10}$/, 'Invalid symbol'],
    },
    side: { type: String, required: true, enum: ORDER_SIDE_VALUES },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: 'quantity must be a positive integer',
      },
    },
    price: priceDecimalField({ required: true, minZero: true }),
    notional: cashDecimalField({ required: true, minZero: true }),
    commission: cashDecimalField({ required: true, defaultValue: '0.00', minZero: true }),
    realizedPnl: cashDecimalField(),
    executedAt: { type: Date, required: true, default: Date.now },
    priceSource: { type: String, required: true, enum: PRICE_SOURCE_VALUES },
    executionSession: {
      type: String,
      enum: EXECUTION_SESSION_VALUES,
      default: EXECUTION_SESSIONS.REGULAR,
    },
    executionId: { type: String, required: true, maxlength: 128 },
  },
  { timestamps: true, strict: true },
);

tradeSchema.index({ userId: 1, executedAt: -1 });
tradeSchema.index({ orderId: 1 });
tradeSchema.index({ executionId: 1 }, { unique: true });

attachImmutableHooks(tradeSchema, 'Trade');
configureSchemaSerialization(tradeSchema);

export const Trade = mongoose.model('Trade', tradeSchema);

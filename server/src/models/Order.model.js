import mongoose from 'mongoose';
import {
  EXECUTION_SESSIONS,
  EXECUTION_SESSION_VALUES,
  ORDER_SIDE_VALUES,
  ORDER_STATUSES,
  ORDER_STATUS_VALUES,
  ORDER_TYPES,
  ORDER_TYPE_VALUES,
  PRICE_SOURCE_VALUES,
  TIME_IN_FORCE,
  TIME_IN_FORCE_VALUES,
} from '../constants/orderStatus.js';
import { isPositiveMoney } from '../utils/money.js';
import { cashDecimalField, configureSchemaSerialization, priceDecimalField } from './helpers.js';

const priceSnapshotSchema = new mongoose.Schema(
  {
    price: priceDecimalField({ minZero: true }),
    asOf: { type: Date },
    source: { type: String, enum: PRICE_SOURCE_VALUES },
  },
  { _id: false },
);

const executionLockSchema = new mongoose.Schema(
  {
    by: { type: String },
    at: { type: Date },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: [/^[A-Z.-]{1,10}$/, 'Invalid symbol'],
    },
    side: { type: String, required: true, enum: ORDER_SIDE_VALUES },
    type: { type: String, required: true, enum: ORDER_TYPE_VALUES },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 1_000_000,
      validate: {
        validator: Number.isSafeInteger,
        message: 'quantity must be an integer between 1 and 1,000,000',
      },
    },
    filledQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'filledQuantity must be a whole integer',
      },
    },
    limitPrice: priceDecimalField({ minZero: true }),
    timeInForce: {
      type: String,
      required: true,
      enum: TIME_IN_FORCE_VALUES,
      default: TIME_IN_FORCE.DAY,
    },
    status: {
      type: String,
      required: true,
      enum: ORDER_STATUS_VALUES,
      default: ORDER_STATUSES.PENDING,
    },
    rejectReason: { type: String, maxlength: 64 },
    reservedAmount: cashDecimalField({ defaultValue: '0.00', minZero: true }),
    commission: cashDecimalField({ defaultValue: '0.00', minZero: true }),
    avgFillPrice: priceDecimalField({ minZero: true }),
    executedAt: { type: Date },
    cancelledAt: { type: Date },
    expiresAt: { type: Date },
    idempotencyKey: { type: String, minlength: 8, maxlength: 64 },
    idempotencyPayloadHash: { type: String, maxlength: 64 },
    executionLock: { type: executionLockSchema, default: null },
    executionSession: {
      type: String,
      enum: EXECUTION_SESSION_VALUES,
      default: EXECUTION_SESSIONS.REGULAR,
    },
    priceSnapshot: { type: priceSnapshotSchema },
  },
  { timestamps: true, strict: true },
);

orderSchema.pre('validate', function checkLimitOrderRules() {
  if (this.type === ORDER_TYPES.LIMIT) {
    if (this.limitPrice === undefined || this.limitPrice === null) {
      this.invalidate('limitPrice', 'limitPrice is required for LIMIT orders');
    } else if (!isPositiveMoney(this.limitPrice.toString())) {
      this.invalidate('limitPrice', 'limitPrice must be > 0');
    }
  }
  if (
    this.type === ORDER_TYPES.MARKET &&
    this.limitPrice !== undefined &&
    this.limitPrice !== null
  ) {
    this.invalidate('limitPrice', 'limitPrice is not allowed on MARKET orders');
  }
  if (this.filledQuantity > this.quantity) {
    this.invalidate('filledQuantity', 'filledQuantity cannot exceed quantity');
  }
});

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ userId: 1, status: 1 });
orderSchema.index({ status: 1, symbol: 1, type: 1 });
orderSchema.index({ status: 1, expiresAt: 1 });
orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

configureSchemaSerialization(orderSchema, ['executionLock', 'idempotencyPayloadHash']);

export const Order = mongoose.model('Order', orderSchema);

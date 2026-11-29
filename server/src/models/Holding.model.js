import mongoose from 'mongoose';
import { configureSchemaSerialization, priceDecimalField } from './helpers.js';

const holdingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: [/^[A-Z.-]{1,10}$/, 'Invalid symbol'],
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'quantity must be a whole integer',
      },
    },
    lockedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'lockedQuantity must be a whole integer',
      },
    },
    avgCost: priceDecimalField({ required: true, minZero: true }),
    totalCost: priceDecimalField({ required: true, minZero: true }),
  },
  { timestamps: true, strict: true },
);

holdingSchema.pre('validate', function checkLockedWithinQty() {
  if (this.lockedQuantity > this.quantity) {
    this.invalidate('lockedQuantity', 'lockedQuantity cannot exceed quantity');
  }
});

holdingSchema.index({ userId: 1, symbol: 1 }, { unique: true });

configureSchemaSerialization(holdingSchema);

export const Holding = mongoose.model('Holding', holdingSchema);

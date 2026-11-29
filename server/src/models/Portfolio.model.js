import mongoose from 'mongoose';
import { cmpMoney } from '../utils/money.js';
import { cashDecimalField, configureSchemaSerialization } from './helpers.js';

const portfolioSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    cash: cashDecimalField({ required: true, defaultValue: '0.00', minZero: true }),
    reservedCash: cashDecimalField({ required: true, defaultValue: '0.00', minZero: true }),
    startingCash: cashDecimalField({ required: true, defaultValue: '100000.00', minZero: true }),
    realizedPnl: cashDecimalField({ required: true, defaultValue: '0.00' }),
    netAdjustments: cashDecimalField({ required: true, defaultValue: '0.00' }),
    version: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true, strict: true },
);

portfolioSchema.pre('validate', function checkReservedWithinCash() {
  if (this.cash !== undefined && this.reservedCash !== undefined) {
    if (cmpMoney(this.reservedCash.toString(), this.cash.toString()) > 0) {
      this.invalidate('reservedCash', 'reservedCash cannot exceed cash');
    }
  }
});

portfolioSchema.index({ userId: 1 }, { unique: true });

configureSchemaSerialization(portfolioSchema);

export const Portfolio = mongoose.model('Portfolio', portfolioSchema);

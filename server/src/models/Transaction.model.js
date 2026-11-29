import mongoose from 'mongoose';
import { TRANSACTION_REF_TYPE_VALUES, TRANSACTION_TYPE_VALUES } from '../constants/orderStatus.js';
import {
  attachImmutableHooks,
  cashDecimalField,
  configureSchemaSerialization,
  stripControlChars,
} from './helpers.js';

const transactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true, enum: TRANSACTION_TYPE_VALUES },
    amount: cashDecimalField({ required: true }),
    balanceAfter: cashDecimalField({ required: true, minZero: true }),
    reservedAfter: cashDecimalField({ required: true, minZero: true }),
    refType: { type: String, enum: TRANSACTION_REF_TYPE_VALUES },
    refId: { type: mongoose.Schema.Types.ObjectId },
    description: { type: String, maxlength: 300, set: stripControlChars },
    sequence: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: 'sequence must be a positive integer',
      },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false }, strict: true },
);

transactionSchema.index({ userId: 1, sequence: 1 }, { unique: true });
transactionSchema.index({ userId: 1, createdAt: -1 });

attachImmutableHooks(transactionSchema, 'Transaction');
configureSchemaSerialization(transactionSchema);

export const Transaction = mongoose.model('Transaction', transactionSchema);

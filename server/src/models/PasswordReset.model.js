import mongoose from 'mongoose';
import { configureSchemaSerialization } from './helpers.js';

const passwordResetSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, maxlength: 128 },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false }, strict: true },
);

passwordResetSchema.index({ tokenHash: 1 }, { unique: true });
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

configureSchemaSerialization(passwordResetSchema, ['tokenHash']);

export const PasswordReset = mongoose.model('PasswordReset', passwordResetSchema);

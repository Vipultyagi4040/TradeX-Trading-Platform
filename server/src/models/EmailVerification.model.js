import mongoose from 'mongoose';
import { configureSchemaSerialization } from './helpers.js';

const emailVerificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, maxlength: 128 },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false }, strict: true },
);

emailVerificationSchema.index({ tokenHash: 1 }, { unique: true });
emailVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

configureSchemaSerialization(emailVerificationSchema, ['tokenHash']);

export const EmailVerification = mongoose.model('EmailVerification', emailVerificationSchema);

import mongoose from 'mongoose';
import { configureSchemaSerialization } from './helpers.js';

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    familyId: { type: String, required: true, maxlength: 64 },
    tokenHash: { type: String, required: true, maxlength: 128 },
    expiresAt: { type: Date, required: true },
    absoluteExpiresAt: { type: Date, required: true },
    rotatedAt: { type: Date },
    revokedAt: { type: Date },
    replacedByHash: { type: String, maxlength: 128 },
    userAgent: { type: String, maxlength: 256 },
    ipHash: { type: String, maxlength: 128 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, strict: true },
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ userId: 1, familyId: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

configureSchemaSerialization(refreshTokenSchema, ['tokenHash', 'replacedByHash', 'ipHash']);

export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);

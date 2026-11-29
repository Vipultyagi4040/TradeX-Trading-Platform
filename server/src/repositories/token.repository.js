import mongoose from 'mongoose';
import { EmailVerification, PasswordReset } from '../models/index.js';

export const tokenRepository = {
  async invalidatePendingPasswordResets(userId, session) {
    return PasswordReset.updateMany(
      { userId, usedAt: null },
      { $set: { usedAt: new Date() } },
      session ? { session } : {},
    );
  },

  async createPasswordReset(doc, session) {
    const [created] = await PasswordReset.create([doc], session ? { session } : {});
    return created;
  },

  async consumePasswordReset(tokenHash, session) {
    return PasswordReset.findOneAndUpdate(
      { tokenHash, usedAt: null, expiresAt: mongoose.trusted({ $gt: new Date() }) },
      { $set: { usedAt: new Date() } },
      { new: true, ...(session ? { session } : {}) },
    );
  },

  async invalidatePendingEmailVerifications(userId, session) {
    return EmailVerification.updateMany(
      { userId, usedAt: null },
      { $set: { usedAt: new Date() } },
      session ? { session } : {},
    );
  },

  async createEmailVerification(doc, session) {
    const [created] = await EmailVerification.create([doc], session ? { session } : {});
    return created;
  },

  async consumeEmailVerification(tokenHash, session) {
    return EmailVerification.findOneAndUpdate(
      { tokenHash, usedAt: null, expiresAt: mongoose.trusted({ $gt: new Date() }) },
      { $set: { usedAt: new Date() } },
      { new: true, ...(session ? { session } : {}) },
    );
  },
};

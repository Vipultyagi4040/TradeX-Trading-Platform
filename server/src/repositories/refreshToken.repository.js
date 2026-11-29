import mongoose from 'mongoose';
import { RefreshToken } from '../models/index.js';

export const refreshTokenRepository = {
  async create(doc, session) {
    const [created] = await RefreshToken.create([doc], session ? { session } : {});
    return created;
  },

  async findByTokenHash(tokenHash) {
    return RefreshToken.findOne({ tokenHash });
  },

  async markRotatedAtomically(id, replacedByHash, session) {
    return RefreshToken.findOneAndUpdate(
      { _id: id, rotatedAt: null, revokedAt: null },
      { $set: { rotatedAt: new Date(), replacedByHash } },
      { new: true, ...(session ? { session } : {}) },
    );
  },

  async revokeFamily(familyId, session) {
    return RefreshToken.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      session ? { session } : {},
    );
  },

  async revokeAllForUser(userId, session) {
    return RefreshToken.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      session ? { session } : {},
    );
  },

  async revokeOtherFamiliesForUser(userId, keepFamilyId, session) {
    return RefreshToken.updateMany(
      { userId, familyId: mongoose.trusted({ $ne: keepFamilyId }), revokedAt: null },
      { $set: { revokedAt: new Date() } },
      session ? { session } : {},
    );
  },

  async listActiveSessionsForUser(userId) {
    return RefreshToken.find({
      userId,
      revokedAt: null,
      rotatedAt: null,
      expiresAt: mongoose.trusted({ $gt: new Date() }),
    })
      .sort({ createdAt: -1 })
      .select('familyId userAgent createdAt expiresAt')
      .lean();
  },

  async revokeOwnedFamily(userId, familyId) {
    return RefreshToken.updateMany(
      { userId, familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  },
};

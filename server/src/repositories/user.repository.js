import mongoose from 'mongoose';
import { ROLES, USER_STATUSES } from '../constants/roles.js';
import { User } from '../models/index.js';
import { escapeRegex } from '../utils/pagination.js';

export const userRepository = {
  async findByEmailForAuth(email) {
    return User.findOne({ email: email.toLowerCase().trim() }).select(
      '+passwordHash +failedLoginCount +lockUntil +lastFailedLoginAt',
    );
  },

  async findByIdForAuth(userId) {
    return User.findById(userId).select('+passwordHash');
  },

  async findSafeById(userId) {
    return User.findById(userId);
  },

  async existsByEmailOrUsername(email, username) {
    const found = await User.findOne({
      $or: [{ email: email.toLowerCase().trim() }, { username }],
    })
      .collation({ locale: 'en', strength: 2 })
      .select('_id email username')
      .lean();
    return found;
  },

  async createUser(data, session) {
    const [user] = await User.create([data], session ? { session } : {});
    return user;
  },

  async recordFailedLogin(userId, update) {
    return User.updateOne({ _id: userId }, { $set: update });
  },

  async resetLoginFailures(userId, lastLoginAt) {
    return User.updateOne(
      { _id: userId },
      {
        $set: { failedLoginCount: 0, lockUntil: null, lastLoginAt },
      },
    );
  },

  async updateProfile(userId, updates) {
    return User.findByIdAndUpdate(userId, { $set: updates }, { new: true, runValidators: true });
  },

  async updatePasswordHash(userId, passwordHash, session) {
    return User.updateOne(
      { _id: userId },
      {
        $set: { passwordHash, passwordChangedAt: new Date() },
        $inc: { tokenVersion: 1 },
      },
      session ? { session } : {},
    );
  },

  async markEmailVerified(userId, session) {
    return User.updateOne(
      { _id: userId, emailVerifiedAt: null },
      { $set: { emailVerifiedAt: new Date() } },
      session ? { session } : {},
    );
  },

  async deactivateUser(userId, session) {
    return User.updateOne(
      { _id: userId },
      {
        $set: { status: 'DEACTIVATED' },
        $inc: { tokenVersion: 1 },
      },
      session ? { session } : {},
    );
  },

  async listAdmin({ q, status, role, skip = 0, limit = 20 } = {}) {
    const filter = {};
    if (status) filter.status = status;
    if (role) filter.role = role;
    if (q) {
      const safe = escapeRegex(q);
      // eslint-disable-next-line security/detect-non-literal-regexp -- `safe` is escaped via escapeRegex()
      const regex = new RegExp(safe, 'i');
      filter.$or = [{ email: regex }, { username: regex }, { displayName: regex }];
    }

    const [items, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);
    return { items: items.map((d) => d.toJSON()), total };
  },

  async countActiveAdmins(session) {
    const query = User.countDocuments({ role: ROLES.ADMIN, status: USER_STATUSES.ACTIVE });
    if (session) query.session(session);
    return query;
  },

  async updateStatusInTx(userId, { status, reason, actorId, now }, session) {
    const setFields =
      status === USER_STATUSES.SUSPENDED
        ? { status, suspendedReason: reason, suspendedAt: now, suspendedBy: actorId }
        : { status, suspendedReason: null, suspendedAt: null, suspendedBy: null };

    const update = { $set: setFields };
    if (status === USER_STATUSES.SUSPENDED) {
      update.$inc = { tokenVersion: 1 };
    }

    return User.findOneAndUpdate(
      { _id: userId, status: mongoose.trusted({ $ne: USER_STATUSES.DEACTIVATED }) },
      update,
      { new: true, session },
    );
  },

  async updateRoleInTx(userId, role, session) {
    return User.findByIdAndUpdate(
      userId,
      { $set: { role }, $inc: { tokenVersion: 1 } },
      { new: true, session },
    );
  },

  async bumpTokenVersion(userId, session) {
    return User.findByIdAndUpdate(
      userId,
      { $inc: { tokenVersion: 1 } },
      { new: true, ...(session ? { session } : {}) },
    );
  },

  async getUserStats(sinceSevenDaysAgo) {
    const [total, active, suspended, newLast7d] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ status: USER_STATUSES.ACTIVE }),
      User.countDocuments({ status: USER_STATUSES.SUSPENDED }),
      User.countDocuments({ createdAt: mongoose.trusted({ $gte: sinceSevenDaysAgo }) }),
    ]);
    return { total, active, suspended, newLast7d };
  },
};

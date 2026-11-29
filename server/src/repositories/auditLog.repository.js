import mongoose from 'mongoose';
import { AuditLog } from '../models/index.js';

export const auditLogRepository = {
  /**
   * Appends a new immutable audit record.
   * @param {object} entry
   * @param {import('mongoose').ClientSession} [session]
   */
  async create(entry, session) {
    const [doc] = await AuditLog.create([entry], session ? { session } : {});
    return doc;
  },

  async listAdmin({ actorId, action, targetType, targetId, from, to, skip = 0, limit = 20 } = {}) {
    const filter = {};
    if (actorId) filter.actorId = actorId;
    if (action) filter.action = action;
    if (targetType) filter.targetType = targetType;
    if (targetId) filter.targetId = targetId;
    if (from || to) {
      const range = {};
      if (from) range.$gte = new Date(from);
      if (to) range.$lte = new Date(to);
      filter.createdAt = mongoose.trusted(range);
    }

    const [items, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      AuditLog.countDocuments(filter),
    ]);
    return { items: items.map((d) => d.toJSON()), total };
  },
};

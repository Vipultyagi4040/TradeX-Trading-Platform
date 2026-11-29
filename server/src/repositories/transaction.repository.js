import mongoose from 'mongoose';
import { Transaction } from '../models/index.js';
import { escapeRegex } from '../utils/pagination.js';

const ZERO_DECIMAL = mongoose.Types.Decimal128.fromString('0.00');

function buildTransactionFilter(userId, { type, q, from, to }) {
  const conditions = [{ userId }];
  if (type === 'DEPOSIT') {
    conditions.push({
      $or: [
        { type: 'INITIAL_CREDIT' },
        { type: 'ADMIN_ADJUSTMENT', amount: mongoose.trusted({ $gt: ZERO_DECIMAL }) },
      ],
    });
  } else if (type === 'WITHDRAWAL') {
    conditions.push({
      type: 'ADMIN_ADJUSTMENT',
      amount: mongoose.trusted({ $lt: ZERO_DECIMAL }),
    });
  } else if (type) {
    conditions.push({ type });
  }

  if (q) {
    const safe = escapeRegex(q);
    // eslint-disable-next-line security/detect-non-literal-regexp -- `safe` is escaped via escapeRegex()
    const regex = new RegExp(safe, 'i');
    conditions.push({ $or: [{ description: regex }, { type: regex }] });
  }

  if (from || to) {
    const range = {};
    if (from) range.$gte = new Date(from);
    if (to) range.$lte = new Date(to);
    conditions.push({ createdAt: mongoose.trusted(range) });
  }

  return conditions.length === 1 ? conditions[0] : { $and: conditions };
}

export const transactionRepository = {
  async getNextSequence(userId, session) {
    const query = Transaction.findOne({ userId }).sort({ sequence: -1 }).select('sequence').lean();
    if (session) query.session(session);
    const latest = await query;
    return (latest?.sequence ?? 0) + 1;
  },

  async appendEntry(doc, session) {
    const sequence = await this.getNextSequence(doc.userId, session);
    const [tx] = await Transaction.create([{ ...doc, sequence }], session ? { session } : {});
    return tx;
  },

  async listByUser(userId, { type, q, from, to, skip = 0, limit = 20 } = {}) {
    const filter = buildTransactionFilter(userId, { type, q, from, to });
    const sortSpec = from || to ? { createdAt: -1 } : { sequence: -1 };
    const [items, total] = await Promise.all([
      Transaction.find(filter).sort(sortSpec).skip(skip).limit(limit),
      Transaction.countDocuments(filter),
    ]);
    return { items: items.map((d) => d.toJSON()), total };
  },

  async findAllForUserAsc(userId) {
    return Transaction.find({ userId }).sort({ sequence: 1 }).lean();
  },
};

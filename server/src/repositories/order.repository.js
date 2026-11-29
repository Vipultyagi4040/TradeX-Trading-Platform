import mongoose from 'mongoose';
import { ORDER_STATUSES } from '../constants/orderStatus.js';
import { Order } from '../models/index.js';

export const orderRepository = {
  async create(doc, session) {
    const [order] = await Order.create([doc], session ? { session } : {});
    return order;
  },

  async findByIdAndUser(orderId, userId, session) {
    const query = Order.findOne({ _id: orderId, userId });
    if (session) query.session(session);
    return query;
  },

  async findByIdempotencyKey(userId, idempotencyKey) {
    return Order.findOne({ userId, idempotencyKey });
  },

  async countOpenByUser(userId, session) {
    const query = Order.countDocuments({
      userId,
      status: mongoose.trusted({ $in: [ORDER_STATUSES.PENDING, ORDER_STATUSES.OPEN] }),
    });
    if (session) query.session(session);
    return query;
  },

  async listByUser(userId, { status, symbol, side, from, to, skip = 0, limit = 20 }) {
    const filter = { userId };
    if (status === ORDER_STATUSES.OPEN) {
      filter.status = mongoose.trusted({ $in: [ORDER_STATUSES.OPEN, ORDER_STATUSES.PENDING] });
    } else if (status) {
      filter.status = status;
    }
    if (symbol) filter.symbol = symbol.toUpperCase();
    if (side) filter.side = side;
    if (from || to) {
      const range = {};
      if (from) range.$gte = new Date(from);
      if (to) range.$lte = new Date(to);
      filter.createdAt = mongoose.trusted(range);
    }

    const [items, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Order.countDocuments(filter),
    ]);
    return { items: items.map((d) => d.toJSON()), total };
  },

  async transitionToTerminalAtomically(orderId, userId, targetStatus, fields, session) {
    return Order.findOneAndUpdate(
      {
        _id: orderId,
        userId,
        status: mongoose.trusted({ $in: [ORDER_STATUSES.PENDING, ORDER_STATUSES.OPEN] }),
      },
      { $set: { status: targetStatus, ...fields } },
      { new: true, session },
    );
  },

  async listDistinctOpenLimitSymbols() {
    return Order.distinct('symbol', { status: ORDER_STATUSES.OPEN, type: 'LIMIT' });
  },

  async listOpenLimitBySymbolOrdered(symbol) {
    return Order.find({
      symbol: symbol.toUpperCase(),
      status: ORDER_STATUSES.OPEN,
      type: 'LIMIT',
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
  },

  async claimForExecution(orderId, workerId, now, staleCutoff) {
    return Order.findOneAndUpdate(
      {
        _id: orderId,
        status: ORDER_STATUSES.OPEN,
        $or: [
          { executionLock: null },
          { 'executionLock.at': mongoose.trusted({ $lt: staleCutoff }) },
        ],
      },
      { $set: { executionLock: { by: workerId, at: now } } },
      { new: true },
    );
  },

  async releaseExecutionLock(orderId) {
    return Order.updateOne({ _id: orderId }, { $set: { executionLock: null } });
  },

  async markLimitExecutedAtomically(orderId, fields, session) {
    return Order.findOneAndUpdate(
      { _id: orderId, status: ORDER_STATUSES.OPEN },
      { $set: { status: ORDER_STATUSES.EXECUTED, executionLock: null, ...fields } },
      { new: true, session },
    );
  },

  async listExpiredOpenOrders(now) {
    return Order.find({
      status: ORDER_STATUSES.OPEN,
      expiresAt: mongoose.trusted({ $lte: now }),
    }).lean();
  },

  async listOpenOrdersByUser(userId) {
    return Order.find({
      userId,
      status: mongoose.trusted({ $in: [ORDER_STATUSES.PENDING, ORDER_STATUSES.OPEN] }),
    }).lean();
  },

  async listOpenOrdersBySymbol(symbol) {
    return Order.find({
      symbol: symbol.toUpperCase(),
      status: mongoose.trusted({ $in: [ORDER_STATUSES.PENDING, ORDER_STATUSES.OPEN] }),
    }).lean();
  },

  async listOpenOrdersBySymbolInTx(symbol, session) {
    return Order.find({
      symbol: symbol.toUpperCase(),
      status: mongoose.trusted({ $in: [ORDER_STATUSES.PENDING, ORDER_STATUSES.OPEN] }),
    }).session(session);
  },

  async listOpenOrdersByUserInTx(userId, session) {
    return Order.find({
      userId,
      status: mongoose.trusted({ $in: [ORDER_STATUSES.PENDING, ORDER_STATUSES.OPEN] }),
    }).session(session);
  },

  async listAdmin({ userId, status, symbol, side, from, to, skip = 0, limit = 20 } = {}) {
    const filter = {};
    if (userId) filter.userId = userId;
    if (status) filter.status = status;
    if (symbol) filter.symbol = symbol.toUpperCase();
    if (side) filter.side = side;
    if (from || to) {
      const range = {};
      if (from) range.$gte = new Date(from);
      if (to) range.$lte = new Date(to);
      filter.createdAt = mongoose.trusted(range);
    }

    const [items, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Order.countDocuments(filter),
    ]);
    return { items: items.map((d) => d.toJSON()), total };
  },

  async getStatsSummary(sinceOneDayAgo) {
    const [total, executed, open, pending, cancelled, rejected, last24h, topSymbols] =
      await Promise.all([
        Order.countDocuments({}),
        Order.countDocuments({ status: ORDER_STATUSES.EXECUTED }),
        Order.countDocuments({ status: ORDER_STATUSES.OPEN }),
        Order.countDocuments({ status: ORDER_STATUSES.PENDING }),
        Order.countDocuments({ status: ORDER_STATUSES.CANCELLED }),
        Order.countDocuments({ status: ORDER_STATUSES.REJECTED }),
        Order.countDocuments({ createdAt: mongoose.trusted({ $gte: sinceOneDayAgo }) }),
        Order.aggregate([
          { $match: { status: ORDER_STATUSES.EXECUTED } },
          {
            $group: { _id: '$symbol', orderCount: { $sum: 1 }, totalShares: { $sum: '$quantity' } },
          },
          { $sort: { orderCount: -1, _id: 1 } },
          { $limit: 5 },
          { $project: { _id: 0, symbol: '$_id', orderCount: 1, totalShares: 1 } },
        ]),
      ]);
    return { total, executed, open, pending, cancelled, rejected, last24h, topSymbols };
  },
};

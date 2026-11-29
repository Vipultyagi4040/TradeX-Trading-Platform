import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { connectDb, disconnectDb, runInTransaction } from '../config/db.js';
import { loadEnvOrExit } from '../config/env.js';
import { logger } from '../config/logger.js';
import {
  ORDER_SIDES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PRICE_SOURCES,
  TIME_IN_FORCE,
  TRANSACTION_REF_TYPES,
  TRANSACTION_TYPES,
} from '../constants/orderStatus.js';
import { Holding, Order, Portfolio, Trade, Transaction, Watchlist } from '../models/index.js';

export const DEMO_WATCHLIST_SYMBOLS = [
  'RELIANCE',
  'TCS',
  'HDFCBANK',
  'INFY',
  'ICICIBANK',
  'TATAMOTORS',
  'ITC',
  'SBIN',
  'WIPRO',
  'ETERNAL',
];

const EXECUTED_BUYS = [
  { symbol: 'RELIANCE', qty: 30, price: '34.2000', notional: '1026.00', daysAgo: 12, seq: 3 },
  { symbol: 'TCS', qty: 20, price: '48.5000', notional: '970.00', daysAgo: 11, seq: 4 },
  { symbol: 'HDFCBANK', qty: 45, price: '21.6000', notional: '972.00', daysAgo: 10, seq: 5 },
  { symbol: 'INFY', qty: 50, price: '22.4000', notional: '1120.00', daysAgo: 9, seq: 6 },
  { symbol: 'ICICIBANK', qty: 60, price: '15.8000', notional: '948.00', daysAgo: 8, seq: 7 },
  { symbol: 'TATAMOTORS', qty: 80, price: '11.5000', notional: '920.00', daysAgo: 7, seq: 8 },
];

const EXECUTED_BUY_BALANCES = [
  '113974.00',
  '113004.00',
  '112032.00',
  '110912.00',
  '109964.00',
  '109044.00',
];

const EXECUTED_SELLS = [
  {
    symbol: 'RELIANCE',
    qty: 10,
    price: '36.5000',
    notional: '365.00',
    realizedPnl: '23.00',
    balanceAfter: '104409.00',
    daysAgo: 5,
    seq: 10,
  },
  {
    symbol: 'TATAMOTORS',
    qty: 20,
    price: '12.8000',
    notional: '256.00',
    realizedPnl: '26.00',
    balanceAfter: '104665.00',
    daysAgo: 4,
    seq: 11,
  },
];

const DEMO_HOLDINGS = [
  {
    symbol: 'RELIANCE',
    quantity: 20,
    lockedQuantity: 0,
    avgCost: '34.2000',
    totalCost: '684.0000',
  },
  { symbol: 'TCS', quantity: 20, lockedQuantity: 0, avgCost: '48.5000', totalCost: '970.0000' },
  {
    symbol: 'HDFCBANK',
    quantity: 45,
    lockedQuantity: 0,
    avgCost: '21.6000',
    totalCost: '972.0000',
  },
  { symbol: 'INFY', quantity: 50, lockedQuantity: 10, avgCost: '22.4000', totalCost: '1120.0000' },
  {
    symbol: 'ICICIBANK',
    quantity: 60,
    lockedQuantity: 0,
    avgCost: '15.8000',
    totalCost: '948.0000',
  },
  {
    symbol: 'TATAMOTORS',
    quantity: 60,
    lockedQuantity: 0,
    avgCost: '11.5000',
    totalCost: '690.0000',
  },
];

function computeDemoTimestamp(nowMs, tx1Ms, daysAgo, extraHours = 0) {
  const target = nowMs - daysAgo * 24 * 60 * 60 * 1000 + extraHours * 60 * 60 * 1000;
  return new Date(Math.max(tx1Ms + 1000, Math.min(nowMs - 60_000, target)));
}

async function inspectUserDemoState(userId) {
  const [orders, trades] = await Promise.all([
    Order.find({ userId }).select('idempotencyKey').lean(),
    Trade.find({ userId }).select('executionId').lean(),
  ]);
  const hasV2Orders = orders.some((o) => String(o.idempotencyKey || '').startsWith('demo-v2-'));
  const hasRealOrders = orders.some((o) => !String(o.idempotencyKey || '').startsWith('demo-'));
  const hasRealTrades = trades.some((t) => !String(t.executionId || '').startsWith('demo-exec-'));
  return {
    hasV2Orders,
    realActivity: hasRealOrders || hasRealTrades,
  };
}

async function resetLegacyDemoCollections(userId, session) {
  const uid = new mongoose.Types.ObjectId(userId);
  await Promise.all([
    Order.collection.deleteMany({ userId: uid }, { session }),
    Trade.collection.deleteMany({ userId: uid }, { session }),
    Transaction.collection.deleteMany({ userId: uid, sequence: { $gt: 1 } }, { session }),
    Holding.collection.deleteMany({ userId: uid }, { session }),
    Watchlist.collection.deleteMany({ userId: uid }, { session }),
  ]);
}

/**
 * Idempotently populates realistic simulated NSE Indian equity watchlist, orders, trades,
 * cash ledger entries, and reconciled holdings for the designated demo trader account.
 * Safely upgrades prior `demo-*` (v1) records only if zero real user orders/trades exist.
 * @param {string} userId
 * @param {{ resetLegacyDemo?: boolean }} [options]
 */
export async function seedDemoPortfolioActivity(userId, { resetLegacyDemo = true } = {}) {
  const [demoState, orderCount, holdingCount, watchCount, txCount] = await Promise.all([
    inspectUserDemoState(userId),
    Order.countDocuments({ userId }),
    Holding.countDocuments({ userId }),
    Watchlist.countDocuments({ userId }),
    Transaction.countDocuments({ userId }),
  ]);

  if (demoState.hasV2Orders) {
    return { seeded: false, reason: 'already_seeded' };
  }

  if (demoState.realActivity) {
    return { seeded: false, reason: 'real_activity_exists' };
  }

  const hasPriorData = orderCount > 0 || holdingCount > 0 || watchCount > 0 || txCount > 1;
  if (hasPriorData && !resetLegacyDemo) {
    return { seeded: false, reason: 'existing_data_preserved' };
  }

  const firstTx = await Transaction.findOne({ userId }).sort({ sequence: 1 }).lean();
  const nowMs = Date.now();
  const tx1Ms = firstTx ? new Date(firstTx.createdAt).getTime() : nowMs - 14 * 24 * 60 * 60 * 1000;
  const expiry30d = new Date(nowMs + 29 * 24 * 60 * 60 * 1000);

  await runInTransaction(async (session) => {
    if (hasPriorData) {
      await resetLegacyDemoCollections(userId, session);
    }

    await Watchlist.insertMany(
      DEMO_WATCHLIST_SYMBOLS.map((symbol, idx) => ({
        userId,
        symbol,
        addedAt: computeDemoTimestamp(nowMs, tx1Ms, 13, idx),
      })),
      { session },
    );

    // Deposit #2 (INITIAL_CREDIT seq 1 is Deposit #1)
    const txDocs = [
      {
        userId,
        type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
        amount: '15000.00',
        balanceAfter: '115000.00',
        reservedAfter: '0.00',
        refType: TRANSACTION_REF_TYPES.ADMIN,
        description: 'Simulated cash deposit — Brokerage top-up',
        sequence: 2,
        createdAt: computeDemoTimestamp(nowMs, tx1Ms, 13),
      },
    ];

    // 6 Completed BUY orders & 6 BUY trades + ledger entries (seq 3..8)
    for (let i = 0; i < EXECUTED_BUYS.length; i += 1) {
      const b = EXECUTED_BUYS[i];
      const when = computeDemoTimestamp(nowMs, tx1Ms, b.daysAgo);
      const [order] = await Order.create(
        [
          {
            userId,
            symbol: b.symbol,
            side: ORDER_SIDES.BUY,
            type: ORDER_TYPES.MARKET,
            quantity: b.qty,
            filledQuantity: b.qty,
            timeInForce: TIME_IN_FORCE.DAY,
            status: ORDER_STATUSES.EXECUTED,
            avgFillPrice: b.price,
            executedAt: when,
            idempotencyKey: `demo-v2-buy-${b.symbol.toLowerCase()}-${b.seq}`,
            priceSnapshot: { price: b.price, asOf: when, source: PRICE_SOURCES.SIMULATED },
            createdAt: when,
            updatedAt: when,
          },
        ],
        { session },
      );

      const [trade] = await Trade.create(
        [
          {
            orderId: order._id,
            userId,
            symbol: b.symbol,
            side: ORDER_SIDES.BUY,
            quantity: b.qty,
            price: b.price,
            notional: b.notional,
            commission: '0.00',
            executedAt: when,
            priceSource: PRICE_SOURCES.SIMULATED,
            executionId: `demo-exec-v2-buy-${b.symbol}-${b.seq}`,
          },
        ],
        { session },
      );

      txDocs.push({
        userId,
        type: TRANSACTION_TYPES.BUY,
        amount: `-${b.notional}`,
        balanceAfter: EXECUTED_BUY_BALANCES[i],
        reservedAfter: '0.00',
        refType: TRANSACTION_REF_TYPES.TRADE,
        refId: trade._id,
        description: `Bought ${b.qty} ${b.symbol} @ $${Number(b.price).toFixed(2)}`,
        sequence: b.seq,
        createdAt: when,
      });
    }

    // Withdrawal #1 (seq 9)
    txDocs.push({
      userId,
      type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
      amount: '-5000.00',
      balanceAfter: '104044.00',
      reservedAfter: '0.00',
      refType: TRANSACTION_REF_TYPES.ADMIN,
      description: 'Simulated cash withdrawal — Bank transfer',
      sequence: 9,
      createdAt: computeDemoTimestamp(nowMs, tx1Ms, 6),
    });

    // 2 Completed SELL orders & 2 SELL trades + ledger entries (seq 10..11)
    for (const s of EXECUTED_SELLS) {
      const sellAt = computeDemoTimestamp(nowMs, tx1Ms, s.daysAgo);
      const [sellOrder] = await Order.create(
        [
          {
            userId,
            symbol: s.symbol,
            side: ORDER_SIDES.SELL,
            type: ORDER_TYPES.MARKET,
            quantity: s.qty,
            filledQuantity: s.qty,
            timeInForce: TIME_IN_FORCE.DAY,
            status: ORDER_STATUSES.EXECUTED,
            avgFillPrice: s.price,
            executedAt: sellAt,
            idempotencyKey: `demo-v2-sell-${s.symbol.toLowerCase()}-${s.seq}`,
            priceSnapshot: { price: s.price, asOf: sellAt, source: PRICE_SOURCES.SIMULATED },
            createdAt: sellAt,
            updatedAt: sellAt,
          },
        ],
        { session },
      );

      const [sellTrade] = await Trade.create(
        [
          {
            orderId: sellOrder._id,
            userId,
            symbol: s.symbol,
            side: ORDER_SIDES.SELL,
            quantity: s.qty,
            price: s.price,
            notional: s.notional,
            commission: '0.00',
            realizedPnl: s.realizedPnl,
            executedAt: sellAt,
            priceSource: PRICE_SOURCES.SIMULATED,
            executionId: `demo-exec-v2-sell-${s.symbol}-${s.seq}`,
          },
        ],
        { session },
      );

      txDocs.push({
        userId,
        type: TRANSACTION_TYPES.SELL,
        amount: s.notional,
        balanceAfter: s.balanceAfter,
        reservedAfter: '0.00',
        refType: TRANSACTION_REF_TYPES.TRADE,
        refId: sellTrade._id,
        description: `Sold ${s.qty} ${s.symbol} @ $${Number(s.price).toFixed(2)}`,
        sequence: s.seq,
        createdAt: sellAt,
      });
    }

    // Withdrawal #2 (seq 12)
    txDocs.push({
      userId,
      type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
      amount: '-2500.00',
      balanceAfter: '102165.00',
      reservedAfter: '0.00',
      refType: TRANSACTION_REF_TYPES.ADMIN,
      description: 'Simulated cash withdrawal — Payout',
      sequence: 12,
      createdAt: computeDemoTimestamp(nowMs, tx1Ms, 3),
    });

    // Cancelled Order #1 & #2 (seq 13..16 reserve + release pairs, net $0 cash impact)
    const cancel1Create = computeDemoTimestamp(nowMs, tx1Ms, 2);
    const cancel1Done = computeDemoTimestamp(nowMs, tx1Ms, 2, 1);
    const [cancelOrder1] = await Order.create(
      [
        {
          userId,
          symbol: 'SBIN',
          side: ORDER_SIDES.BUY,
          type: ORDER_TYPES.LIMIT,
          quantity: 15,
          filledQuantity: 0,
          limitPrice: '9.5000',
          timeInForce: TIME_IN_FORCE.GTC,
          status: ORDER_STATUSES.CANCELLED,
          reservedAmount: '0.00',
          cancelledAt: cancel1Done,
          idempotencyKey: 'demo-v2-cancel-sbin-13',
          createdAt: cancel1Create,
          updatedAt: cancel1Done,
        },
      ],
      { session },
    );

    const cancel2Create = computeDemoTimestamp(nowMs, tx1Ms, 2, 3);
    const cancel2Done = computeDemoTimestamp(nowMs, tx1Ms, 2, 4);
    const [cancelOrder2] = await Order.create(
      [
        {
          userId,
          symbol: 'ETERNAL',
          side: ORDER_SIDES.BUY,
          type: ORDER_TYPES.LIMIT,
          quantity: 10,
          filledQuantity: 0,
          limitPrice: '3.1000',
          timeInForce: TIME_IN_FORCE.GTC,
          status: ORDER_STATUSES.CANCELLED,
          reservedAmount: '0.00',
          cancelledAt: cancel2Done,
          idempotencyKey: 'demo-v2-cancel-eternal-15',
          createdAt: cancel2Create,
          updatedAt: cancel2Done,
        },
      ],
      { session },
    );

    txDocs.push(
      {
        userId,
        type: TRANSACTION_TYPES.RESERVE,
        amount: '0.00',
        balanceAfter: '102165.00',
        reservedAfter: '142.50',
        refType: TRANSACTION_REF_TYPES.ORDER,
        refId: cancelOrder1._id,
        description: 'Reserved $142.50 for BUY LIMIT 15 SBIN @ $9.50',
        sequence: 13,
        createdAt: cancel1Create,
      },
      {
        userId,
        type: TRANSACTION_TYPES.RELEASE,
        amount: '0.00',
        balanceAfter: '102165.00',
        reservedAfter: '0.00',
        refType: TRANSACTION_REF_TYPES.ORDER,
        refId: cancelOrder1._id,
        description: 'Released $142.50 reserve on cancelled SBIN order',
        sequence: 14,
        createdAt: cancel1Done,
      },
      {
        userId,
        type: TRANSACTION_TYPES.RESERVE,
        amount: '0.00',
        balanceAfter: '102165.00',
        reservedAfter: '31.00',
        refType: TRANSACTION_REF_TYPES.ORDER,
        refId: cancelOrder2._id,
        description: 'Reserved $31.00 for BUY LIMIT 10 ETERNAL @ $3.10',
        sequence: 15,
        createdAt: cancel2Create,
      },
      {
        userId,
        type: TRANSACTION_TYPES.RELEASE,
        amount: '0.00',
        balanceAfter: '102165.00',
        reservedAfter: '0.00',
        refType: TRANSACTION_REF_TYPES.ORDER,
        refId: cancelOrder2._id,
        description: 'Released $31.00 reserve on cancelled ETERNAL order',
        sequence: 16,
        createdAt: cancel2Done,
      },
    );

    // Rejected Order #1 (zero cash or holding effect)
    const rejectAt = computeDemoTimestamp(nowMs, tx1Ms, 1, 2);
    await Order.create(
      [
        {
          userId,
          symbol: 'TCS',
          side: ORDER_SIDES.BUY,
          type: ORDER_TYPES.MARKET,
          quantity: 100000,
          filledQuantity: 0,
          timeInForce: TIME_IN_FORCE.DAY,
          status: ORDER_STATUSES.REJECTED,
          rejectReason: 'INSUFFICIENT_FUNDS',
          idempotencyKey: 'demo-v2-reject-tcs-17',
          priceSnapshot: { price: '50.8000', asOf: rejectAt, source: PRICE_SOURCES.SIMULATED },
          createdAt: rejectAt,
          updatedAt: rejectAt,
        },
      ],
      { session },
    );

    // 3 Pending / Open Limit Orders (properly reserved so cancelling works atomically)
    const open1At = computeDemoTimestamp(nowMs, tx1Ms, 1);
    const [openBuyItc] = await Order.create(
      [
        {
          userId,
          symbol: 'ITC',
          side: ORDER_SIDES.BUY,
          type: ORDER_TYPES.LIMIT,
          quantity: 15,
          filledQuantity: 0,
          limitPrice: '4.9000',
          timeInForce: TIME_IN_FORCE.GTC,
          status: ORDER_STATUSES.OPEN,
          reservedAmount: '73.50',
          expiresAt: expiry30d,
          idempotencyKey: 'demo-v2-open-itc-18',
          createdAt: open1At,
          updatedAt: open1At,
        },
      ],
      { session },
    );

    const open2At = computeDemoTimestamp(nowMs, tx1Ms, 0, -12);
    const [openBuyWipro] = await Order.create(
      [
        {
          userId,
          symbol: 'WIPRO',
          side: ORDER_SIDES.BUY,
          type: ORDER_TYPES.LIMIT,
          quantity: 25,
          filledQuantity: 0,
          limitPrice: '5.8000',
          timeInForce: TIME_IN_FORCE.GTC,
          status: ORDER_STATUSES.OPEN,
          reservedAmount: '145.00',
          expiresAt: expiry30d,
          idempotencyKey: 'demo-v2-open-wipro-19',
          createdAt: open2At,
          updatedAt: open2At,
        },
      ],
      { session },
    );

    const open3At = computeDemoTimestamp(nowMs, tx1Ms, 0, -6);
    await Order.create(
      [
        {
          userId,
          symbol: 'INFY',
          side: ORDER_SIDES.SELL,
          type: ORDER_TYPES.LIMIT,
          quantity: 10,
          filledQuantity: 0,
          limitPrice: '26.0000',
          timeInForce: TIME_IN_FORCE.GTC,
          status: ORDER_STATUSES.OPEN,
          reservedAmount: '0.00',
          expiresAt: expiry30d,
          idempotencyKey: 'demo-v2-open-infy-20',
          createdAt: open3At,
          updatedAt: open3At,
        },
      ],
      { session },
    );

    txDocs.push(
      {
        userId,
        type: TRANSACTION_TYPES.RESERVE,
        amount: '0.00',
        balanceAfter: '102165.00',
        reservedAfter: '73.50',
        refType: TRANSACTION_REF_TYPES.ORDER,
        refId: openBuyItc._id,
        description: 'Reserved $73.50 for BUY LIMIT 15 ITC @ $4.90',
        sequence: 17,
        createdAt: open1At,
      },
      {
        userId,
        type: TRANSACTION_TYPES.RESERVE,
        amount: '0.00',
        balanceAfter: '102165.00',
        reservedAfter: '218.50',
        refType: TRANSACTION_REF_TYPES.ORDER,
        refId: openBuyWipro._id,
        description: 'Reserved $145.00 for BUY LIMIT 25 WIPRO @ $5.80',
        sequence: 18,
        createdAt: open2At,
      },
    );

    await Transaction.insertMany(txDocs, { session });
    await Holding.insertMany(
      DEMO_HOLDINGS.map((h) => ({ ...h, userId })),
      { session },
    );
    await Portfolio.updateOne(
      { userId },
      {
        $set: {
          cash: '102165.00',
          reservedCash: '218.50',
          realizedPnl: '49.00',
          netAdjustments: '7500.00',
        },
      },
      { session },
    );
  });

  return { seeded: true };
}

async function main() {
  const env = loadEnvOrExit();
  let devReplSet = null;
  try {
    await connectDb(env.MONGODB_URI, {
      nodeEnv: env.NODE_ENV,
      serverSelectionTimeoutMS: 2000,
    });
  } catch (err) {
    if (env.NODE_ENV !== 'development') throw err;
    logger.warn('External MongoDB unavailable; running seed against embedded MongoMemoryReplSet.');
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    devReplSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger', name: 'rs0' },
    });
    await connectDb(devReplSet.getUri('tradex_dev'), { nodeEnv: env.NODE_ENV });
  }

  try {
    const { seedStocksAndSettings } = await import('./seedStocks.js');
    const { seedDemoTraderIfMissing } = await import('./seedAdmin.js');
    const stocksResult = await seedStocksAndSettings();
    const demoResult = await seedDemoTraderIfMissing();
    logger.info({ stocksResult, demoResult }, 'Demo trader database seed finished');
  } finally {
    await disconnectDb();
    if (devReplSet) {
      await devReplSet.stop();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    logger.error({ err }, 'Demo seeding failed');
    process.exit(1);
  });
}

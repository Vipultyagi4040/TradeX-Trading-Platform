import mongoose from 'mongoose';
import { runInTransaction } from '../../src/config/db.js';
import {
  AUDIT_ACTIONS,
  ORDER_SIDES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PRICE_SOURCES,
  TRANSACTION_TYPES,
} from '../../src/constants/orderStatus.js';
import { ACTOR_ROLES, ROLES } from '../../src/constants/roles.js';
import {
  AuditLog,
  Holding,
  Order,
  Portfolio,
  RefreshToken,
  Stock,
  Trade,
  Transaction,
  User,
} from '../../src/models/index.js';
import { seedAdminBootstrap } from '../../src/scripts/seedAdmin.js';
import {
  DEFAULT_SETTINGS,
  DEFAULT_STOCKS,
  seedStocksAndSettings,
} from '../../src/scripts/seedStocks.js';
import { syncAllIndexesAndValidators } from '../../src/scripts/syncIndexes.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';

describe('Database models, indexes, $jsonSchema, transactions, and seeds', () => {
  beforeAll(async () => {
    await startTestDb('tradex_models_test');
    await syncAllIndexesAndValidators();
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  test('verifies unique indexes on users (email & case-insensitive username)', async () => {
    const u1 = await User.create({
      email: 'Alice@Example.com',
      username: 'AliceTrader',
      displayName: 'Alice\u0007',
      passwordHash: 'argon2id$dummyhash',
    });

    expect(u1.email).toBe('alice@example.com');
    expect(u1.displayName).toBe('Alice');
    const serialized = u1.toJSON();
    expect(serialized.passwordHash).toBeUndefined();
    expect(serialized.failedLoginCount).toBeUndefined();
    expect(serialized.__v).toBeUndefined();

    await expect(
      User.create({
        email: 'alice@example.com',
        username: 'AnotherUser',
        displayName: 'Bob',
        passwordHash: 'argon2id$dummyhash',
      }),
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      User.create({
        email: 'bob@example.com',
        username: 'alicetrader',
        displayName: 'Bob',
        passwordHash: 'argon2id$dummyhash',
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  test('rejects invalid documents via Mongoose validation and $jsonSchema', async () => {
    const userId = new mongoose.Types.ObjectId();

    await expect(
      Portfolio.create({
        userId,
        cash: '100.00',
        reservedCash: '150.00',
        startingCash: '1000.00',
      }),
    ).rejects.toThrow(/reservedCash cannot exceed cash/);

    await expect(
      Holding.create({
        userId,
        symbol: 'AAPL',
        quantity: 5,
        lockedQuantity: 6,
        avgCost: '100.0000',
        totalCost: '500.0000',
      }),
    ).rejects.toThrow(/lockedQuantity cannot exceed quantity/);

    await expect(
      Order.create({
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.MARKET,
        quantity: 10,
        limitPrice: '150.0000',
      }),
    ).rejects.toThrow(/limitPrice is not allowed on MARKET orders/);

    await expect(
      Order.create({
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.LIMIT,
        quantity: 10,
      }),
    ).rejects.toThrow(/limitPrice is required for LIMIT orders/);

    await expect(
      Stock.create({
        symbol: 'AAPL',
        name: 'Apple Inc.',
        logoUrl: 'http://insecure.example.com/logo.png',
      }),
    ).rejects.toThrow(/https URL/);

    // Direct raw collection write bypassing Mongoose must still fail via MongoDB $jsonSchema
    await expect(
      mongoose.connection.db.collection('portfolios').insertOne({
        userId,
        cash: mongoose.Types.Decimal128.fromString('-1.00'),
        reservedCash: mongoose.Types.Decimal128.fromString('0.00'),
        startingCash: mongoose.Types.Decimal128.fromString('1000.00'),
      }),
    ).rejects.toThrow(/Document failed validation/);
  });

  test('enforces sparse/partial idempotencyKey index and Decimal128 string serialization', async () => {
    const userId = new mongoose.Types.ObjectId();

    const o1 = await Order.create({
      userId,
      symbol: 'AAPL',
      side: ORDER_SIDES.BUY,
      type: ORDER_TYPES.MARKET,
      quantity: 5,
    });
    const o2 = await Order.create({
      userId,
      symbol: 'MSFT',
      side: ORDER_SIDES.BUY,
      type: ORDER_TYPES.MARKET,
      quantity: 2,
    });
    expect(o1._id).toBeDefined();
    expect(o2._id).toBeDefined();

    const o3 = await Order.create({
      userId,
      symbol: 'AAPL',
      side: ORDER_SIDES.BUY,
      type: ORDER_TYPES.LIMIT,
      quantity: 10,
      limitPrice: '185.5000',
      status: ORDER_STATUSES.OPEN,
      reservedAmount: '1855.00',
      idempotencyKey: 'idem-key-12345', // gitleaks:allow
    });

    const o3Json = o3.toJSON();
    expect(o3Json.limitPrice).toBe('185.5000');
    expect(o3Json.reservedAmount).toBe('1855.00');
    expect(o3Json.executionLock).toBeUndefined();

    await expect(
      Order.create({
        userId,
        symbol: 'AAPL',
        side: ORDER_SIDES.BUY,
        type: ORDER_TYPES.LIMIT,
        quantity: 10,
        limitPrice: '185.5000',
        idempotencyKey: 'idem-key-12345', // gitleaks:allow
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  test('enforces immutability on Trade, Transaction, and AuditLog', async () => {
    const userId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();

    const trade = await Trade.create({
      orderId,
      userId,
      symbol: 'AAPL',
      side: ORDER_SIDES.BUY,
      quantity: 10,
      price: '190.1234',
      notional: '1901.23',
      commission: '0.00',
      priceSource: PRICE_SOURCES.SIMULATED,
      executionId: 'exec-1',
    });

    const tx = await Transaction.create({
      userId,
      type: TRANSACTION_TYPES.INITIAL_CREDIT,
      amount: '100000.00',
      balanceAfter: '100000.00',
      reservedAfter: '0.00',
      sequence: 1,
    });

    const log = await AuditLog.create({
      actorId: userId,
      actorRole: ACTOR_ROLES.USER,
      action: AUDIT_ACTIONS.LOGIN_SUCCESS,
    });

    await expect(Trade.updateOne({ _id: trade._id }, { $set: { quantity: 99 } })).rejects.toThrow(
      /immutable/,
    );
    await expect(Transaction.deleteOne({ _id: tx._id })).rejects.toThrow(/immutable/);
    await expect(
      AuditLog.findOneAndUpdate({ _id: log._id }, { $set: { action: AUDIT_ACTIONS.LOGOUT } }),
    ).rejects.toThrow(/immutable/);

    // RefreshToken strips sensitive token hashes in toJSON
    const rt = await RefreshToken.create({
      userId,
      familyId: 'fam-1',
      tokenHash: 'sha256-hash-value',
      expiresAt: new Date(Date.now() + 60000),
      absoluteExpiresAt: new Date(Date.now() + 86400000),
      ipHash: 'hmac-ip',
    });
    expect(rt.toJSON().tokenHash).toBeUndefined();
    expect(rt.toJSON().ipHash).toBeUndefined();
  });

  test('rolls back MongoDB transaction cleanly on mid-transaction failure', async () => {
    const userId = new mongoose.Types.ObjectId();

    await expect(
      runInTransaction(async (session) => {
        await Portfolio.create(
          [
            {
              userId,
              cash: '1000.00',
              reservedCash: '0.00',
              startingCash: '1000.00',
            },
          ],
          { session },
        );
        throw new Error('Simulated failure mid-transaction');
      }),
    ).rejects.toThrow(/Simulated failure/);

    const found = await Portfolio.findOne({ userId });
    expect(found).toBeNull();
  });

  test('seeds stocks/settings idempotently and bootstraps admin once', async () => {
    const res1 = await seedStocksAndSettings();
    const res2 = await seedStocksAndSettings();
    expect(res1.stocksCount).toBe(DEFAULT_STOCKS.length);
    expect(res2.settingsCount).toBe(DEFAULT_SETTINGS.length);
    expect(await Stock.countDocuments()).toBe(DEFAULT_STOCKS.length);

    await expect(
      seedAdminBootstrap({
        email: 'admin@tradex.local',
        password: 'short',
      }),
    ).rejects.toThrow(/weak or uses a placeholder/);

    const created = await seedAdminBootstrap({
      email: 'admin@tradex.local',
      password: 'Str0ng!Admin#BootstrapPass99',
    });
    expect(created.email).toBe('admin@tradex.local');

    const adminDoc = await User.findById(created.userId).select('+passwordHash');
    expect(adminDoc.role).toBe(ROLES.ADMIN);
    expect(adminDoc.passwordHash.startsWith('$argon2id$')).toBe(true);

    const portfolio = await Portfolio.findOne({ userId: adminDoc._id });
    expect(portfolio.toJSON().cash).toBe('100000.00');

    const ledger = await Transaction.findOne({ userId: adminDoc._id, sequence: 1 });
    expect(ledger.type).toBe(TRANSACTION_TYPES.INITIAL_CREDIT);

    await expect(
      seedAdminBootstrap({
        email: 'admin2@tradex.local',
        password: 'AnotherStr0ng!Password99',
      }),
    ).rejects.toThrow(/already exists/);
  });
});

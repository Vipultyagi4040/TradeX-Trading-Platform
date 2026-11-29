import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import argon2 from 'argon2';
import { connectDb, disconnectDb, runInTransaction } from '../config/db.js';
import { isWeakOrPlaceholderSecret, loadEnvOrExit } from '../config/env.js';
import { logger } from '../config/logger.js';
import { TRANSACTION_REF_TYPES, TRANSACTION_TYPES } from '../constants/orderStatus.js';
import { ROLES, USER_STATUSES } from '../constants/roles.js';
import { Portfolio, Transaction, User } from '../models/index.js';
import { seedDemoPortfolioActivity } from './seedDemoData.js';

async function createSeededAccount({
  email,
  password,
  username,
  displayName,
  role,
  startingCash = '100000.00',
  initialTxCreatedAt = new Date(),
  argon2Options = { memoryCost: 19456, timeCost: 2, parallelism: 1 },
}) {
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: argon2Options.memoryCost,
    timeCost: argon2Options.timeCost,
    parallelism: argon2Options.parallelism,
  });

  return runInTransaction(async (session) => {
    const [createdUser] = await User.create(
      [
        {
          email: email.toLowerCase().trim(),
          username,
          displayName,
          passwordHash,
          role,
          status: USER_STATUSES.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      ],
      { session },
    );

    await Portfolio.create(
      [
        {
          userId: createdUser._id,
          cash: startingCash,
          reservedCash: '0.00',
          startingCash,
          realizedPnl: '0.00',
          netAdjustments: '0.00',
          version: 0,
        },
      ],
      { session },
    );

    await Transaction.create(
      [
        {
          userId: createdUser._id,
          type: TRANSACTION_TYPES.INITIAL_CREDIT,
          amount: startingCash,
          balanceAfter: startingCash,
          reservedAfter: '0.00',
          refType: TRANSACTION_REF_TYPES.SYSTEM,
          description: 'Initial virtual cash credit',
          sequence: 1,
          createdAt: initialTxCreatedAt,
        },
      ],
      { session },
    );

    return {
      userId: createdUser._id.toString(),
      email: createdUser.email,
    };
  });
}

/**
 * Bootstraps the initial ADMIN account from env vars (PRD Sections 7 & 27).
 * Refuses weak/missing credentials and refuses to run if any ADMIN already exists.
 */
export async function seedAdminBootstrap({
  email,
  password,
  startingCash = '100000.00',
  argon2Options = { memoryCost: 19456, timeCost: 2, parallelism: 1 },
}) {
  if (!email || !password) {
    throw new Error('ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD are required');
  }
  if (password.length < 12 || password.length > 128 || isWeakOrPlaceholderSecret(password)) {
    throw new Error(
      'ADMIN_BOOTSTRAP_PASSWORD is weak or uses a placeholder; provide 12-128 strong characters',
    );
  }

  const existingAdmin = await User.findOne({ role: ROLES.ADMIN }).select('_id').lean();
  if (existingAdmin) {
    throw new Error('An ADMIN account already exists; bootstrap refused');
  }

  return createSeededAccount({
    email,
    password,
    username: 'tradex_admin',
    displayName: 'Platform Admin',
    role: ROLES.ADMIN,
    startingCash,
    argon2Options,
  });
}

/**
 * Idempotently ensures the standard demo trader account exists in local development.
 */
export async function seedDemoTraderIfMissing({
  email = 'trader@example.com',
  password = 'TraderPassword123!',
  startingCash = '100000.00',
  argon2Options = { memoryCost: 19456, timeCost: 2, parallelism: 1 },
} = {}) {
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail }).select('_id').lean();
  if (existing) {
    await seedDemoPortfolioActivity(existing._id.toString());
    return { userId: existing._id.toString(), email: normalizedEmail, existed: true };
  }

  const created = await createSeededAccount({
    email: normalizedEmail,
    password,
    username: 'demo_trader',
    displayName: 'Demo Trader',
    role: ROLES.USER,
    startingCash,
    initialTxCreatedAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
    argon2Options,
  });
  await seedDemoPortfolioActivity(created.userId);
  return { ...created, existed: false };
}

async function main() {
  const env = loadEnvOrExit();
  await connectDb(env.MONGODB_URI, { nodeEnv: env.NODE_ENV });
  try {
    const result = await seedAdminBootstrap({
      email: env.ADMIN_BOOTSTRAP_EMAIL,
      password: env.ADMIN_BOOTSTRAP_PASSWORD,
      argon2Options: {
        memoryCost: env.ARGON2_MEMORY_KIB,
        timeCost: env.ARGON2_TIME_COST,
        parallelism: env.ARGON2_PARALLELISM,
      },
    });
    logger.info(
      { userId: result.userId },
      'Bootstrap admin created; remove bootstrap password from env',
    );
  } finally {
    await disconnectDb();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    logger.error({ err }, 'Admin bootstrap failed');
    process.exit(1);
  });
}

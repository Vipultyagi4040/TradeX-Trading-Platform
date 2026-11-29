import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { connectDb, disconnectDb } from '../config/db.js';
import { loadEnvOrExit } from '../config/env.js';
import { logger } from '../config/logger.js';
import {
  AuditLog,
  EmailVerification,
  Holding,
  Notification,
  Order,
  PasswordReset,
  Portfolio,
  RefreshToken,
  Setting,
  Stock,
  Trade,
  Transaction,
  User,
  Watchlist,
  applySchemaValidators,
} from '../models/index.js';

const ALL_MODELS = [
  User,
  Stock,
  Portfolio,
  Holding,
  Order,
  Trade,
  Transaction,
  Watchlist,
  RefreshToken,
  PasswordReset,
  EmailVerification,
  AuditLog,
  Notification,
  Setting,
];

/**
 * Synchronizes all Mongoose indexes and applies MongoDB `$jsonSchema` validators.
 * @returns {Promise<void>}
 */
export async function syncAllIndexesAndValidators() {
  await applySchemaValidators();
  for (const Model of ALL_MODELS) {
    await Model.syncIndexes();
  }
}

async function main() {
  const env = loadEnvOrExit();
  await connectDb(env.MONGODB_URI, { nodeEnv: env.NODE_ENV });
  try {
    await syncAllIndexesAndValidators();
    logger.info('Synchronized all model indexes and $jsonSchema validators');
  } finally {
    await disconnectDb();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    logger.error({ err }, 'Index sync failed');
    process.exit(1);
  });
}

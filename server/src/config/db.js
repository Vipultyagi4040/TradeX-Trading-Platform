import mongoose from 'mongoose';
import { extractMongoDbName } from './env.js';
import { logger } from './logger.js';

const TRANSIENT_LABELS = ['TransientTransactionError', 'UnknownTransactionCommitResult'];
const MAX_TX_RETRIES = 3;

let connectionListenersRegistered = false;

/**
 * Registers idempotent runtime error and lifecycle listeners on `mongoose.connection`.
 */
function registerConnectionListeners() {
  if (connectionListenersRegistered) return;
  connectionListenersRegistered = true;

  mongoose.connection.on('error', (err) => {
    logger.error({ err: err.message }, 'MongoDB connection error');
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn({ db: mongoose.connection.name || null }, 'MongoDB disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info({ db: mongoose.connection.name || null }, 'MongoDB reconnected');
  });
}

/**
 * Returns the current MongoDB topology type (`Single`, `ReplicaSetWithPrimary`, etc.).
 * @returns {string | null}
 */
export function getMongoTopologyType() {
  return mongoose.connection?.client?.topology?.description?.type || null;
}

/**
 * Verifies the test-database safety guard: in test mode the DB name must end with `_test`.
 * @param {string} uri
 * @param {string} [nodeEnv=process.env.NODE_ENV]
 */
export function assertSafeDatabaseUri(uri, nodeEnv = process.env.NODE_ENV) {
  if (!uri || typeof uri !== 'string') {
    throw new Error('MONGODB_URI is required to connect to MongoDB');
  }
  const dbName = extractMongoDbName(uri);
  if (!dbName) {
    throw new Error('MONGODB_URI must specify a database name');
  }
  if (nodeEnv === 'test' && !dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to connect in test mode: database "${dbName}" does not end with "_test"`,
    );
  }
}

/**
 * Connects Mongoose to MongoDB with strict query filtering, timeouts, and TLS in production.
 * @param {string} uri
 * @param {{ nodeEnv?: string, serverSelectionTimeoutMS?: number, socketTimeoutMS?: number }} [options]
 * @returns {Promise<typeof mongoose>}
 */
export async function connectDb(uri, options = {}) {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  assertSafeDatabaseUri(uri, nodeEnv);

  mongoose.set('strictQuery', true);
  mongoose.set('sanitizeFilter', true);
  registerConnectionListeners();

  const isAtlasSrv = uri.startsWith('mongodb+srv://');
  const connectOptions = {
    serverSelectionTimeoutMS: options.serverSelectionTimeoutMS ?? 5000,
    socketTimeoutMS: options.socketTimeoutMS ?? 45000,
    autoIndex: nodeEnv !== 'production',
  };

  if (isAtlasSrv || nodeEnv === 'production') {
    connectOptions.tls = true;
  }

  try {
    await mongoose.connect(uri, connectOptions);
  } catch (err) {
    logger.error({ err: err.message, db: extractMongoDbName(uri) }, 'Failed to connect to MongoDB');
    throw err;
  }

  logger.info(
    { db: mongoose.connection.name, topology: getMongoTopologyType() || 'unknown' },
    'Connected to MongoDB',
  );
  return mongoose;
}

/**
 * Disconnects Mongoose cleanly.
 * @returns {Promise<void>}
 */
export async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Executes a callback inside a MongoDB ACID transaction with retry on transient errors.
 * Falls back to direct execution when connected to a standalone (`Single`) local MongoDB server.
 * @template T
 * @param {(session: import('mongoose').ClientSession | undefined) => Promise<T>} work
 * @returns {Promise<T>}
 */
export async function runInTransaction(work) {
  if (getMongoTopologyType() === 'Single') {
    return work(undefined);
  }

  const session = await mongoose.startSession();
  try {
    let lastError;
    for (let attempt = 1; attempt <= MAX_TX_RETRIES; attempt += 1) {
      try {
        let result;
        await session.withTransaction(async () => {
          result = await work(session);
        });
        return result;
      } catch (err) {
        lastError = err;
        const isTransient =
          typeof err?.hasErrorLabel === 'function' &&
          TRANSIENT_LABELS.some((label) => err.hasErrorLabel(label));
        if (!isTransient || attempt === MAX_TX_RETRIES) {
          throw err;
        }
      }
    }
    throw lastError;
  } finally {
    await session.endSession();
  }
}

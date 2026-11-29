import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../../src/config/db.js';

let replSet;

/**
 * Starts an isolated replica-set test database ending with `_test`.
 * Uses serverSelectionTimeoutMS: 30000 and Mongoose autoIndex.
 * @param {string} [dbName='tradex_phase3_test']
 * @returns {Promise<string>}
 */
export async function startTestDb(dbName = 'tradex_phase3_test') {
  if (!dbName.endsWith('_test')) {
    throw new Error(`Test database name "${dbName}" must end with "_test"`);
  }
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri(dbName);
  await connectDb(uri, {
    nodeEnv: 'test',
    serverSelectionTimeoutMS: 30000,
  });
  return uri;
}

/**
 * Tears down the test database connection and stops MongoMemoryReplSet.
 */
export async function stopTestDb() {
  await disconnectDb();
  if (replSet) {
    await replSet.stop();
    replSet = undefined;
  }
}

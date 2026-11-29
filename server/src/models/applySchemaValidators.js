import mongoose from 'mongoose';
import {
  ORDER_SIDE_VALUES,
  ORDER_STATUS_VALUES,
  ORDER_TYPE_VALUES,
  TRANSACTION_TYPE_VALUES,
} from '../constants/orderStatus.js';
import { ROLE_VALUES, USER_STATUS_VALUES } from '../constants/roles.js';

/**
 * MongoDB collection-level `$jsonSchema` validators for defense-in-depth (PRD Section 17).
 * Enforces non-negative balances/quantities and enum invariants directly in MongoDB.
 */
export const COLLECTION_VALIDATORS = {
  users: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['email', 'username', 'displayName', 'passwordHash', 'role', 'status'],
      properties: {
        email: { bsonType: 'string', maxLength: 254 },
        username: { bsonType: 'string', minLength: 3, maxLength: 30 },
        role: { enum: ROLE_VALUES },
        status: { enum: USER_STATUS_VALUES },
      },
    },
  },
  portfolios: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'cash', 'reservedCash', 'startingCash'],
      properties: {
        cash: { bsonType: 'decimal', minimum: 0 },
        reservedCash: { bsonType: 'decimal', minimum: 0 },
        startingCash: { bsonType: 'decimal', minimum: 0 },
      },
    },
  },
  holdings: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'symbol', 'quantity', 'lockedQuantity', 'avgCost', 'totalCost'],
      properties: {
        quantity: { bsonType: ['int', 'long', 'double'], minimum: 0 },
        lockedQuantity: { bsonType: ['int', 'long', 'double'], minimum: 0 },
        avgCost: { bsonType: 'decimal', minimum: 0 },
        totalCost: { bsonType: 'decimal', minimum: 0 },
      },
    },
  },
  orders: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'symbol', 'side', 'type', 'quantity', 'status'],
      properties: {
        side: { enum: ORDER_SIDE_VALUES },
        type: { enum: ORDER_TYPE_VALUES },
        status: { enum: ORDER_STATUS_VALUES },
        quantity: { bsonType: ['int', 'long', 'double'], minimum: 1, maximum: 1000000 },
        filledQuantity: { bsonType: ['int', 'long', 'double'], minimum: 0 },
      },
    },
  },
  trades: {
    $jsonSchema: {
      bsonType: 'object',
      required: [
        'orderId',
        'userId',
        'symbol',
        'side',
        'quantity',
        'price',
        'notional',
        'executionId',
      ],
      properties: {
        side: { enum: ORDER_SIDE_VALUES },
        quantity: { bsonType: ['int', 'long', 'double'], minimum: 1 },
        price: { bsonType: 'decimal', minimum: 0 },
        notional: { bsonType: 'decimal', minimum: 0 },
      },
    },
  },
  transactions: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'type', 'amount', 'balanceAfter', 'reservedAfter', 'sequence'],
      properties: {
        type: { enum: TRANSACTION_TYPE_VALUES },
        balanceAfter: { bsonType: 'decimal', minimum: 0 },
        reservedAfter: { bsonType: 'decimal', minimum: 0 },
        sequence: { bsonType: ['int', 'long', 'double'], minimum: 1 },
      },
    },
  },
};

/**
 * Ensures collections exist and applies `$jsonSchema` validators with `validationLevel: 'strict'`.
 * @param {import('mongoose').Connection} [connection=mongoose.connection]
 * @returns {Promise<void>}
 */
export async function applySchemaValidators(connection = mongoose.connection) {
  const db = connection.db;
  if (!db) {
    throw new Error('Database connection is not ready');
  }
  const existing = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existing.map((c) => c.name));

  for (const [collectionName, validator] of Object.entries(COLLECTION_VALIDATORS)) {
    const modCommand = {
      collMod: collectionName,
      validator,
      validationLevel: 'strict',
      validationAction: 'error',
    };
    if (!existingNames.has(collectionName)) {
      try {
        await db.createCollection(collectionName, {
          validator,
          validationLevel: 'strict',
          validationAction: 'error',
        });
      } catch (err) {
        // Collection may have been auto-created concurrently by Mongoose autoIndex
        if (err?.code === 48) {
          await db.command(modCommand);
        } else {
          throw err;
        }
      }
    } else {
      await db.command(modCommand);
    }
  }
}

import { describe, expect, test } from '@jest/globals';
import mongoose from 'mongoose';
import * as modelsIndex from '../../src/models/index.js';
import {
  applySchemaValidators,
  COLLECTION_VALIDATORS,
} from '../../src/models/applySchemaValidators.js';
import { decimalField, stripControlChars } from '../../src/models/helpers.js';
import { Holding } from '../../src/models/Holding.model.js';
import { Order } from '../../src/models/Order.model.js';
import { Portfolio } from '../../src/models/Portfolio.model.js';
import { Stock } from '../../src/models/Stock.model.js';
import { placeOrderSchema } from '../../src/validators/order.validator.js';
import { updateProfileSchema } from '../../src/validators/user.validator.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';

describe('Models Index, Schema Validators, Helpers & Model Invariants', () => {
  beforeAll(async () => {
    await startTestDb('tradex_models_and_index_test');
  });

  afterAll(async () => {
    await stopTestDb();
  });

  describe('models/index.js barrel exports', () => {
    test('exports all 14 models and schema validator utilities', () => {
      expect(modelsIndex.User).toBeDefined();
      expect(modelsIndex.Stock).toBeDefined();
      expect(modelsIndex.Portfolio).toBeDefined();
      expect(modelsIndex.Holding).toBeDefined();
      expect(modelsIndex.Order).toBeDefined();
      expect(modelsIndex.Trade).toBeDefined();
      expect(modelsIndex.Transaction).toBeDefined();
      expect(modelsIndex.Watchlist).toBeDefined();
      expect(modelsIndex.RefreshToken).toBeDefined();
      expect(modelsIndex.PasswordReset).toBeDefined();
      expect(modelsIndex.EmailVerification).toBeDefined();
      expect(modelsIndex.AuditLog).toBeDefined();
      expect(modelsIndex.Notification).toBeDefined();
      expect(modelsIndex.Setting).toBeDefined();
      expect(modelsIndex.applySchemaValidators).toBe(applySchemaValidators);
      expect(modelsIndex.COLLECTION_VALIDATORS).toBe(COLLECTION_VALIDATORS);
    });
  });

  describe('models/helpers.js', () => {
    test('stripControlChars returns non-strings unmodified', () => {
      expect(stripControlChars(null)).toBeNull();
      expect(stripControlChars(undefined)).toBeUndefined();
      expect(stripControlChars(12345)).toBe(12345);
      expect(stripControlChars({ foo: 'bar' })).toEqual({ foo: 'bar' });
    });

    test('stripControlChars strips ASCII control characters from strings', () => {
      const dirty = 'Hello\u0000\u0007World\u001F!\u007F';
      expect(stripControlChars(dirty)).toBe('HelloWorld!');
    });

    test('decimalField setter handles null and undefined safely', () => {
      const field = decimalField({ scale: 2, required: false });
      expect(field.set(null)).toBeNull();
      expect(field.set(undefined)).toBeUndefined();
    });

    test('decimalField validator handles minZero and null values', () => {
      const requiredField = decimalField({ scale: 2, required: true, minZero: true });
      expect(requiredField.validate.validator(null)).toBe(false);

      const optionalField = decimalField({ scale: 2, required: false, minZero: true });
      expect(optionalField.validate.validator(null)).toBe(true);
      expect(optionalField.validate.validator(undefined)).toBe(true);
      expect(optionalField.validate.validator('-5.00')).toBe(false);
      expect(optionalField.validate.validator('10.00')).toBe(true);
    });
  });

  describe('Stock.model.js logoUrl validation', () => {
    test('accepts valid https URLs, rejects non-https and malformed URLs', async () => {
      const validStock = new Stock({
        symbol: 'TSTV',
        name: 'Valid Stock',
        currency: 'USD',
        logoUrl: 'https://example.com/logo.png',
      });
      await expect(validStock.validate()).resolves.toBeUndefined();

      const emptyLogoStock = new Stock({
        symbol: 'TSTE',
        name: 'Empty Logo Stock',
        currency: 'USD',
        logoUrl: '',
      });
      await expect(emptyLogoStock.validate()).resolves.toBeUndefined();

      const httpStock = new Stock({
        symbol: 'TSTH',
        name: 'HTTP Stock',
        currency: 'USD',
        logoUrl: 'http://example.com/logo.png',
      });
      await expect(httpStock.validate()).rejects.toThrow(/logoUrl must be a valid https URL/);

      const malformedStock = new Stock({
        symbol: 'TSTM',
        name: 'Malformed URL Stock',
        currency: 'USD',
        logoUrl: 'not_a_valid_url',
      });
      await expect(malformedStock.validate()).rejects.toThrow(/logoUrl must be a valid https URL/);
    });
  });

  describe('Holding.model.js lockedQuantity invariant', () => {
    test('rejects holding when lockedQuantity exceeds quantity', async () => {
      const invalidHolding = new Holding({
        userId: new mongoose.Types.ObjectId(),
        symbol: 'AAPL',
        quantity: 10,
        lockedQuantity: 15,
        avgCost: '150.0000',
        totalCost: '1500.0000',
      });
      await expect(invalidHolding.validate()).rejects.toThrow(
        /lockedQuantity cannot exceed quantity/,
      );
    });
  });

  describe('Portfolio.model.js reservedCash invariant', () => {
    test('rejects portfolio when reservedCash exceeds cash', async () => {
      const invalidPortfolio = new Portfolio({
        userId: new mongoose.Types.ObjectId(),
        cash: '500.00',
        reservedCash: '600.00',
        startingCash: '1000.00',
      });
      await expect(invalidPortfolio.validate()).rejects.toThrow(/reservedCash cannot exceed cash/);
    });
  });

  describe('Order.model.js order rules validation', () => {
    test('rejects LIMIT orders with limitPrice <= 0', async () => {
      const zeroPriceOrder = new Order({
        userId: new mongoose.Types.ObjectId(),
        symbol: 'AAPL',
        side: 'BUY',
        type: 'LIMIT',
        quantity: 10,
        limitPrice: '0.0000',
        status: 'OPEN',
      });
      await expect(zeroPriceOrder.validate()).rejects.toThrow(/limitPrice must be > 0/);
    });

    test('rejects MARKET orders when limitPrice is provided', async () => {
      const marketWithLimit = new Order({
        userId: new mongoose.Types.ObjectId(),
        symbol: 'AAPL',
        side: 'BUY',
        type: 'MARKET',
        quantity: 10,
        limitPrice: '150.0000',
        status: 'PENDING',
      });
      await expect(marketWithLimit.validate()).rejects.toThrow(
        /limitPrice is not allowed on MARKET orders/,
      );
    });

    test('rejects orders when filledQuantity exceeds quantity', async () => {
      const overfilledOrder = new Order({
        userId: new mongoose.Types.ObjectId(),
        symbol: 'AAPL',
        side: 'BUY',
        type: 'MARKET',
        quantity: 5,
        filledQuantity: 10,
        status: 'OPEN',
      });
      await expect(overfilledOrder.validate()).rejects.toThrow(
        /filledQuantity cannot exceed quantity/,
      );
    });
  });

  describe('applySchemaValidators error handling', () => {
    test('throws if database connection is not ready', async () => {
      const fakeConnection = { db: null };
      await expect(applySchemaValidators(fakeConnection)).rejects.toThrow(
        /Database connection is not ready/,
      );
    });

    test('rethrows non-code-48 errors when creating collections', async () => {
      const fakeDb = {
        listCollections: () => ({
          toArray: async () => [],
        }),
        createCollection: async () => {
          const err = new Error('Disk full');
          err.code = 1234;
          throw err;
        },
        command: async () => {},
      };
      await expect(applySchemaValidators({ db: fakeDb })).rejects.toThrow('Disk full');
    });

    test('handles code 48 (already exists) by running collMod', async () => {
      const commandsRun = [];
      const fakeDb = {
        listCollections: () => ({
          toArray: async () => [],
        }),
        createCollection: async () => {
          const err = new Error('Collection already exists');
          err.code = 48;
          throw err;
        },
        command: async (cmd) => {
          commandsRun.push(cmd);
        },
      };
      await expect(applySchemaValidators({ db: fakeDb })).resolves.toBeUndefined();
      expect(commandsRun.length).toBe(Object.keys(COLLECTION_VALIDATORS).length);
    });
  });

  describe('Validators edge cases', () => {
    test('order.validator.js enforces limitPrice presence and absence per order type', () => {
      const limitWithoutPrice = placeOrderSchema.safeParse({
        symbol: 'AAPL',
        side: 'BUY',
        type: 'LIMIT',
        quantity: 5,
      });
      expect(limitWithoutPrice.success).toBe(false);
      expect(limitWithoutPrice.error.issues[0].message).toBe(
        'limitPrice is required for LIMIT orders',
      );

      const marketWithPrice = placeOrderSchema.safeParse({
        symbol: 'AAPL',
        side: 'BUY',
        type: 'MARKET',
        quantity: 5,
        limitPrice: '150.00',
      });
      expect(marketWithPrice.success).toBe(false);
      expect(marketWithPrice.error.issues[0].message).toBe(
        'limitPrice must not be provided for MARKET orders',
      );
    });

    test('user.validator.js rejects updateProfile when no updatable fields provided', () => {
      const emptyUpdate = updateProfileSchema.safeParse({});
      expect(emptyUpdate.success).toBe(false);
      expect(emptyUpdate.error.issues[0].message).toBe(
        'At least one updatable field must be provided',
      );

      const validUpdate = updateProfileSchema.safeParse({ displayName: 'New Name' });
      expect(validUpdate.success).toBe(true);

      const themeUpdate = updateProfileSchema.safeParse({ preferences: { theme: 'dark' } });
      expect(themeUpdate.success).toBe(true);
    });
  });
});

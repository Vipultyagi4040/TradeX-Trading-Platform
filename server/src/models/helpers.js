import mongoose from 'mongoose';
import { CASH_SCALE, PRICE_SCALE, fromDecimal128, toDecimal128 } from '../utils/money.js';

/**
 * Strips ASCII control characters from user-supplied text fields.
 * @param {unknown} value
 * @returns {unknown}
 */
export function stripControlChars(value) {
  if (typeof value !== 'string') return value;
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

/**
 * Creates a Mongoose Decimal128 field definition with string getter/setter.
 * @param {{ scale?: 2 | 4, required?: boolean, defaultValue?: string, minZero?: boolean }} [opts]
 * @returns {object}
 */
export function decimalField({
  scale = CASH_SCALE,
  required = false,
  defaultValue,
  minZero = false,
} = {}) {
  const def = {
    type: mongoose.Schema.Types.Decimal128,
    required,
    get: (val) => fromDecimal128(val, scale),
    set: (val) => {
      if (val === null || val === undefined) return val;
      return toDecimal128(val, scale);
    },
  };
  if (defaultValue !== undefined) {
    def.default = () => toDecimal128(defaultValue, scale);
  }
  if (minZero) {
    def.validate = {
      validator: (val) => {
        if (val === null || val === undefined) return !required;
        return Number(val.toString()) >= 0;
      },
      message: 'Monetary value must be >= 0',
    };
  }
  return def;
}

export function cashDecimalField(opts = {}) {
  return decimalField({ scale: CASH_SCALE, ...opts });
}

export function priceDecimalField(opts = {}) {
  return decimalField({ scale: PRICE_SCALE, ...opts });
}

/**
 * Configures standard JSON/Object serialization transforms stripping `__v` and sensitive fields.
 * @param {import('mongoose').Schema} schema
 * @param {string[]} [sensitiveFields=[]]
 */
export function configureSchemaSerialization(schema, sensitiveFields = []) {
  const transform = (_doc, ret) => {
    delete ret.__v;
    for (const field of sensitiveFields) {
      delete ret[field];
    }
    return ret;
  };
  schema.set('toJSON', { getters: true, virtuals: false, transform });
  schema.set('toObject', { getters: true, virtuals: false, transform });
}

/**
 * Enforces append-only immutability on Mongoose schemas (`trades`, `transactions`, `auditlogs`).
 * @param {import('mongoose').Schema} schema
 * @param {string} entityName
 */
export function attachImmutableHooks(schema, entityName) {
  const blockedOps = [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'replaceOne',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
  ];
  for (const op of blockedOps) {
    schema.pre(op, function blockMutation() {
      throw new Error(`${entityName} records are immutable and cannot be modified or deleted`);
    });
  }
}

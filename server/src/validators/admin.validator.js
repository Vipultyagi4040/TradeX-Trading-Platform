import { z } from 'zod';
import {
  AUDIT_ACTION_VALUES,
  ORDER_SIDE_VALUES,
  ORDER_STATUS_VALUES,
} from '../constants/orderStatus.js';
import { ROLES, USER_STATUSES } from '../constants/roles.js';
import { toDecimal } from '../utils/money.js';
import { SYMBOL_PARAM_RE } from './market.validator.js';

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;
const POSITIVE_CASH_RE = /^(?:\d+|\d+\.\d{1,2})$/;
const SIGNED_NONZERO_CASH_RE = /^-?(?:\d+|\d+\.\d{1,2})$/;
const MAX_SINGLE_BALANCE_ADJUSTMENT = '10000000.00';

export const adminReauthSchema = z
  .object({
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export const adminUserIdParamsSchema = z
  .object({
    id: z.string().trim().regex(OBJECT_ID_RE, 'Invalid user ID'),
  })
  .strict();

export const adminSymbolParamsSchema = z
  .object({
    symbol: z
      .string()
      .trim()
      .regex(SYMBOL_PARAM_RE, 'Symbol must be 1-10 letters, dots, or hyphens')
      .transform((s) => s.toUpperCase()),
  })
  .strict();

export const adminListUsersQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(80).optional(),
    status: z
      .enum([USER_STATUSES.ACTIVE, USER_STATUSES.SUSPENDED, USER_STATUSES.DEACTIVATED])
      .optional(),
    role: z.enum([ROLES.USER, ROLES.ADMIN]).optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const adminUpdateUserStatusSchema = z
  .object({
    status: z.enum([USER_STATUSES.ACTIVE, USER_STATUSES.SUSPENDED]),
    reason: z.string().trim().min(3, 'Reason must be at least 3 characters').max(500),
  })
  .strict();

export const adminUpdateUserRoleSchema = z
  .object({
    role: z.enum([ROLES.USER, ROLES.ADMIN]),
    password: z.string().min(1).max(128).optional(),
  })
  .strict();

export const adminAdjustBalanceSchema = z
  .object({
    amount: z
      .string()
      .trim()
      .regex(SIGNED_NONZERO_CASH_RE, 'Amount must be a decimal string with up to 2 decimals')
      .refine((v) => !toDecimal(v).isZero(), 'Adjustment amount must be non-zero')
      .refine(
        (v) => toDecimal(v).abs().lte(MAX_SINGLE_BALANCE_ADJUSTMENT),
        'Adjustment amount cannot exceed 10,000,000.00',
      ),
    reason: z.string().trim().min(3, 'Reason must be at least 3 characters').max(300),
  })
  .strict();

export const adminListStocksQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(50).optional(),
    sector: z.string().trim().min(1).max(60).optional(),
    isActive: z.enum(['true', 'false']).optional(),
    isTradable: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const adminCreateStockSchema = z
  .object({
    symbol: z
      .string()
      .trim()
      .regex(SYMBOL_PARAM_RE, 'Symbol must be 1-10 letters, dots, or hyphens')
      .transform((s) => s.toUpperCase()),
    name: z.string().trim().min(1).max(120),
    exchange: z.string().trim().min(1).max(30).optional(),
    sector: z.string().trim().min(1).max(60).optional(),
    industry: z.string().trim().min(1).max(80).optional(),
    currency: z
      .string()
      .trim()
      .length(3)
      .transform((s) => s.toUpperCase())
      .default('USD'),
    isActive: z.boolean().default(true),
    isTradable: z.boolean().default(true),
    providerSymbol: z.string().trim().min(1).max(20).optional(),
    logoUrl: z
      .string()
      .trim()
      .url()
      .max(512)
      .refine((v) => v.startsWith('https://'), 'logoUrl must use https')
      .optional(),
  })
  .strict();

export const adminUpdateStockSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    exchange: z.string().trim().min(1).max(30).optional(),
    sector: z.string().trim().min(1).max(60).optional(),
    industry: z.string().trim().min(1).max(80).optional(),
    isActive: z.boolean().optional(),
    isTradable: z.boolean().optional(),
    providerSymbol: z.string().trim().min(1).max(20).optional(),
    logoUrl: z
      .string()
      .trim()
      .url()
      .max(512)
      .refine((v) => v.startsWith('https://'), 'logoUrl must use https')
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable stock field must be provided',
  });

export const adminToggleStockTradingSchema = z
  .object({
    isTradable: z.boolean(),
    reason: z.string().trim().min(3, 'Reason must be at least 3 characters').max(500),
    password: z.string().min(1).max(128).optional(),
  })
  .strict();

export const adminListOrdersQuerySchema = z
  .object({
    userId: z.string().trim().regex(OBJECT_ID_RE, 'Invalid user ID').optional(),
    status: z.enum(ORDER_STATUS_VALUES).optional(),
    symbol: z
      .string()
      .trim()
      .regex(SYMBOL_PARAM_RE, 'Invalid symbol')
      .transform((s) => s.toUpperCase())
      .optional(),
    side: z.enum(ORDER_SIDE_VALUES).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const adminListAuditLogsQuerySchema = z
  .object({
    actorId: z.string().trim().regex(OBJECT_ID_RE, 'Invalid actor ID').optional(),
    action: z.enum(AUDIT_ACTION_VALUES).optional(),
    targetType: z.string().trim().min(1).max(64).optional(),
    targetId: z.string().trim().min(1).max(128).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const SETTING_KEYS = Object.freeze([
  'startingCash',
  'commission',
  'orderMaxGtcDays',
  'staleQuoteSeconds',
  'registrationEnabled',
  'marketHoursOverride',
  'paperTradingSimulationMode',
  'suspiciousNotionalThreshold',
]);

export const adminUpdateSettingsSchema = z
  .object({
    startingCash: z
      .string()
      .trim()
      .regex(POSITIVE_CASH_RE, 'startingCash must be a non-negative 2-decimal string')
      .refine((v) => Number(v) > 0, 'startingCash must be positive')
      .optional(),
    commission: z
      .string()
      .trim()
      .regex(POSITIVE_CASH_RE, 'commission must be a non-negative 2-decimal string')
      .optional(),
    orderMaxGtcDays: z.number().int().min(1).max(365).optional(),
    staleQuoteSeconds: z.number().int().min(5).max(3600).optional(),
    registrationEnabled: z.boolean().optional(),
    marketHoursOverride: z.enum(['default', 'always_open', 'always_closed']).optional(),
    paperTradingSimulationMode: z.boolean().optional(),
    suspiciousNotionalThreshold: z
      .string()
      .trim()
      .regex(
        POSITIVE_CASH_RE,
        'suspiciousNotionalThreshold must be a non-negative 2-decimal string',
      )
      .refine((v) => Number(v) > 0, 'suspiciousNotionalThreshold must be positive')
      .optional(),
    password: z.string().min(1).max(128).optional(),
  })
  .strict()
  .refine((data) => SETTING_KEYS.some((key) => data[key] !== undefined), {
    message: 'At least one valid setting must be provided',
  });

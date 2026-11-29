import { z } from 'zod';

const PLACEHOLDER_PATTERNS = [
  /^REPLACE_ME/i,
  /^changeme$/i,
  /^secret$/i,
  /^default$/i,
  /^password$/i,
  /^AdminPass123!$/i,
  /^TraderPassword123!$/i,
  /^(.)\1{15,}$/,
];

/**
 * Extracts the database name from a MongoDB connection URI.
 * @param {string} uri - MongoDB URI (`mongodb://...` or `mongodb+srv://...`).
 * @returns {string} Database name, or empty string if absent.
 */
export function extractMongoDbName(uri) {
  if (typeof uri !== 'string') return '';
  const withoutQuery = uri.split('?')[0];
  const schemeEnd = withoutQuery.indexOf('://');
  if (schemeEnd === -1) return '';
  const afterScheme = withoutQuery.slice(schemeEnd + 3);
  const slashIdx = afterScheme.indexOf('/');
  if (slashIdx === -1) return '';
  return afterScheme.slice(slashIdx + 1).trim();
}

/**
 * Checks whether a secret looks like a placeholder or low-entropy string.
 * @param {string} value
 * @returns {boolean}
 */
export function isWeakOrPlaceholderSecret(value) {
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value.trim()));
}

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z
    .string({ required_error: 'MONGODB_URI is required' })
    .trim()
    .refine(
      (val) => val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'),
      'MONGODB_URI must start with mongodb:// or mongodb+srv://',
    ),
  JWT_ACCESS_SECRET: z
    .string({ required_error: 'JWT_ACCESS_SECRET is required' })
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ISSUER: z.string().trim().min(1, 'JWT_ISSUER is required'),
  JWT_AUDIENCE: z.string().trim().min(1, 'JWT_AUDIENCE is required'),
  ACCESS_TOKEN_TTL: z
    .string()
    .trim()
    .regex(/^\d+[smh]$/, 'ACCESS_TOKEN_TTL must use s, m, or h units (e.g., 15m)')
    .default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  REFRESH_TOKEN_MAX_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  COOKIE_DOMAIN: z.string().trim().optional().default(''),
  CSRF_SECRET: z
    .string({ required_error: 'CSRF_SECRET is required' })
    .min(32, 'CSRF_SECRET must be at least 32 characters'),
  HMAC_IP_SECRET: z
    .string({ required_error: 'HMAC_IP_SECRET is required' })
    .min(32, 'HMAC_IP_SECRET must be at least 32 characters'),
  CORS_ORIGINS: z.string().trim().min(1, 'CORS_ORIGINS is required'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(20).optional(),
  MARKET_PROVIDER: z.enum(['mock', 'finnhub', 'twelvedata', 'alphavantage']).default('mock'),
  MARKET_API_KEY: z.string().trim().optional().default(''),
  MARKET_API_BASE_URL: z.string().trim().optional().default(''),
  MARKET_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).default(60),
  STALE_QUOTE_SECONDS: z.coerce.number().int().min(5).max(3600).default(60),
  PAPER_TRADING_SIMULATION_MODE: booleanString,
  SMTP_HOST: z.string().trim().optional().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional().default(1025),
  SMTP_USER: z.string().trim().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  EMAIL_FROM: z.string().trim().optional().default('noreply@tradex.local'),
  APP_BASE_URL: z.string().url().default('http://localhost:5173'),
  REQUIRE_EMAIL_VERIFICATION: booleanString,
  ADMIN_BOOTSTRAP_EMAIL: z.string().email().optional(),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().optional(),
  REDIS_URL: z.string().trim().optional().default(''),
  SENTRY_DSN: z.string().trim().optional().default(''),
  SWAGGER_ENABLED: z.enum(['true', 'false']).optional(),
  SWAGGER_AUTH_USER: z.string().trim().optional().default(''),
  SWAGGER_AUTH_PASS: z.string().optional().default(''),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  ARGON2_MEMORY_KIB: z.coerce.number().int().min(19456).default(19456),
  ARGON2_TIME_COST: z.coerce.number().int().min(2).default(2),
  ARGON2_PARALLELISM: z.coerce.number().int().min(1).default(1),
});

function validateDatabaseTarget(data, errors) {
  const dbName = extractMongoDbName(data.MONGODB_URI);
  if (!dbName) {
    errors.push('MONGODB_URI must include a database name');
  } else if (data.NODE_ENV === 'test' && !dbName.endsWith('_test')) {
    errors.push(`Test DB guard: in NODE_ENV=test, database name "${dbName}" must end with "_test"`);
  }
  return dbName;
}

function validateCorsOrigins(rawOrigins, errors) {
  const corsOrigins = rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (corsOrigins.length === 0 || corsOrigins.includes('*')) {
    errors.push('CORS_ORIGINS must be an explicit allow-list and cannot contain "*"');
    return corsOrigins;
  }

  for (const origin of corsOrigins) {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        errors.push(`CORS_ORIGINS entry "${origin}" must use http or https`);
      }
    } catch {
      errors.push(`CORS_ORIGINS entry "${origin}" is not a valid URL`);
    }
  }
  return corsOrigins;
}

function validateProductionRules(data, corsOrigins, swaggerEnabled, errors) {
  if (data.NODE_ENV !== 'production') return;

  const secretFields = ['JWT_ACCESS_SECRET', 'CSRF_SECRET', 'HMAC_IP_SECRET'];
  for (const field of ['ADMIN_BOOTSTRAP_PASSWORD', 'SWAGGER_AUTH_PASS']) {
    if (data[field]) secretFields.push(field);
  }
  for (const field of secretFields) {
    if (isWeakOrPlaceholderSecret(data[field])) {
      errors.push(`${field} must not use placeholder or weak values in production`);
    }
  }
  if (data.TRUST_PROXY_HOPS === undefined) {
    errors.push('TRUST_PROXY_HOPS is required in production');
  }
  if (!data.APP_BASE_URL.startsWith('https://')) {
    errors.push('APP_BASE_URL must use https:// in production');
  }
  if (corsOrigins.some((origin) => !origin.startsWith('https://'))) {
    errors.push('CORS_ORIGINS entries must use https:// in production');
  }
  if (data.REQUIRE_EMAIL_VERIFICATION && (!data.SMTP_HOST || !data.EMAIL_FROM)) {
    errors.push('SMTP_HOST and EMAIL_FROM are required when email verification is enabled');
  }
  if (swaggerEnabled && (!data.SWAGGER_AUTH_USER || !data.SWAGGER_AUTH_PASS)) {
    errors.push('Swagger in production requires SWAGGER_AUTH_USER and SWAGGER_AUTH_PASS');
  }
}

/**
 * Validates and normalizes environment variables. Throws with details on invalid config.
 * @param {Record<string, string | undefined>} [rawEnv=process.env]
 * @returns {object} Validated configuration object.
 */
export function validateEnv(rawEnv = process.env) {
  const parsed = baseEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const messages = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n- ${messages.join('\n- ')}`);
  }

  const data = parsed.data;
  const errors = [];

  if (data.REFRESH_TOKEN_MAX_DAYS < data.REFRESH_TOKEN_TTL_DAYS) {
    errors.push('REFRESH_TOKEN_MAX_DAYS must be >= REFRESH_TOKEN_TTL_DAYS');
  }

  const dbName = validateDatabaseTarget(data, errors);
  const corsOrigins = validateCorsOrigins(data.CORS_ORIGINS, errors);

  if (data.MARKET_PROVIDER !== 'mock') {
    if (!data.MARKET_API_KEY || isWeakOrPlaceholderSecret(data.MARKET_API_KEY)) {
      errors.push(`MARKET_API_KEY is required when MARKET_PROVIDER=${data.MARKET_PROVIDER}`);
    }
  }

  const swaggerEnabled =
    data.SWAGGER_ENABLED !== undefined
      ? data.SWAGGER_ENABLED === 'true'
      : data.NODE_ENV !== 'production';

  validateProductionRules(data, corsOrigins, swaggerEnabled, errors);

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
  }

  return Object.freeze({
    ...data,
    CORS_ORIGINS_LIST: Object.freeze(corsOrigins),
    TRUST_PROXY_HOPS: data.TRUST_PROXY_HOPS ?? 0,
    SWAGGER_ENABLED: swaggerEnabled,
    MONGODB_DB_NAME: dbName,
  });
}

/**
 * Validates env at process startup and terminates with exit code 1 if invalid.
 * @param {Record<string, string | undefined>} [rawEnv=process.env]
 * @returns {object}
 */
export function loadEnvOrExit(rawEnv = process.env) {
  try {
    return validateEnv(rawEnv);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

export function buildTestEnv(overrides = {}) {
  return {
    NODE_ENV: 'test',
    PORT: 5000,
    MONGODB_URI: 'mongodb://localhost:27017/tradex_test?replicaSet=rs0',
    MONGODB_DB_NAME: 'tradex_test',
    JWT_ACCESS_SECRET: 'test_jwt_access_secret_at_least_32_characters_long_1234',
    JWT_ISSUER: 'tradex-api',
    JWT_AUDIENCE: 'tradex-client',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 7,
    REFRESH_TOKEN_MAX_DAYS: 30,
    COOKIE_DOMAIN: '',
    CSRF_SECRET: 'test_csrf_secret_at_least_32_characters_long_5678', // gitleaks:allow
    HMAC_IP_SECRET: 'test_hmac_ip_secret_at_least_32_characters_long_9012',
    CORS_ORIGINS: 'http://localhost:5173',
    CORS_ORIGINS_LIST: ['http://localhost:5173'],
    TRUST_PROXY_HOPS: 0,
    MARKET_PROVIDER: 'mock',
    MARKET_API_KEY: '',
    MARKET_API_BASE_URL: '',
    MARKET_RATE_LIMIT_PER_MIN: 60,
    STALE_QUOTE_SECONDS: 60,
    SMTP_HOST: '',
    SMTP_PORT: 1025,
    SMTP_USER: '',
    SMTP_PASS: '',
    EMAIL_FROM: 'noreply@tradex.local',
    APP_BASE_URL: 'http://localhost:5173',
    REQUIRE_EMAIL_VERIFICATION: false,
    REDIS_URL: '',
    SENTRY_DSN: '',
    SWAGGER_ENABLED: false,
    SWAGGER_AUTH_USER: '',
    SWAGGER_AUTH_PASS: '',
    LOG_LEVEL: 'silent',
    ARGON2_MEMORY_KIB: 19456,
    ARGON2_TIME_COST: 2,
    ARGON2_PARALLELISM: 1,
    ...overrides,
  };
}

const FORBIDDEN_RESPONSE_KEYS = new Set([
  'passwordHash',
  'tokenHash',
  'replacedByHash',
  'ipHash',
  'stack',
  'failedLoginCount',
  'lockUntil',
]);

/**
 * Deep-scans an API response payload to ensure no secret/internal field leaks (AC-SEC-1).
 * @param {unknown} payload
 * @param {string[]} [secretValues]
 */
export function assertNoSensitiveLeak(payload, secretValues = []) {
  const serialized = JSON.stringify(payload);
  for (const secret of secretValues) {
    if (secret && serialized.includes(secret)) {
      throw new Error('Response leaked a secret value');
    }
  }

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (FORBIDDEN_RESPONSE_KEYS.has(k)) {
        throw new Error(`Response leaked forbidden field "${k}"`);
      }
      walk(v);
    }
  }
  walk(payload);
}

import { assertSafeDatabaseUri } from '../../src/config/db.js';
import { extractMongoDbName, validateEnv } from '../../src/config/env.js';

const VALID_SECRET_A = 'a9f4c2e8b1d7039562841f3e7c9a0d2b4e6f8a1c3d5e7f90'; // gitleaks:allow
const VALID_SECRET_B = 'b8e3d1f7a0c6928451730e2d6b8f9c1a3d5e7f9012345678'; // gitleaks:allow
const VALID_SECRET_C = 'c7d2e0f6b9a5817340629d1c5a7e8b0f2c4d6e8a01234567'; // gitleaks:allow

function buildValidEnv(overrides = {}) {
  return {
    NODE_ENV: 'test',
    PORT: '5000',
    MONGODB_URI: 'mongodb://localhost:27017/tradex_test?replicaSet=rs0',
    JWT_ACCESS_SECRET: VALID_SECRET_A,
    JWT_ISSUER: 'tradex-api',
    JWT_AUDIENCE: 'tradex-client',
    CSRF_SECRET: VALID_SECRET_B,
    HMAC_IP_SECRET: VALID_SECRET_C,
    CORS_ORIGINS: 'http://localhost:5173',
    MARKET_PROVIDER: 'mock',
    APP_BASE_URL: 'http://localhost:5173',
    ...overrides,
  };
}

describe('config/env.js & test-DB guard', () => {
  test('extracts database name cleanly from Mongo URIs', () => {
    expect(extractMongoDbName('mongodb://localhost:27017/tradex_dev?replicaSet=rs0')).toBe(
      'tradex_dev',
    );
    expect(extractMongoDbName('mongodb+srv://user:pass@cluster.mongodb.net/tradex_prod')).toBe(
      'tradex_prod',
    );
    expect(extractMongoDbName('mongodb://localhost:27017')).toBe('');
  });

  test('accepts valid test configuration', () => {
    const env = validateEnv(buildValidEnv());
    expect(env.NODE_ENV).toBe('test');
    expect(env.MONGODB_DB_NAME).toBe('tradex_test');
    expect(env.CORS_ORIGINS_LIST).toEqual(['http://localhost:5173']);
    expect(env.SWAGGER_ENABLED).toBe(true);
  });

  test('enforces test-DB guard when NODE_ENV=test', () => {
    expect(() =>
      validateEnv(buildValidEnv({ MONGODB_URI: 'mongodb://localhost:27017/tradex_dev' })),
    ).toThrow(/must end with "_test"/);

    expect(() => assertSafeDatabaseUri('mongodb://localhost:27017/tradex_prod', 'test')).toThrow(
      /does not end with "_test"/,
    );

    expect(() => assertSafeDatabaseUri('', 'test')).toThrow(/MONGODB_URI is required/);
  });

  test('rejects missing or short secrets (< 32 chars)', () => {
    expect(() => validateEnv(buildValidEnv({ JWT_ACCESS_SECRET: undefined }))).toThrow(
      /JWT_ACCESS_SECRET/,
    );
    expect(() => validateEnv(buildValidEnv({ CSRF_SECRET: 'too-short' }))).toThrow(/CSRF_SECRET/);
  });

  test('rejects placeholder secrets, wildcard CORS, http APP_BASE_URL, and missing proxy hops in production', () => {
    expect(() =>
      validateEnv(
        buildValidEnv({
          NODE_ENV: 'production',
          MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/tradex_prod',
          JWT_ACCESS_SECRET: 'REPLACE_ME_JWT_ACCESS_SECRET_MIN_32_BYTES',
          APP_BASE_URL: 'http://app.tradex.example',
          CORS_ORIGINS: '*',
        }),
      ),
    ).toThrow(/Invalid environment configuration/);
  });

  test('accepts strict production configuration with Swagger disabled by default', () => {
    const env = validateEnv(
      buildValidEnv({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/tradex_prod',
        APP_BASE_URL: 'https://app.tradex.example',
        CORS_ORIGINS: 'https://app.tradex.example',
        TRUST_PROXY_HOPS: '1',
      }),
    );
    expect(env.SWAGGER_ENABLED).toBe(false);
    expect(env.TRUST_PROXY_HOPS).toBe(1);
  });

  test('requires MARKET_API_KEY when MARKET_PROVIDER is not mock', () => {
    expect(() =>
      validateEnv(buildValidEnv({ MARKET_PROVIDER: 'finnhub', MARKET_API_KEY: '' })),
    ).toThrow(/MARKET_API_KEY/);
  });

  test('rejects multi-day ACCESS_TOKEN_TTL, non-HTTPS CORS origins, and placeholder bootstrap/swagger passwords in production', () => {
    expect(() => validateEnv(buildValidEnv({ ACCESS_TOKEN_TTL: '30d' }))).toThrow(
      /ACCESS_TOKEN_TTL/,
    );
    expect(() =>
      validateEnv(
        buildValidEnv({
          NODE_ENV: 'production',
          MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/tradex_prod',
          APP_BASE_URL: 'https://app.tradex.example',
          CORS_ORIGINS: 'http://insecure.tradex.example',
          TRUST_PROXY_HOPS: '1',
          ADMIN_BOOTSTRAP_PASSWORD: 'AdminPass123!',
          SWAGGER_ENABLED: 'true',
          SWAGGER_AUTH_USER: 'docs',
          SWAGGER_AUTH_PASS: 'changeme',
        }),
      ),
    ).toThrow(/Invalid environment configuration/);
  });
});

import pino from 'pino';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-admin-reauth"]',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.passwordHash',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.reauthToken',
  '*.secret',
  '*.JWT_ACCESS_SECRET',
  '*.CSRF_SECRET',
  '*.HMAC_IP_SECRET',
  '*.MARKET_API_KEY',
  '*.SMTP_PASS',
  '*.SWAGGER_AUTH_PASS',
  '*.ADMIN_BOOTSTRAP_PASSWORD',
  '*.MONGODB_URI',
  '*.REDIS_URL',
  '*.SENTRY_DSN',
];

/**
 * Creates a structured JSON logger with automatic secret/PII redaction.
 * @param {{ level?: string, enabled?: boolean }} [options]
 * @returns {import('pino').Logger}
 */
export function createLogger({ level = 'info', enabled = true } = {}) {
  return pino({
    level,
    enabled,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    base: { service: 'tradex-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export const logger = createLogger({
  level: process.env.LOG_LEVEL || 'info',
  enabled: process.env.NODE_ENV !== 'test',
});

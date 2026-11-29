const ALLOWED_METHODS = ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'];
const ALLOWED_HEADERS = [
  'Content-Type',
  'Authorization',
  'X-Requested-With',
  'X-CSRF-Token',
  'Idempotency-Key',
];
const EXPOSED_HEADERS = [
  'RateLimit-Limit',
  'RateLimit-Remaining',
  'RateLimit-Reset',
  'Retry-After',
];

/**
 * Builds strict CORS options from the configured allow-list (PRD Section 21.1.D).
 * Never reflects arbitrary Origins and never uses `*` with credentials.
 * @param {readonly string[]} allowedOrigins
 * @returns {import('cors').CorsOptions}
 */
export function buildCorsOptions(allowedOrigins) {
  const allowSet = new Set(allowedOrigins);

  return {
    origin(origin, callback) {
      // Requests with no Origin (same-origin curl/server-to-server) get no CORS headers
      if (!origin) {
        return callback(null, false);
      }
      if (allowSet.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ALLOWED_METHODS,
    allowedHeaders: ALLOWED_HEADERS,
    exposedHeaders: EXPOSED_HEADERS,
    maxAge: 600,
    optionsSuccessStatus: 204,
  };
}

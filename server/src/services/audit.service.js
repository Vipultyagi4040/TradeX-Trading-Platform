import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { hmacIp } from '../utils/crypto.js';

const SENSITIVE_META_KEYS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
]);

function sanitizeMetadata(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return {};
  const clean = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_META_KEYS.has(k)) continue;
    clean[k] = v && typeof v === 'object' && !Array.isArray(v) ? sanitizeMetadata(v) : v;
  }
  return clean;
}

export const auditService = {
  /**
   * Records an append-only audit log entry with sanitized metadata and HMAC-hashed IP.
   * @param {{
   *   actorId?: string | null,
   *   actorRole: string,
   *   action: string,
   *   targetType?: string,
   *   targetId?: string,
   *   metadata?: object,
   *   requestId?: string,
   *   ip?: string,
   *   userAgent?: string,
   *   hmacSecret?: string,
   *   session?: import('mongoose').ClientSession
   * }} params
   */
  async record({
    actorId = null,
    actorRole,
    action,
    targetType,
    targetId,
    metadata = {},
    requestId,
    ip,
    userAgent,
    hmacSecret,
    session,
  }) {
    return auditLogRepository.create(
      {
        actorId,
        actorRole,
        action,
        targetType,
        targetId,
        metadata: sanitizeMetadata(metadata),
        requestId,
        ipHash: hmacSecret ? hmacIp(ip, hmacSecret) : undefined,
        userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 256) : undefined,
      },
      session,
    );
  },
};

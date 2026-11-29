import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import zxcvbn from 'zxcvbn';

const ALLOWED_JWT_ALGS = ['HS256'];
const JWT_CLOCK_TOLERANCE_SEC = 5;

let cachedDummyHashPromise;

/**
 * Generates a cryptographically random opaque token (256-bit default) encoded as base64url.
 * @param {number} [numBytes=32]
 * @returns {string}
 */
export function generateOpaqueToken(numBytes = 32) {
  return randomBytes(numBytes).toString('base64url');
}

/**
 * Computes a lowercase hex SHA-256 digest of a token or payload.
 * @param {string} value
 * @returns {string}
 */
export function sha256Hex(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Hashes an IP address using HMAC-SHA256 so raw client IPs are not stored in DB logs/tokens.
 * @param {string | undefined} ip
 * @param {string} secret
 * @returns {string}
 */
export function hmacIp(ip, secret) {
  return createHmac('sha256', secret)
    .update(ip || 'unknown', 'utf8')
    .digest('hex');
}

/**
 * Constant-time UTF-8 string comparison.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function safeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Signs a stateless HMAC-protected CSRF token (`nonce.signature`).
 * @param {string} secret
 * @returns {string}
 */
export function generateCsrfToken(secret) {
  const nonce = randomBytes(16).toString('base64url');
  const sig = createHmac('sha256', secret).update(nonce, 'utf8').digest('base64url');
  return `${nonce}.${sig}`;
}

/**
 * Verifies an HMAC-signed CSRF token.
 * @param {string} token
 * @param {string} secret
 * @returns {boolean}
 */
export function verifyCsrfToken(token, secret) {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const expectedSig = createHmac('sha256', secret).update(parts[0], 'utf8').digest('base64url');
  return safeEqualStrings(parts[1], expectedSig);
}

/**
 * Hashes a password using Argon2id with configured cost parameters (PRD 10.1).
 * @param {string} password
 * @param {{ ARGON2_MEMORY_KIB?: number, ARGON2_TIME_COST?: number, ARGON2_PARALLELISM?: number }} [env]
 * @returns {Promise<string>}
 */
export async function hashPassword(password, env = {}) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: env.ARGON2_MEMORY_KIB ?? 19456,
    timeCost: env.ARGON2_TIME_COST ?? 2,
    parallelism: env.ARGON2_PARALLELISM ?? 1,
  });
}

/**
 * Verifies a plaintext password against an Argon2id hash.
 * @param {string} hash
 * @param {string} password
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(hash, password) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/**
 * Performs a dummy Argon2id verification when a login email is unknown to equalize timing.
 * @param {string} password
 * @param {object} [env]
 * @returns {Promise<void>}
 */
export async function verifyDummyPassword(password, env = {}) {
  if (!cachedDummyHashPromise) {
    cachedDummyHashPromise = hashPassword('TradeX!Dummy#TimingEqualizer99', env);
  }
  const dummyHash = await cachedDummyHashPromise;
  await verifyPassword(dummyHash, password);
}

/**
 * Checks whether an existing Argon2 hash should be upgraded to current parameters.
 * @param {string} hash
 * @param {{ ARGON2_MEMORY_KIB?: number, ARGON2_TIME_COST?: number, ARGON2_PARALLELISM?: number }} [env]
 * @returns {boolean}
 */
export function passwordNeedsRehash(hash, env = {}) {
  return argon2.needsRehash(hash, {
    type: argon2.argon2id,
    memoryCost: env.ARGON2_MEMORY_KIB ?? 19456,
    timeCost: env.ARGON2_TIME_COST ?? 2,
    parallelism: env.ARGON2_PARALLELISM ?? 1,
  });
}

/**
 * Evaluates password strength via zxcvbn (minimum score >= 3, length 12-128 per PRD 10.1).
 * @param {string} password
 * @param {string[]} [userInputs=[]]
 * @returns {{ ok: boolean, score: number, feedback: string }}
 */
export function checkPasswordStrength(password, userInputs = []) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return { ok: false, score: 0, feedback: 'Password must be 12 to 128 characters long' };
  }
  const result = zxcvbn(password, userInputs.filter(Boolean));
  if (result.score < 3) {
    const suggestion =
      result.feedback?.warning ||
      result.feedback?.suggestions?.[0] ||
      'Choose a less predictable passphrase';
    return { ok: false, score: result.score, feedback: suggestion };
  }
  return { ok: true, score: result.score, feedback: '' };
}

/**
 * Signs a short-lived JWT access token (`HS256` with iss, aud, sub, jti, role, tv).
 * @param {{ userId: string, role: string, tokenVersion: number }} subject
 * @param {{ JWT_ACCESS_SECRET: string, JWT_ISSUER: string, JWT_AUDIENCE: string, ACCESS_TOKEN_TTL: string }} env
 * @returns {{ token: string, jti: string }}
 */
export function signAccessToken({ userId, role, tokenVersion }, env) {
  const jti = randomUUID();
  const token = jwt.sign({ role, tv: tokenVersion }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    subject: userId,
    jwtid: jti,
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
  return { token, jti };
}

/**
 * Verifies a JWT access token strictly against algorithm allow-list, issuer, audience, and expiry.
 * @param {string} token
 * @param {{ JWT_ACCESS_SECRET: string, JWT_ISSUER: string, JWT_AUDIENCE: string }} env
 * @returns {import('jsonwebtoken').JwtPayload}
 */
export function verifyAccessToken(token, env) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ALLOWED_JWT_ALGS,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    clockTolerance: JWT_CLOCK_TOLERANCE_SEC,
  });
  if (!payload || typeof payload !== 'object' || !payload.sub || !payload.jti) {
    throw new Error('Malformed access token claims');
  }
  return payload;
}

/**
 * Signs a short-lived (5-minute) admin step-up re-authentication JWT (PRD Section 10.1).
 * @param {string} userId
 * @param {{ JWT_ACCESS_SECRET: string, JWT_ISSUER: string, JWT_AUDIENCE: string }} env
 * @returns {{ token: string, expiresIn: number }}
 */
export function signAdminReauthToken(userId, env) {
  const token = jwt.sign({ purpose: 'admin_reauth' }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    issuer: env.JWT_ISSUER,
    audience: `${env.JWT_AUDIENCE}:admin-reauth`,
    subject: userId,
    jwtid: randomUUID(),
    expiresIn: 300,
  });
  return { token, expiresIn: 300 };
}

/**
 * Verifies an admin re-authentication JWT against algorithm allow-list, issuer, and dedicated audience.
 * @param {string} token
 * @param {{ JWT_ACCESS_SECRET: string, JWT_ISSUER: string, JWT_AUDIENCE: string }} env
 * @returns {import('jsonwebtoken').JwtPayload}
 */
export function verifyAdminReauthToken(token, env) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ALLOWED_JWT_ALGS,
    issuer: env.JWT_ISSUER,
    audience: `${env.JWT_AUDIENCE}:admin-reauth`,
    clockTolerance: JWT_CLOCK_TOLERANCE_SEC,
  });
  if (
    !payload ||
    typeof payload !== 'object' ||
    !payload.sub ||
    payload.purpose !== 'admin_reauth'
  ) {
    throw new Error('Invalid admin re-authentication token');
  }
  return payload;
}

import { randomUUID } from 'node:crypto';
import { runInTransaction } from '../config/db.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import {
  AUDIT_ACTIONS,
  TRANSACTION_REF_TYPES,
  TRANSACTION_TYPES,
} from '../constants/orderStatus.js';
import { ACTOR_ROLES, ROLES, USER_STATUSES } from '../constants/roles.js';
import { Portfolio, Setting, Transaction } from '../models/index.js';
import { refreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { tokenRepository } from '../repositories/token.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';
import {
  checkPasswordStrength,
  generateOpaqueToken,
  hashPassword,
  hmacIp,
  passwordNeedsRehash,
  sha256Hex,
  signAccessToken,
  verifyDummyPassword,
  verifyPassword,
} from '../utils/crypto.js';

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_MINUTES_SCHEDULE = [1, 2, 5, 15];
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Returns refresh-token cookie name and flags aligned with ADR-003 Option A.
 * Production uses `__Host-tx_rt` with `Path=/`, `HttpOnly`, `Secure`, `SameSite=Strict`, and no `Domain`.
 * @param {object} env
 */
export function getRefreshCookieConfig(env) {
  const isProd = env.NODE_ENV === 'production';
  return {
    name: isProd ? '__Host-tx_rt' : 'tx_rt',
    options: {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict',
      path: '/',
      maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    },
  };
}

function getLockoutDurationMs(failedCount) {
  const idx = Math.min(failedCount - LOCKOUT_THRESHOLD, LOCKOUT_MINUTES_SCHEDULE.length - 1);
  return LOCKOUT_MINUTES_SCHEDULE[Math.max(0, idx)] * 60 * 1000;
}

function buildLockoutError(retryAfterSeconds) {
  const err = new AppError(
    ERROR_CODES.RATE_LIMITED,
    429,
    'Account temporarily locked due to repeated failed login attempts',
  );
  err.retryAfterSeconds = retryAfterSeconds;
  return err;
}

/**
 * Creates the Authentication Service handling registration, login/lockout,
 * JWT issuance, refresh rotation with reuse detection, password reset, and sessions.
 * @param {{ env: object, auditService: object, emailService: object }} deps
 */
export function createAuthService({ env, auditService, emailService, realtime = null }) {
  const argon2Opts = {
    ARGON2_MEMORY_KIB: env.ARGON2_MEMORY_KIB,
    ARGON2_TIME_COST: env.ARGON2_TIME_COST,
    ARGON2_PARALLELISM: env.ARGON2_PARALLELISM,
  };

  async function resolveActorRole(userId) {
    try {
      const u = await userRepository.findSafeById(userId);
      return u?.role || ACTOR_ROLES.USER;
    } catch {
      return ACTOR_ROLES.USER;
    }
  }

  async function issueRefreshSession({ userId, context, session }) {
    const rawRefresh = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawRefresh);
    const familyId = randomUUID();
    const now = Date.now();
    const expiresAt = new Date(now + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
    const absoluteExpiresAt = new Date(now + env.REFRESH_TOKEN_MAX_DAYS * 24 * 60 * 60 * 1000);

    await refreshTokenRepository.create(
      {
        userId,
        familyId,
        tokenHash,
        expiresAt,
        absoluteExpiresAt,
        userAgent: context.userAgent?.slice(0, 256),
        ipHash: hmacIp(context.ip, env.HMAC_IP_SECRET),
      },
      session,
    );
    return { rawRefresh, familyId };
  }

  return {
    async register(input, context) {
      const regSetting = await Setting.findOne({ key: 'registrationEnabled' }).lean();
      if (regSetting && regSetting.value === false) {
        throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'New registrations are currently disabled');
      }

      const strength = checkPasswordStrength(input.password, [
        input.email,
        input.username,
        input.displayName,
      ]);
      if (!strength.ok) {
        throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, strength.feedback, [
          { field: 'password', message: strength.feedback },
        ]);
      }

      const existing = await userRepository.existsByEmailOrUsername(input.email, input.username);
      if (existing) {
        if (env.REQUIRE_EMAIL_VERIFICATION) {
          return {
            verificationRequired: true,
            message: 'If your details are eligible, check your email to verify your account.',
          };
        }
        throw new AppError(
          ERROR_CODES.CONFLICT,
          409,
          'An account with this email or username already exists',
        );
      }

      const startingCashSetting = await Setting.findOne({ key: 'startingCash' }).lean();
      const startingCash =
        typeof startingCashSetting?.value === 'string' ? startingCashSetting.value : '100000.00';

      const passwordHash = await hashPassword(input.password, argon2Opts);
      const rawVerifyToken = env.REQUIRE_EMAIL_VERIFICATION ? generateOpaqueToken(32) : null;

      const created = await runInTransaction(async (session) => {
        const user = await userRepository.createUser(
          {
            email: input.email,
            username: input.username,
            displayName: input.displayName,
            passwordHash,
            role: ROLES.USER,
            status: USER_STATUSES.ACTIVE,
            emailVerifiedAt: env.REQUIRE_EMAIL_VERIFICATION ? null : new Date(),
          },
          session,
        );

        await Portfolio.create(
          [
            {
              userId: user._id,
              cash: startingCash,
              reservedCash: '0.00',
              startingCash,
              realizedPnl: '0.00',
              netAdjustments: '0.00',
              version: 0,
            },
          ],
          { session },
        );

        await Transaction.create(
          [
            {
              userId: user._id,
              type: TRANSACTION_TYPES.INITIAL_CREDIT,
              amount: startingCash,
              balanceAfter: startingCash,
              reservedAfter: '0.00',
              refType: TRANSACTION_REF_TYPES.SYSTEM,
              description: 'Initial virtual cash credit',
              sequence: 1,
            },
          ],
          { session },
        );

        if (rawVerifyToken) {
          await tokenRepository.createEmailVerification(
            {
              userId: user._id,
              tokenHash: sha256Hex(rawVerifyToken),
              expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
            },
            session,
          );
        }

        return user;
      });

      if (rawVerifyToken) {
        await emailService.sendEmailVerification({ to: created.email, token: rawVerifyToken });
        return {
          verificationRequired: true,
          user: created.toJSON(),
          message: 'Check your email to verify your account.',
        };
      }

      const { token: accessToken } = signAccessToken(
        {
          userId: created._id.toString(),
          role: created.role,
          tokenVersion: created.tokenVersion,
        },
        env,
      );
      const { rawRefresh } = await issueRefreshSession({
        userId: created._id,
        context,
      });

      return {
        verificationRequired: false,
        user: created.toJSON(),
        accessToken,
        expiresIn: env.ACCESS_TOKEN_TTL,
        refreshToken: rawRefresh,
      };
    },

    async login(input, context) {
      const user = await userRepository.findByEmailForAuth(input.email);
      if (!user) {
        await verifyDummyPassword(input.password, argon2Opts);
        await auditService.record({
          actorRole: ACTOR_ROLES.SYSTEM,
          action: AUDIT_ACTIONS.LOGIN_FAILED,
          targetType: 'Auth',
          metadata: { reason: 'UNKNOWN_EMAIL' },
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
        });
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid email or password');
      }

      const now = Date.now();
      if (
        user.status === USER_STATUSES.ACTIVE &&
        user.lockUntil &&
        user.lockUntil.getTime() > now
      ) {
        const retryAfterSec = Math.max(1, Math.ceil((user.lockUntil.getTime() - now) / 1000));
        await auditService.record({
          actorId: user._id,
          actorRole: user.role,
          action: AUDIT_ACTIONS.LOGIN_LOCKED,
          targetType: 'User',
          targetId: user._id.toString(),
          metadata: { isAdminLockout: user.role === ROLES.ADMIN },
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
        });
        throw buildLockoutError(retryAfterSec);
      }

      const passwordOk = await verifyPassword(user.passwordHash, input.password);
      if (!passwordOk) {
        if (user.status === USER_STATUSES.ACTIVE) {
          const nextCount = (user.failedLoginCount || 0) + 1;
          const update = { failedLoginCount: nextCount, lastFailedLoginAt: new Date(now) };
          if (nextCount >= LOCKOUT_THRESHOLD) {
            update.lockUntil = new Date(now + getLockoutDurationMs(nextCount));
          }
          await userRepository.recordFailedLogin(user._id, update);

          await auditService.record({
            actorId: user._id,
            actorRole: user.role,
            action:
              nextCount >= LOCKOUT_THRESHOLD
                ? AUDIT_ACTIONS.LOGIN_LOCKED
                : AUDIT_ACTIONS.LOGIN_FAILED,
            targetType: 'User',
            targetId: user._id.toString(),
            metadata: { failedCount: nextCount, isAdminLockout: user.role === ROLES.ADMIN },
            requestId: context.requestId,
            ip: context.ip,
            userAgent: context.userAgent,
            hmacSecret: env.HMAC_IP_SECRET,
          });
        }

        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid email or password');
      }

      // Check account status only after valid password verification to prevent status enumeration
      if (user.status !== USER_STATUSES.ACTIVE) {
        throw new AppError(ERROR_CODES.ACCOUNT_NOT_ACTIVE, 422, 'Account is not active');
      }

      if (passwordNeedsRehash(user.passwordHash, argon2Opts)) {
        const upgradedHash = await hashPassword(input.password, argon2Opts);
        await userRepository.updatePasswordHash(user._id, upgradedHash);
      }
      await userRepository.resetLoginFailures(user._id, new Date(now));

      const freshUser = await userRepository.findSafeById(user._id);
      const { token: accessToken } = signAccessToken(
        {
          userId: freshUser._id.toString(),
          role: freshUser.role,
          tokenVersion: freshUser.tokenVersion,
        },
        env,
      );
      const { rawRefresh } = await issueRefreshSession({ userId: freshUser._id, context });

      await auditService.record({
        actorId: freshUser._id,
        actorRole: freshUser.role,
        action: AUDIT_ACTIONS.LOGIN_SUCCESS,
        targetType: 'User',
        targetId: freshUser._id.toString(),
        requestId: context.requestId,
        ip: context.ip,
        userAgent: context.userAgent,
        hmacSecret: env.HMAC_IP_SECRET,
      });

      return {
        user: freshUser.toJSON(),
        accessToken,
        expiresIn: env.ACCESS_TOKEN_TTL,
        refreshToken: rawRefresh,
      };
    },

    async refresh(rawRefreshToken, context) {
      if (!rawRefreshToken) {
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const incomingHash = sha256Hex(rawRefreshToken);
      const tokenDoc = await refreshTokenRepository.findByTokenHash(incomingHash);
      if (!tokenDoc) {
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }

      // Reuse detection: already rotated or revoked token revokes the entire family
      if (tokenDoc.rotatedAt || tokenDoc.revokedAt) {
        await refreshTokenRepository.revokeFamily(tokenDoc.familyId);
        await auditService.record({
          actorId: tokenDoc.userId,
          actorRole: await resolveActorRole(tokenDoc.userId),
          action: AUDIT_ACTIONS.TOKEN_REUSE_DETECTED,
          targetType: 'RefreshToken',
          targetId: tokenDoc.familyId,
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
        });
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const now = Date.now();
      if (tokenDoc.expiresAt.getTime() <= now || tokenDoc.absoluteExpiresAt.getTime() <= now) {
        await refreshTokenRepository.revokeFamily(tokenDoc.familyId);
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const user = await userRepository.findSafeById(tokenDoc.userId);
      if (!user || user.status !== USER_STATUSES.ACTIVE) {
        await refreshTokenRepository.revokeFamily(tokenDoc.familyId);
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const nextRawRefresh = generateOpaqueToken(32);
      const nextHash = sha256Hex(nextRawRefresh);
      const slidingExpiry = new Date(
        Math.min(
          now + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
          tokenDoc.absoluteExpiresAt.getTime(),
        ),
      );

      await runInTransaction(async (session) => {
        const rotated = await refreshTokenRepository.markRotatedAtomically(
          tokenDoc._id,
          nextHash,
          session,
        );
        if (!rotated) {
          await refreshTokenRepository.revokeFamily(tokenDoc.familyId, session);
          throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
        }

        await refreshTokenRepository.create(
          {
            userId: user._id,
            familyId: tokenDoc.familyId,
            tokenHash: nextHash,
            expiresAt: slidingExpiry,
            absoluteExpiresAt: tokenDoc.absoluteExpiresAt,
            userAgent: context.userAgent?.slice(0, 256),
            ipHash: hmacIp(context.ip, env.HMAC_IP_SECRET),
          },
          session,
        );
      });

      const { token: accessToken } = signAccessToken(
        {
          userId: user._id.toString(),
          role: user.role,
          tokenVersion: user.tokenVersion,
        },
        env,
      );

      return {
        accessToken,
        expiresIn: env.ACCESS_TOKEN_TTL,
        refreshToken: nextRawRefresh,
      };
    },

    async logout(rawRefreshToken, context) {
      if (!rawRefreshToken) return;
      const tokenHash = sha256Hex(rawRefreshToken);
      const tokenDoc = await refreshTokenRepository.findByTokenHash(tokenHash);
      if (tokenDoc) {
        await refreshTokenRepository.revokeFamily(tokenDoc.familyId);
        await auditService.record({
          actorId: tokenDoc.userId,
          actorRole: await resolveActorRole(tokenDoc.userId),
          action: AUDIT_ACTIONS.LOGOUT,
          targetType: 'RefreshToken',
          targetId: tokenDoc.familyId,
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
        });
      }
    },

    async logoutAll(userId, role, context) {
      await runInTransaction(async (session) => {
        await userRepository.bumpTokenVersion(userId, session);
        await refreshTokenRepository.revokeAllForUser(userId, session);
        await auditService.record({
          actorId: userId,
          actorRole: role,
          action: AUDIT_ACTIONS.SESSIONS_REVOKED,
          targetType: 'User',
          targetId: userId,
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
          session,
        });
      });
      realtime?.disconnectUser(String(userId), 'SESSIONS_REVOKED');
    },

    async forgotPassword(email) {
      const user = await userRepository.findByEmailForAuth(email);
      if (!user || user.status !== USER_STATUSES.ACTIVE) {
        return;
      }
      const rawToken = generateOpaqueToken(32);
      await runInTransaction(async (session) => {
        await tokenRepository.invalidatePendingPasswordResets(user._id, session);
        await tokenRepository.createPasswordReset(
          {
            userId: user._id,
            tokenHash: sha256Hex(rawToken),
            expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
          },
          session,
        );
      });
      await emailService.sendPasswordReset({ to: user.email, token: rawToken });
    },

    async resetPassword({ token, password }, context) {
      const tokenHash = sha256Hex(token);
      const userForContext = await runInTransaction(async (session) => {
        const resetDoc = await tokenRepository.consumePasswordReset(tokenHash, session);
        if (!resetDoc) {
          throw new AppError(ERROR_CODES.GONE, 410, 'Reset token is invalid or has expired');
        }
        const user = await userRepository.findSafeById(resetDoc.userId);
        if (!user) {
          throw new AppError(ERROR_CODES.GONE, 410, 'Reset token is invalid or has expired');
        }
        const strength = checkPasswordStrength(password, [
          user.email,
          user.username,
          user.displayName,
        ]);
        if (!strength.ok) {
          throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, strength.feedback, [
            { field: 'password', message: strength.feedback },
          ]);
        }

        const nextHash = await hashPassword(password, argon2Opts);
        await userRepository.updatePasswordHash(user._id, nextHash, session);
        await refreshTokenRepository.revokeAllForUser(user._id, session);
        await auditService.record({
          actorId: user._id,
          actorRole: user.role,
          action: AUDIT_ACTIONS.PASSWORD_RESET,
          targetType: 'User',
          targetId: user._id.toString(),
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
          session,
        });
        return user;
      });

      await emailService.sendPasswordChangedNotice({ to: userForContext.email });
      realtime?.disconnectUser(userForContext._id.toString(), 'PASSWORD_RESET');
    },

    async verifyEmail(token, context) {
      const tokenHash = sha256Hex(token);
      await runInTransaction(async (session) => {
        const doc = await tokenRepository.consumeEmailVerification(tokenHash, session);
        if (!doc) {
          throw new AppError(ERROR_CODES.GONE, 410, 'Verification token is invalid or has expired');
        }
        await userRepository.markEmailVerified(doc.userId, session);
        await auditService.record({
          actorId: doc.userId,
          actorRole: ACTOR_ROLES.USER,
          action: AUDIT_ACTIONS.EMAIL_VERIFIED,
          targetType: 'User',
          targetId: doc.userId.toString(),
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
          session,
        });
      });
    },

    async changePassword({ userId, currentPassword, newPassword, currentRefreshToken }, context) {
      const user = await userRepository.findByIdForAuth(userId);
      if (!user || user.status !== USER_STATUSES.ACTIVE) {
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const validCurrent = await verifyPassword(user.passwordHash, currentPassword);
      if (!validCurrent) {
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Current password is incorrect');
      }

      const strength = checkPasswordStrength(newPassword, [
        user.email,
        user.username,
        user.displayName,
      ]);
      if (!strength.ok) {
        throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, strength.feedback, [
          { field: 'newPassword', message: strength.feedback },
        ]);
      }

      let keepFamilyId = null;
      if (currentRefreshToken) {
        const currentDoc = await refreshTokenRepository.findByTokenHash(
          sha256Hex(currentRefreshToken),
        );
        if (currentDoc && currentDoc.userId.toString() === userId) {
          keepFamilyId = currentDoc.familyId;
        }
      }

      const nextHash = await hashPassword(newPassword, argon2Opts);
      await runInTransaction(async (session) => {
        await userRepository.updatePasswordHash(user._id, nextHash, session);
        if (keepFamilyId) {
          await refreshTokenRepository.revokeOtherFamiliesForUser(user._id, keepFamilyId, session);
        } else {
          await refreshTokenRepository.revokeAllForUser(user._id, session);
        }
        await auditService.record({
          actorId: user._id,
          actorRole: user.role,
          action: AUDIT_ACTIONS.PASSWORD_CHANGED,
          targetType: 'User',
          targetId: user._id.toString(),
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          hmacSecret: env.HMAC_IP_SECRET,
          session,
        });
      });
      realtime?.disconnectUser(user._id.toString(), 'PASSWORD_CHANGED');
    },

    async listSessions(userId, currentRefreshToken = null) {
      let currentFamilyId = null;
      if (currentRefreshToken) {
        const currentDoc = await refreshTokenRepository.findByTokenHash(
          sha256Hex(currentRefreshToken),
        );
        if (currentDoc && currentDoc.userId.toString() === String(userId)) {
          currentFamilyId = currentDoc.familyId;
        }
      }

      const docs = await refreshTokenRepository.listActiveSessionsForUser(userId);
      return docs.map((d) => ({
        id: d.familyId,
        userAgent: d.userAgent || null,
        createdAt: d.createdAt,
        expiresAt: d.expiresAt,
        isCurrent: Boolean(currentFamilyId && d.familyId === currentFamilyId),
      }));
    },

    async revokeSession(userId, familyId) {
      const result = await refreshTokenRepository.revokeOwnedFamily(userId, familyId);
      if (result.matchedCount === 0) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Session not found');
      }
    },
  };
}

import { getRefreshCookieConfig } from '../../src/services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

function extractRequestContext(req) {
  return {
    requestId: req.requestId,
    ip: req.ip,
    userAgent: req.get('user-agent') || '',
  };
}

/**
 * Auth HTTP controller translating service results into Section 18 responses and cookies.
 */
export function createAuthController({ authService, env }) {
  const cookieCfg = getRefreshCookieConfig(env);

  function setRefreshCookie(res, token) {
    res.cookie(cookieCfg.name, token, cookieCfg.options);
  }

  function clearRefreshCookie(res) {
    res.clearCookie(cookieCfg.name, {
      httpOnly: cookieCfg.options.httpOnly,
      secure: cookieCfg.options.secure,
      sameSite: cookieCfg.options.sameSite,
      path: cookieCfg.options.path,
    });
  }

  return {
    async register(req, res) {
      const result = await authService.register(req.body, extractRequestContext(req));
      if (result.verificationRequired) {
        return sendSuccess(res, 201, {
          ...(result.user ? { user: result.user } : {}),
          message: result.message,
        });
      }
      setRefreshCookie(res, result.refreshToken);
      return sendSuccess(res, 201, {
        user: result.user,
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
      });
    },

    async login(req, res) {
      const result = await authService.login(req.body, extractRequestContext(req));
      setRefreshCookie(res, result.refreshToken);
      return sendSuccess(res, 200, {
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
      });
    },

    async refresh(req, res) {
      const rawToken = req.cookies?.[cookieCfg.name];
      try {
        const result = await authService.refresh(rawToken, extractRequestContext(req));
        setRefreshCookie(res, result.refreshToken);
        return sendSuccess(res, 200, {
          accessToken: result.accessToken,
          expiresIn: result.expiresIn,
        });
      } catch (err) {
        clearRefreshCookie(res);
        throw err;
      }
    },

    async logout(req, res) {
      const rawToken = req.cookies?.[cookieCfg.name];
      await authService.logout(rawToken, extractRequestContext(req));
      clearRefreshCookie(res);
      return res.status(204).send();
    },

    async logoutAll(req, res) {
      await authService.logoutAll(req.auth.userId, req.auth.role, extractRequestContext(req));
      clearRefreshCookie(res);
      return res.status(204).send();
    },

    async forgotPassword(req, res) {
      await authService.forgotPassword(req.body.email);
      return sendSuccess(res, 202, {
        message:
          'If an account with that email exists, password reset instructions have been sent.',
      });
    },

    async resetPassword(req, res) {
      await authService.resetPassword(req.body, extractRequestContext(req));
      clearRefreshCookie(res);
      return sendSuccess(res, 200, { message: 'Password has been reset successfully.' });
    },

    async verifyEmail(req, res) {
      await authService.verifyEmail(req.body.token, extractRequestContext(req));
      return sendSuccess(res, 200, { message: 'Email verified successfully.' });
    },

    async changePassword(req, res) {
      const currentRefreshToken = req.cookies?.[cookieCfg.name];
      await authService.changePassword(
        {
          userId: req.auth.userId,
          currentPassword: req.body.currentPassword,
          newPassword: req.body.newPassword,
          currentRefreshToken,
        },
        extractRequestContext(req),
      );
      return sendSuccess(res, 200, { message: 'Password updated successfully.' });
    },

    async listSessions(req, res) {
      const currentRefreshToken = req.cookies?.[cookieCfg.name];
      const sessions = await authService.listSessions(req.auth.userId, currentRefreshToken);
      return sendSuccess(res, 200, { sessions });
    },

    async revokeSession(req, res) {
      await authService.revokeSession(req.auth.userId, req.params.id);
      return res.status(204).send();
    },
  };
}

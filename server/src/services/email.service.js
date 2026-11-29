import nodemailer from 'nodemailer';
import { logger } from '../config/logger.js';

/**
 * Creates an email delivery service backed by SMTP (Mailpit in dev) or in-memory outbox in test mode.
 * @param {object} env
 */
export function createEmailService(env) {
  const sentMessages = [];
  const isTestOrNoSmtp = env.NODE_ENV === 'test' || !env.SMTP_HOST;

  const transporter = isTestOrNoSmtp
    ? null
    : nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      });

  async function dispatch({ to, subject, text }) {
    if (isTestOrNoSmtp) {
      sentMessages.push({ to, subject, text, sentAt: new Date() });
      logger.debug({ subject }, 'Captured outbound email in test/local buffer');
      return;
    }
    await transporter.sendMail({
      from: env.EMAIL_FROM,
      to,
      subject,
      text,
    });
  }

  return {
    getOutbox: () => [...sentMessages],
    clearOutbox: () => {
      sentMessages.length = 0;
    },

    async sendEmailVerification({ to, token }) {
      const link = `${env.APP_BASE_URL}/verify-email?token=${encodeURIComponent(token)}`;
      await dispatch({
        to,
        subject: 'TradeX — Verify your email address',
        text: `Verify your TradeX account by opening: ${link}\n\nThis link expires in 24 hours.`,
      });
    },

    async sendPasswordReset({ to, token }) {
      const link = `${env.APP_BASE_URL}/reset-password?token=${encodeURIComponent(token)}`;
      await dispatch({
        to,
        subject: 'TradeX — Password reset request',
        text: `Reset your TradeX password using: ${link}\n\nThis link expires in 30 minutes. If you did not request this, ignore this message.`,
      });
    },

    async sendPasswordChangedNotice({ to }) {
      await dispatch({
        to,
        subject: 'TradeX — Your password was changed',
        text: 'Your TradeX password was recently changed and all other active sessions were signed out. If this was not you, reset your password immediately.',
      });
    },
  };
}

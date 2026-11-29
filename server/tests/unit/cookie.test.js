import { describe, expect, test } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { getRefreshCookieConfig } from '../../src/services/auth.service.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

const STRONG_PW = 'CorrectHorse!BatteryStaple99';

describe('ADR-003 Cookie Attributes & RFC 6265bis Specification Verification', () => {
  describe('getRefreshCookieConfig unit tests', () => {
    test('development mode: returns tx_rt with Path=/, sameSite=strict, secure=false, httpOnly=true, and no domain', () => {
      const devEnv = {
        NODE_ENV: 'development',
        REFRESH_TOKEN_TTL_DAYS: 7,
      };

      const config = getRefreshCookieConfig(devEnv);
      expect(config.name).toBe('tx_rt');
      expect(config.options.path).toBe('/');
      expect(config.options.domain).toBeUndefined();
      expect(config.options.sameSite).toBe('strict');
      expect(config.options.secure).toBe(false);
      expect(config.options.httpOnly).toBe(true);
      expect(config.options.maxAge).toBe(7 * 24 * 60 * 60 * 1000);
    });

    test('production mode: returns __Host-tx_rt with Path=/, sameSite=strict, secure=true, httpOnly=true, and no domain (RFC 6265bis)', () => {
      const prodEnv = {
        NODE_ENV: 'production',
        REFRESH_TOKEN_TTL_DAYS: 7,
      };

      const config = getRefreshCookieConfig(prodEnv);
      expect(config.name).toBe('__Host-tx_rt');
      // RFC 6265bis rules for __Host- prefix:
      // 1. Path must be exactly '/'
      expect(config.options.path).toBe('/');
      // 2. Domain attribute must not be present
      expect(config.options.domain).toBeUndefined();
      // 3. Secure flag must be true
      expect(config.options.secure).toBe(true);
      // 4. HttpOnly must be true
      expect(config.options.httpOnly).toBe(true);
      // 5. Strict sameSite (no None fallback)
      expect(config.options.sameSite).toBe('strict');
      expect(config.options.maxAge).toBe(7 * 24 * 60 * 60 * 1000);
    });
  });

  describe('HTTP Set-Cookie Header Integration Verification', () => {
    let appDev;
    let appProd;

    beforeAll(async () => {
      await startTestDb('tradex_cookie_test');

      const devEnv = buildTestEnv({ NODE_ENV: 'development' });
      appDev = createApp(devEnv);

      const prodEnv = buildTestEnv({
        NODE_ENV: 'production',
        APP_BASE_URL: 'https://tradex.example.com',
      });
      appProd = createApp(prodEnv);
    });

    afterAll(async () => {
      await stopTestDb();
    });

    test('HTTP response in development: Set-Cookie has tx_rt, Path=/, HttpOnly, SameSite=Strict and no Domain', async () => {
      const email = `cookie_dev_${Date.now()}@example.com`;
      const res = await request(appDev)
        .post('/api/v1/auth/register')
        .send({
          email,
          username: `ckdev${Date.now()}`.slice(0, 15),
          displayName: 'Cookie Dev User',
          password: STRONG_PW,
        });

      expect(res.status).toBe(201);
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();

      const refreshCookieHeader = cookies.find((c) => c.startsWith('tx_rt='));
      expect(refreshCookieHeader).toBeDefined();
      expect(refreshCookieHeader).toContain('Path=/');
      expect(refreshCookieHeader).toContain('Max-Age=604800');
      expect(refreshCookieHeader).toContain('HttpOnly');
      expect(refreshCookieHeader).toContain('SameSite=Strict');
      expect(refreshCookieHeader).not.toContain('Domain=');
      expect(refreshCookieHeader).not.toContain('Secure');
    });

    test('HTTP response in production: Set-Cookie has __Host-tx_rt, Path=/, HttpOnly, Secure, SameSite=Strict and no Domain', async () => {
      const email = `cookie_prod_${Date.now()}@example.com`;
      const res = await request(appProd)
        .post('/api/v1/auth/register')
        .send({
          email,
          username: `ckprd${Date.now()}`.slice(0, 15),
          displayName: 'Cookie Prod User',
          password: STRONG_PW,
        });

      expect(res.status).toBe(201);
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();

      const refreshCookieHeader = cookies.find((c) => c.startsWith('__Host-tx_rt='));
      expect(refreshCookieHeader).toBeDefined();
      expect(refreshCookieHeader).toContain('Path=/');
      expect(refreshCookieHeader).toContain('Max-Age=604800');
      expect(refreshCookieHeader).toContain('HttpOnly');
      expect(refreshCookieHeader).toContain('Secure');
      expect(refreshCookieHeader).toContain('SameSite=Strict');
      expect(refreshCookieHeader).not.toContain('Domain=');
      expect(refreshCookieHeader).not.toContain('SameSite=None');
    });
  });
});

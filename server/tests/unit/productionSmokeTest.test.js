import http from 'node:http';
import { describe, test, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { createApp } from '../../src/app.js';
import { runProductionSmokeTest } from '../../src/scripts/productionSmokeTest.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

describe('Production Smoke Test script unit test', () => {
  let app;
  let httpServer;
  let baseUrl;

  beforeAll(async () => {
    await startTestDb('tradex_smoke_unit_test');
    const env = buildTestEnv({
      NODE_ENV: 'production',
      SWAGGER_ENABLED: false,
    });
    app = createApp(env);
    httpServer = http.createServer(app);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const addr = httpServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (httpServer?.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await stopTestDb();
  });

  test('executes all production smoke checks successfully against healthy server', async () => {
    const consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});
    const ok = await runProductionSmokeTest(baseUrl);
    expect(ok).toBe(true);
    consoleLog.mockRestore();
  });

  test('reports failure when target server is unreachable', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});
    const ok = await runProductionSmokeTest('http://127.0.0.1:59999');
    expect(ok).toBe(false);
    consoleError.mockRestore();
    consoleLog.mockRestore();
  });
});

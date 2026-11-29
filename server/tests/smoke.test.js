import request from 'supertest';
import { createApp } from '../src/app.js';
import { buildTestEnv } from './setup/testEnv.js';

describe('server skeleton smoke test', () => {
  test('GET /api/v1/health returns 200 ok', async () => {
    const app = createApp(buildTestEnv());
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ status: 'ok' });
    expect(typeof res.body.requestId).toBe('string');
  });
});

import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { PRICE_SOURCES } from '../../src/constants/orderStatus.js';
import { Watchlist } from '../../src/models/index.js';
import { seedStocksAndSettings } from '../../src/scripts/seedStocks.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';
import { buildTestEnv } from '../setup/testEnv.js';

const STRONG_PW = 'CorrectHorse!BatteryStaple99';

describe('Phase 6: Watchlist Integration & IDOR Tests', () => {
  let app;
  let tokenA;
  let userIdA;
  let tokenB;

  beforeAll(async () => {
    await startTestDb('tradex_watchlist_test');
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await seedStocksAndSettings();
    app = createApp(buildTestEnv());

    const regA = await request(app).post('/api/v1/auth/register').send({
      email: 'watcha@example.com',
      username: 'watch_a',
      displayName: 'User A',
      password: STRONG_PW,
    });
    tokenA = regA.body.data.accessToken;
    userIdA = regA.body.data.user._id;

    const regB = await request(app).post('/api/v1/auth/register').send({
      email: 'watchb@example.com',
      username: 'watch_b',
      displayName: 'User B',
      password: STRONG_PW,
    });
    tokenB = regB.body.data.accessToken;
  });

  afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  test('FR-WL-1..4: auth required, idempotent add (201 then 200), live quotes, idempotent remove', async () => {
    expect((await request(app).get('/api/v1/watchlist')).status).toBe(401);

    // Mass-assignment userId rejected
    const massAssign = await request(app)
      .post('/api/v1/watchlist')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL', userId: '000000000000000000000001' });
    expect(massAssign.status).toBe(400);

    // First add -> 201
    const add1 = await request(app)
      .post('/api/v1/watchlist')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'aapl' });
    expect(add1.status).toBe(201);
    expect(add1.body.data.item.symbol).toBe('AAPL');

    // Second add -> 200 idempotent, no duplicate created
    const add2 = await request(app)
      .post('/api/v1/watchlist')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'AAPL' });
    expect(add2.status).toBe(200);
    expect(await Watchlist.countDocuments({ userId: userIdA, symbol: 'AAPL' })).toBe(1);

    // List returns live SIMULATED quote badge
    const listRes = await request(app)
      .get('/api/v1/watchlist')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].quote.source).toBe(PRICE_SOURCES.SIMULATED);

    // Remove idempotent
    const del1 = await request(app)
      .delete('/api/v1/watchlist/AAPL')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(del1.status).toBe(204);

    const del2 = await request(app)
      .delete('/api/v1/watchlist/AAPL')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(del2.status).toBe(204);
  });

  test('SEC-AZ-3 IDOR: User B cannot view or delete User A watchlist entries', async () => {
    await request(app)
      .post('/api/v1/watchlist')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'NVDA' });

    const listB = await request(app)
      .get('/api/v1/watchlist')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data.items).toEqual([]);

    // User B deleting NVDA only scopes to User B's own watchlist
    const delB = await request(app)
      .delete('/api/v1/watchlist/NVDA')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(delB.status).toBe(204);

    const listA = await request(app)
      .get('/api/v1/watchlist')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(listA.body.data.items.map((i) => i.symbol)).toEqual(['NVDA']);
  });
});

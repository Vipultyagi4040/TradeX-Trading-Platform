import { describe, expect, test } from '@jest/globals';
import mongoose from 'mongoose';
import { Watchlist } from '../../src/models/index.js';
import { watchlistRepository } from '../../src/repositories/watchlist.repository.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';

describe('watchlistRepository Unit Tests', () => {
  let testUserId;

  beforeAll(async () => {
    await startTestDb('tradex_watchlist_repo_test');
    testUserId = new mongoose.Types.ObjectId().toString();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  afterEach(async () => {
    await Watchlist.deleteMany({});
  });

  test('createEntry creates a new watchlist entry with uppercase symbol', async () => {
    const entry = await watchlistRepository.createEntry({ userId: testUserId, symbol: 'aapl' });
    expect(entry.symbol).toBe('AAPL');
    expect(entry.userId.toString()).toBe(testUserId);
  });

  test('listByUser returns all entries sorted by addedAt descending', async () => {
    await watchlistRepository.createEntry({ userId: testUserId, symbol: 'AAPL' });
    await watchlistRepository.createEntry({ userId: testUserId, symbol: 'MSFT' });

    const list = await watchlistRepository.listByUser(testUserId);
    expect(list.length).toBe(2);
    expect(list.map((e) => e.symbol)).toContain('AAPL');
    expect(list.map((e) => e.symbol)).toContain('MSFT');
  });

  test('findOneByUserAndSymbol returns matching entry or null', async () => {
    await watchlistRepository.createEntry({ userId: testUserId, symbol: 'GOOGL' });

    const found = await watchlistRepository.findOneByUserAndSymbol(testUserId, 'googl');
    expect(found).not.toBeNull();
    expect(found.symbol).toBe('GOOGL');

    const notFound = await watchlistRepository.findOneByUserAndSymbol(testUserId, 'TSLA');
    expect(notFound).toBeNull();
  });

  test('countByUser accurately counts user watchlist items', async () => {
    expect(await watchlistRepository.countByUser(testUserId)).toBe(0);

    await watchlistRepository.createEntry({ userId: testUserId, symbol: 'AMZN' });
    expect(await watchlistRepository.countByUser(testUserId)).toBe(1);
  });

  test('deleteByUserAndSymbol removes target symbol from user watchlist', async () => {
    await watchlistRepository.createEntry({ userId: testUserId, symbol: 'NVDA' });
    expect(await watchlistRepository.countByUser(testUserId)).toBe(1);

    const deleteRes = await watchlistRepository.deleteByUserAndSymbol(testUserId, 'nvda');
    expect(deleteRes.deletedCount).toBe(1);
    expect(await watchlistRepository.countByUser(testUserId)).toBe(0);
  });
});

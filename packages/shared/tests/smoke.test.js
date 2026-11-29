import { BASE_CURRENCY, PLATFORM_NAME } from '../src/index.js';

describe('@tradex/shared smoke test', () => {
  test('exports platform constants', () => {
    expect(PLATFORM_NAME).toBe('TradeX');
    expect(BASE_CURRENCY).toBe('USD');
  });
});

import { PRICE_SOURCES } from '../../constants/orderStatus.js';
import {
  addMoney,
  cmpMoney,
  divMoney,
  formatCash,
  formatPrice,
  roundPrice,
  subMoney,
  toDecimal,
} from '../../utils/money.js';

function applyBps(price, bps) {
  return toDecimal(price).times(String(bps)).div('10000');
}

const BASELINE_STOCKS = {
  AAPL: {
    basePrice: '192.5000',
    marketCap: '2950000000000.00',
    volumeBase: 48_000_000,
    desc: 'Consumer devices, software, and services.',
  },
  MSFT: {
    basePrice: '418.2000',
    marketCap: '3100000000000.00',
    volumeBase: 22_000_000,
    desc: 'Cloud infrastructure, productivity software, and AI.',
  },
  GOOGL: {
    basePrice: '175.4000',
    marketCap: '2150000000000.00',
    volumeBase: 24_000_000,
    desc: 'Search, digital advertising, and cloud services.',
  },
  AMZN: {
    basePrice: '198.7500',
    marketCap: '2050000000000.00',
    volumeBase: 35_000_000,
    desc: 'E-commerce and AWS cloud computing.',
  },
  NVDA: {
    basePrice: '132.6000',
    marketCap: '3250000000000.00',
    volumeBase: 55_000_000,
    desc: 'Accelerated computing GPUs and data center platforms.',
  },
  META: {
    basePrice: '565.0000',
    marketCap: '1420000000000.00',
    volumeBase: 14_000_000,
    desc: 'Social platforms and virtual/augmented reality.',
  },
  TSLA: {
    basePrice: '248.3000',
    marketCap: '790000000000.00',
    volumeBase: 68_000_000,
    desc: 'Electric vehicles, battery storage, and solar energy.',
  },
  'BRK.B': {
    basePrice: '445.1000',
    marketCap: '960000000000.00',
    volumeBase: 3_500_000,
    desc: 'Diversified insurance, rail, energy, and equity holdings.',
  },
  JPM: {
    basePrice: '224.8000',
    marketCap: '640000000000.00',
    volumeBase: 9_000_000,
    desc: 'Global financial services and banking.',
  },
  V: {
    basePrice: '296.4000',
    marketCap: '590000000000.00',
    volumeBase: 6_500_000,
    desc: 'Global digital payments network.',
  },
  JNJ: {
    basePrice: '158.9000',
    marketCap: '382000000000.00',
    volumeBase: 7_200_000,
    desc: 'Pharmaceuticals and medical technologies.',
  },
  WMT: {
    basePrice: '84.5000',
    marketCap: '680000000000.00',
    volumeBase: 15_000_000,
    desc: 'Omnichannel retail and wholesale clubs.',
  },
  PG: {
    basePrice: '169.2500',
    marketCap: '398000000000.00',
    volumeBase: 5_800_000,
    desc: 'Branded consumer packaged goods.',
  },
  MA: {
    basePrice: '512.0000',
    marketCap: '470000000000.00',
    volumeBase: 2_900_000,
    desc: 'Payment processing technology and network.',
  },
  HD: {
    basePrice: '392.1500',
    marketCap: '388000000000.00',
    volumeBase: 3_400_000,
    desc: 'Home improvement retail.',
  },
  DIS: {
    basePrice: '96.7500',
    marketCap: '175000000000.00',
    volumeBase: 11_000_000,
    desc: 'Media, streaming, and theme parks.',
  },
  NFLX: {
    basePrice: '762.0000',
    marketCap: '328000000000.00',
    volumeBase: 4_100_000,
    desc: 'Subscription streaming entertainment.',
  },
  AMD: {
    basePrice: '146.8000',
    marketCap: '238000000000.00',
    volumeBase: 42_000_000,
    desc: 'High-performance CPUs and GPUs.',
  },
  INTC: {
    basePrice: '23.4500',
    marketCap: '101000000000.00',
    volumeBase: 52_000_000,
    desc: 'Semiconductor design and foundry services.',
  },
  KO: {
    basePrice: '65.3000',
    marketCap: '281000000000.00',
    volumeBase: 13_000_000,
    desc: 'Global nonalcoholic beverage portfolio.',
  },
  RELIANCE: {
    basePrice: '36.4000',
    marketCap: '245000000000.00',
    volumeBase: 14_500_000,
    desc: 'Conglomerate spanning refining, retail, and digital telecom services.',
  },
  TCS: {
    basePrice: '50.8000',
    marketCap: '184000000000.00',
    volumeBase: 4_800_000,
    desc: 'Enterprise IT consulting and digital transformation services.',
  },
  HDFCBANK: {
    basePrice: '20.9500',
    marketCap: '162000000000.00',
    volumeBase: 19_000_000,
    desc: 'Private-sector retail and corporate banking leader.',
  },
  INFY: {
    basePrice: '23.6000',
    marketCap: '98000000000.00',
    volumeBase: 11_200_000,
    desc: 'Global technology consulting and cloud modernization.',
  },
  ICICIBANK: {
    basePrice: '16.3500',
    marketCap: '115000000000.00',
    volumeBase: 16_400_000,
    desc: 'Diversified banking and financial services institution.',
  },
  TATAMOTORS: {
    basePrice: '12.6000',
    marketCap: '46000000000.00',
    volumeBase: 21_500_000,
    desc: 'Passenger vehicles, EVs, and commercial mobility manufacturer.',
  },
  ITC: {
    basePrice: '5.6500',
    marketCap: '71000000000.00',
    volumeBase: 18_000_000,
    desc: 'Consumer packaged goods, agribusiness, and hotels conglomerate.',
  },
  SBIN: {
    basePrice: '9.7500',
    marketCap: '87000000000.00',
    volumeBase: 23_000_000,
    desc: 'Public-sector commercial banking and treasury services.',
  },
  WIPRO: {
    basePrice: '6.6500',
    marketCap: '35000000000.00',
    volumeBase: 9_600_000,
    desc: 'Technology engineering, cloud, and business process services.',
  },
  ETERNAL: {
    basePrice: '3.2500',
    marketCap: '29000000000.00',
    volumeBase: 32_000_000,
    desc: 'Digital food delivery and quick-commerce marketplace platform.',
  },
};

const RANGE_SPECS = {
  '1D': { points: 39, stepMs: 10 * 60 * 1000 },
  '1W': { points: 35, stepMs: 4 * 60 * 60 * 1000 },
  '1M': { points: 22, stepMs: 24 * 60 * 60 * 1000 },
  '3M': { points: 63, stepMs: 24 * 60 * 60 * 1000 },
  '6M': { points: 130, stepMs: 24 * 60 * 60 * 1000 },
  '1Y': { points: 52, stepMs: 7 * 24 * 60 * 60 * 1000 },
  '5Y': { points: 60, stepMs: 30 * 24 * 60 * 60 * 1000 },
};

/**
 * Deterministic 32-bit PRNG (Mulberry32) seeded by integer.
 * @param {number} seed
 * @returns {() => number}
 */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSymbolSeed(symbol, bucket) {
  let h = 2166136261;
  const input = `${symbol}:${bucket}`;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getNewYorkMarketOpen(nowMs) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(nowMs)).map((p) => [p.type, p.value]),
  );
  const isWeekday = !['Sat', 'Sun'].includes(parts.weekday);
  const totalMinutes = Number(parts.hour) * 60 + Number(parts.minute);
  return isWeekday && totalMinutes >= 9 * 60 + 30 && totalMinutes < 16 * 60;
}

/**
 * Deterministic simulated market-data provider (`SIMULATED` badge, ADR-005).
 */
export class MockProvider {
  /**
   * @param {{ nowFn?: () => number, stockCatalogLoader?: (symbol?: string) => Promise<any> }} [options]
   */
  constructor({ nowFn = () => Date.now(), stockCatalogLoader } = {}) {
    this.nowFn = nowFn;
    this.stockCatalogLoader = stockCatalogLoader;
  }

  _getBaseline(symbol) {
    const upper = symbol.toUpperCase();
    if (BASELINE_STOCKS[upper]) {
      return BASELINE_STOCKS[upper];
    }
    const seed = hashSymbolSeed(upper, 1);
    const baseNum = 25 + (seed % 250);
    return {
      basePrice: `${baseNum}.0000`,
      marketCap: '10000000000.00',
      volumeBase: 1_000_000 + (seed % 5_000_000),
      desc: `${upper} simulated equity.`,
    };
  }

  _computeQuoteAt(symbol, nowMs) {
    const upper = symbol.toUpperCase();
    const baseline = this._getBaseline(upper);
    // 5-second deterministic tick bucket
    const tickBucket = Math.floor(nowMs / 5000);
    const dayBucket = Math.floor(nowMs / (24 * 60 * 60 * 1000));

    const prevRand = mulberry32(hashSymbolSeed(upper, dayBucket - 1));
    const dayRand = mulberry32(hashSymbolSeed(upper, tickBucket));

    const prevDriftBps = Math.round((prevRand() - 0.5) * 300);
    const tickDriftBps = Math.round((dayRand() - 0.5) * 400);

    const previousClose = formatPrice(
      roundPrice(addMoney(baseline.basePrice, applyBps(baseline.basePrice, prevDriftBps))),
    );
    const delta = applyBps(previousClose, tickDriftBps);
    const price = formatPrice(roundPrice(addMoney(previousClose, delta)));
    const change = formatPrice(subMoney(price, previousClose));
    const changePercent = formatCash(divMoney(change, previousClose).times('100'));

    const open = formatPrice(roundPrice(addMoney(previousClose, divMoney(change, '2'))));
    const maxVal = cmpMoney(price, open) >= 0 ? price : open;
    const minVal = cmpMoney(price, open) <= 0 ? price : open;
    const high = formatPrice(roundPrice(addMoney(maxVal, '0.8500')));
    const low = formatPrice(roundPrice(subMoney(minVal, '0.7500')));
    const volume = Math.round(baseline.volumeBase * (0.75 + dayRand() * 0.5));

    return {
      symbol: upper,
      price,
      previousClose,
      change,
      changePercent,
      open,
      high,
      low,
      volume,
      marketCap: baseline.marketCap,
      asOf: new Date(nowMs).toISOString(),
      source: PRICE_SOURCES.SIMULATED,
    };
  }

  async getQuote(symbol) {
    return this._computeQuoteAt(symbol, this.nowFn());
  }

  async getQuotes(symbols) {
    const nowMs = this.nowFn();
    return symbols.map((s) => this._computeQuoteAt(s, nowMs));
  }

  async getHistory(symbol, range = '1M') {
    const upper = symbol.toUpperCase();
    const spec = RANGE_SPECS[range] || RANGE_SPECS['1M'];
    const nowMs = this.nowFn();
    const baseline = this._getBaseline(upper);
    const rand = mulberry32(hashSymbolSeed(upper, range.charCodeAt(0) * 100 + spec.points));

    let runningPrice = baseline.basePrice;
    const candles = [];
    for (let i = spec.points - 1; i >= 0; i -= 1) {
      const ts = new Date(nowMs - i * spec.stepMs).toISOString();
      const stepBps = Math.round((rand() - 0.49) * 240);
      const open = formatPrice(runningPrice);
      const move = applyBps(open, stepBps);
      const closeDec = roundPrice(addMoney(open, move));
      const close = formatPrice(cmpMoney(closeDec, '1.0000') > 0 ? closeDec : '1.0000');
      const maxCandle = cmpMoney(close, open) >= 0 ? close : open;
      const minCandle = cmpMoney(close, open) <= 0 ? close : open;
      const high = formatPrice(roundPrice(addMoney(maxCandle, '0.6000')));
      const low = formatPrice(roundPrice(subMoney(minCandle, '0.5500')));
      const volume = Math.round(baseline.volumeBase * (0.6 + rand() * 0.8));

      candles.push({ time: ts, open, high, low, close, volume });
      runningPrice = close;
    }

    return candles;
  }

  async getCompanyProfile(symbol) {
    const upper = symbol.toUpperCase();
    const baseline = this._getBaseline(upper);
    const doc = this.stockCatalogLoader ? await this.stockCatalogLoader(upper) : null;

    return {
      symbol: upper,
      name: doc?.name || upper,
      exchange: doc?.exchange || null,
      sector: doc?.sector || null,
      industry: doc?.industry || null,
      currency: doc?.currency || 'USD',
      marketCap: baseline.marketCap,
      description: baseline.desc,
      website: null,
    };
  }

  async getMarketStatus() {
    const nowMs = this.nowFn();
    const isOpen = getNewYorkMarketOpen(nowMs);
    return {
      isOpen,
      session: isOpen ? 'OPEN' : 'CLOSED',
      timezone: 'America/New_York',
      source: PRICE_SOURCES.SIMULATED,
      asOf: new Date(nowMs).toISOString(),
    };
  }

  async search(query) {
    const q = String(query || '')
      .trim()
      .toUpperCase();
    return Object.keys(BASELINE_STOCKS)
      .filter((sym) => sym.includes(q))
      .map((sym) => ({ symbol: sym }));
  }
}

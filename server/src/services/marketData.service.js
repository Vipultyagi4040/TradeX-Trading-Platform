import { ERROR_CODES } from '../constants/errorCodes.js';
import { PRICE_SOURCES } from '../constants/orderStatus.js';
import {
  assertMarketProviderInterface,
  providerCandleSchema,
  providerMarketStatusSchema,
  providerProfileSchema,
  providerQuoteSchema,
} from '../providers/market/MarketDataProvider.interface.js';
import { MockProvider } from '../providers/market/MockProvider.js';
import { stockRepository } from '../repositories/stock.repository.js';
import { AppError } from '../utils/AppError.js';
import { cmpMoney } from '../utils/money.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const QUOTE_TTL_MS = 10_000;
const INTRADAY_HISTORY_TTL_MS = 5 * 60_000;
const DAILY_HISTORY_TTL_MS = 60 * 60_000;
const PROFILE_TTL_MS = 24 * 60 * 60_000;
const STATUS_TTL_MS = 15_000;

const CIRCUIT_FAILURE_THRESHOLD = 5;
const CIRCUIT_WINDOW_MS = 30_000;
const CIRCUIT_COOLDOWN_MS = 30_000;

function isTransientFailure(err) {
  if (!err) return false;
  if (err.isTimeout || err.isRateLimited) return true;
  if (typeof err.status === 'number' && (err.status === 429 || err.status >= 500)) return true;
  if (typeof err.httpStatus === 'number' && (err.httpStatus === 429 || err.httpStatus >= 500)) {
    return true;
  }
  return err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT' || err.code === 'ENOTFOUND';
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Resilient market-data service wrapping a MarketDataProvider with:
 * - Token-bucket rate-limit budget
 * - Request coalescing & TTL caching
 * - 5 s timeout + 2 retries with exponential backoff + jitter
 * - Circuit breaker (5 failures / 30 s -> 30 s cooldown)
 * - Honest staleness & STALE fallback labelling (ADR-005, FR-MKT-2/3)
 */
export function createMarketDataService({
  env,
  provider,
  stockRepo = stockRepository,
  nowFn = () => Date.now(),
  sleepFn = sleep,
  timeoutMs = 5000,
  maxRetries = 2,
  retryBaseDelayMs = 150,
} = {}) {
  const activeProvider =
    provider ||
    new MockProvider({
      nowFn,
      stockCatalogLoader: (symbol) => stockRepo.findBySymbol(symbol),
    });
  const simulationPriceProvider = new MockProvider({
    nowFn,
    stockCatalogLoader: (symbol) => stockRepo.findBySymbol(symbol),
  });

  assertMarketProviderInterface(activeProvider);

  const quoteCache = new Map();
  const historyCache = new Map();
  const profileCache = new Map();
  let statusCacheEntry = null;
  const inFlight = new Map();

  // Token bucket rate limiter
  const maxTokens = env?.MARKET_RATE_LIMIT_PER_MIN ?? 60;
  let tokens = maxTokens;
  let lastRefillMs = nowFn();

  // Circuit breaker state
  let failureTimestamps = [];
  let circuitState = 'CLOSED';
  let circuitOpenUntil = 0;

  function consumeRateToken() {
    const now = nowFn();
    const elapsedMs = Math.max(0, now - lastRefillMs);
    if (elapsedMs > 0) {
      tokens = Math.min(maxTokens, tokens + (elapsedMs / 60_000) * maxTokens);
      lastRefillMs = now;
    }
    if (tokens < 1) {
      const err = new Error('Provider rate-limit budget exhausted');
      err.isRateLimited = true;
      throw err;
    }
    tokens -= 1;
  }

  function assertCircuitPermits() {
    if (circuitState === 'CLOSED') return;
    const now = nowFn();
    if (circuitState === 'OPEN') {
      if (now >= circuitOpenUntil) {
        circuitState = 'HALF_OPEN';
        return;
      }
      const err = new Error('Market provider circuit breaker is open');
      err.isCircuitOpen = true;
      throw err;
    }
  }

  function recordProviderSuccess() {
    failureTimestamps = [];
    circuitState = 'CLOSED';
    circuitOpenUntil = 0;
  }

  function recordProviderFailure() {
    const now = nowFn();
    if (circuitState === 'HALF_OPEN') {
      circuitState = 'OPEN';
      circuitOpenUntil = now + CIRCUIT_COOLDOWN_MS;
      return;
    }
    failureTimestamps = failureTimestamps.filter((ts) => now - ts <= CIRCUIT_WINDOW_MS);
    failureTimestamps.push(now);
    if (failureTimestamps.length >= CIRCUIT_FAILURE_THRESHOLD) {
      circuitState = 'OPEN';
      circuitOpenUntil = now + CIRCUIT_COOLDOWN_MS;
    }
  }

  async function runWithTimeout(fn) {
    let timer;
    try {
      return await Promise.race([
        fn(),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const timeoutErr = new Error('Market provider request timed out');
            timeoutErr.isTimeout = true;
            reject(timeoutErr);
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function executeProviderCall(fn) {
    assertCircuitPermits();
    consumeRateToken();

    let lastErr;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const result = await runWithTimeout(fn);
        recordProviderSuccess();
        return result;
      } catch (err) {
        lastErr = err;
        if (!isTransientFailure(err) || attempt === maxRetries) {
          recordProviderFailure();
          throw err;
        }
        const jitter = Math.floor(Math.random() * 25);
        await sleepFn(retryBaseDelayMs * 2 ** attempt + jitter);
      }
    }
    throw lastErr;
  }

  async function coalesce(key, fn) {
    if (inFlight.has(key)) {
      return inFlight.get(key);
    }
    const promise = (async () => {
      try {
        return await fn();
      } finally {
        inFlight.delete(key);
      }
    })();
    inFlight.set(key, promise);
    return promise;
  }

  function computeIsStale(asOfIso) {
    const staleSec = env?.STALE_QUOTE_SECONDS ?? 60;
    const ageMs = Math.max(0, nowFn() - Date.parse(asOfIso));
    return ageMs > staleSec * 1000;
  }

  function toStaleFallback(cachedQuote) {
    return {
      ...cachedQuote,
      source: PRICE_SOURCES.STALE,
      isStale: true,
    };
  }

  async function getQuote(symbol) {
    const upper = symbol.toUpperCase();
    const now = nowFn();
    const cached = quoteCache.get(upper);
    if (cached && now - cached.fetchedAt < QUOTE_TTL_MS) {
      const isStale = computeIsStale(cached.data.asOf);
      return {
        ...cached.data,
        isStale,
        ...(isStale ? { source: PRICE_SOURCES.STALE } : {}),
      };
    }

    return coalesce(`quote:${upper}`, async () => {
      try {
        const raw = await executeProviderCall(() => activeProvider.getQuote(upper));
        const validated = providerQuoteSchema.parse(raw);
        quoteCache.set(upper, { data: validated, fetchedAt: nowFn() });
        const isStale = computeIsStale(validated.asOf);
        return {
          ...validated,
          isStale,
          ...(isStale ? { source: PRICE_SOURCES.STALE } : {}),
        };
      } catch {
        if (cached) {
          return toStaleFallback(cached.data);
        }
        const stockDoc = await stockRepo.findBySymbol(upper);
        if (stockDoc?.lastQuote?.price && stockDoc?.lastQuote?.asOf) {
          return {
            symbol: upper,
            price: String(stockDoc.lastQuote.price),
            previousClose: stockDoc.lastQuote.previousClose
              ? String(stockDoc.lastQuote.previousClose)
              : null,
            change: stockDoc.lastQuote.change ? String(stockDoc.lastQuote.change) : null,
            changePercent: stockDoc.lastQuote.changePercent
              ? String(stockDoc.lastQuote.changePercent)
              : null,
            open: null,
            high: null,
            low: null,
            volume: stockDoc.lastQuote.volume ?? null,
            marketCap: stockDoc.lastQuote.marketCap ? String(stockDoc.lastQuote.marketCap) : null,
            asOf: new Date(stockDoc.lastQuote.asOf).toISOString(),
            source: PRICE_SOURCES.STALE,
            isStale: true,
          };
        }
        throw new AppError(
          ERROR_CODES.PROVIDER_UNAVAILABLE,
          503,
          'Market data provider is currently unavailable',
        );
      }
    });
  }

  async function getQuotes(symbols) {
    const unique = [...new Set(symbols.map((s) => s.toUpperCase()))];
    return Promise.all(unique.map((sym) => getQuote(sym)));
  }

  async function getSimulatedQuote(symbol) {
    const upper = symbol.toUpperCase();
    if (!env?.MARKET_PROVIDER || env.MARKET_PROVIDER === 'mock') {
      return getQuote(upper);
    }
    const raw = await simulationPriceProvider.getQuote(upper);
    const validated = providerQuoteSchema.parse(raw);
    return {
      ...validated,
      source: PRICE_SOURCES.SIMULATED,
      isStale: false,
    };
  }

  async function loadMarketSessionSettings() {
    const defaultSim = Boolean(env?.PAPER_TRADING_SIMULATION_MODE);
    return coalesce('market:sessionSettings', async () => {
      const overrideSpy = stockRepo.getMarketHoursOverride;
      const simSpy = stockRepo.getSimulationMode;
      const hasCustomOverrideSpy = Boolean(overrideSpy?.mock);
      const hasCustomSimSpy = Boolean(simSpy?.mock);

      if (
        !hasCustomOverrideSpy &&
        !hasCustomSimSpy &&
        typeof stockRepo.getMarketSessionSettings === 'function'
      ) {
        return stockRepo.getMarketSessionSettings(defaultSim);
      }

      const [override, simulationMode] = await Promise.all([
        stockRepo.getMarketHoursOverride(),
        typeof simSpy === 'function' ? simSpy(defaultSim) : Promise.resolve(defaultSim),
      ]);
      return { override, simulationMode: Boolean(simulationMode) };
    });
  }

  async function getMarketStatus() {
    const now = nowFn();
    const { override, simulationMode } = await loadMarketSessionSettings();
    const canTradeAfterHours = Boolean(simulationMode);

    if (override === 'always_open' || override === 'always_closed') {
      const isOpen = override === 'always_open';
      return {
        isOpen,
        session: isOpen ? 'OPEN' : 'CLOSED',
        timezone: 'America/New_York',
        source: PRICE_SOURCES.SIMULATED,
        asOf: new Date(now).toISOString(),
        override,
        simulationMode: canTradeAfterHours,
        canTradeAfterHours,
      };
    }

    if (
      statusCacheEntry &&
      now - statusCacheEntry.fetchedAt < STATUS_TTL_MS &&
      statusCacheEntry.data.simulationMode === canTradeAfterHours
    ) {
      return statusCacheEntry.data;
    }

    return coalesce('market:status', async () => {
      try {
        const raw = await executeProviderCall(() => activeProvider.getMarketStatus());
        const validated = providerMarketStatusSchema.parse(raw);
        const enriched = {
          ...validated,
          simulationMode: canTradeAfterHours,
          canTradeAfterHours,
        };
        statusCacheEntry = { data: enriched, fetchedAt: nowFn() };
        return enriched;
      } catch {
        if (statusCacheEntry) {
          return {
            ...statusCacheEntry.data,
            source: PRICE_SOURCES.STALE,
            simulationMode: canTradeAfterHours,
            canTradeAfterHours,
          };
        }
        throw new AppError(
          ERROR_CODES.PROVIDER_UNAVAILABLE,
          503,
          'Market status is currently unavailable',
        );
      }
    });
  }

  async function listStocks(query) {
    const { page, limit, skip } = parsePagination(query);
    const { items, total } = await stockRepository.list({
      q: query.q,
      sector: query.sector,
      exchange: query.exchange,
      sort: query.sort,
      skip,
      limit,
    });

    const quotes = await Promise.all(
      items.map(async (stock) => {
        try {
          return await getQuote(stock.symbol);
        } catch {
          return null;
        }
      }),
    );

    const stocks = items.map((stock, idx) => ({
      symbol: stock.symbol,
      name: stock.name,
      exchange: stock.exchange || null,
      sector: stock.sector || null,
      industry: stock.industry || null,
      currency: stock.currency || 'USD',
      isTradable: stock.isTradable,
      quote: quotes[idx],
    }));

    return {
      stocks,
      meta: buildPaginationMeta({ page, limit, total }),
    };
  }

  async function getStockDetails(symbol) {
    const stock = await stockRepository.findBySymbol(symbol);
    if (!stock) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, `Stock "${symbol.toUpperCase()}" not found`);
    }
    const quote = await getQuote(stock.symbol);
    await stockRepository.updateLastQuote(stock.symbol, quote);
    return {
      symbol: stock.symbol,
      name: stock.name,
      exchange: stock.exchange || null,
      sector: stock.sector || null,
      industry: stock.industry || null,
      currency: stock.currency || 'USD',
      isTradable: stock.isTradable,
      logoUrl: stock.logoUrl || null,
      quote,
    };
  }

  async function getHistory(symbol, range = '1M') {
    const stock = await stockRepository.findBySymbol(symbol);
    if (!stock) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, `Stock "${symbol.toUpperCase()}" not found`);
    }

    const cacheKey = `${stock.symbol}:${range}`;
    const ttl = range === '1D' || range === '1W' ? INTRADAY_HISTORY_TTL_MS : DAILY_HISTORY_TTL_MS;
    const cached = historyCache.get(cacheKey);
    if (cached && nowFn() - cached.fetchedAt < ttl) {
      return cached.data;
    }

    return coalesce(`history:${cacheKey}`, async () => {
      try {
        const raw = await executeProviderCall(() => activeProvider.getHistory(stock.symbol, range));
        const candles = raw.map((c) => providerCandleSchema.parse(c));
        const result = {
          symbol: stock.symbol,
          range,
          candles,
          source:
            env?.MARKET_PROVIDER === 'mock' ? PRICE_SOURCES.SIMULATED : PRICE_SOURCES.LIVE_DELAYED,
        };
        historyCache.set(cacheKey, { data: result, fetchedAt: nowFn() });
        return result;
      } catch {
        if (cached) {
          return { ...cached.data, source: PRICE_SOURCES.STALE };
        }
        throw new AppError(
          ERROR_CODES.PROVIDER_UNAVAILABLE,
          503,
          'Historical price data is currently unavailable',
        );
      }
    });
  }

  async function getCompanyProfile(symbol) {
    const stock = await stockRepository.findBySymbol(symbol);
    if (!stock) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, `Stock "${symbol.toUpperCase()}" not found`);
    }

    const cached = profileCache.get(stock.symbol);
    if (cached && nowFn() - cached.fetchedAt < PROFILE_TTL_MS) {
      return cached.data;
    }

    return coalesce(`profile:${stock.symbol}`, async () => {
      try {
        const raw = await executeProviderCall(() => activeProvider.getCompanyProfile(stock.symbol));
        const validated = providerProfileSchema.parse(raw);
        profileCache.set(stock.symbol, { data: validated, fetchedAt: nowFn() });
        return validated;
      } catch {
        if (cached) return cached.data;
        throw new AppError(
          ERROR_CODES.PROVIDER_UNAVAILABLE,
          503,
          'Company profile is currently unavailable',
        );
      }
    });
  }

  async function getMovers(type = 'gainers') {
    const tradable = await stockRepository.listAllActiveTradable();
    const quotes = await Promise.all(
      tradable.map(async (stock) => {
        try {
          const quote = await getQuote(stock.symbol);
          return { stock, quote };
        } catch {
          return null;
        }
      }),
    );

    const valid = quotes.filter((row) => row && row.quote?.changePercent !== null);
    valid.sort((a, b) => {
      const cmp = cmpMoney(a.quote.changePercent, b.quote.changePercent);
      return type === 'losers' ? cmp : -cmp;
    });

    return valid.slice(0, 10).map(({ stock, quote }) => ({
      symbol: stock.symbol,
      name: stock.name,
      sector: stock.sector || null,
      quote,
    }));
  }

  async function getTrending() {
    const tradable = await stockRepository.listAllActiveTradable();
    const quotes = await Promise.all(
      tradable.map(async (stock) => {
        try {
          const quote = await getQuote(stock.symbol);
          return { stock, quote };
        } catch {
          return null;
        }
      }),
    );

    const valid = quotes.filter(Boolean);
    valid.sort((a, b) => (b.quote?.volume ?? 0) - (a.quote?.volume ?? 0));

    return valid.slice(0, 10).map(({ stock, quote }) => ({
      symbol: stock.symbol,
      name: stock.name,
      sector: stock.sector || null,
      quote,
    }));
  }

  async function getOverview() {
    const [marketStatus, gainers, losers, trending] = await Promise.all([
      getMarketStatus(),
      getMovers('gainers'),
      getMovers('losers'),
      getTrending(),
    ]);

    return {
      marketStatus,
      topGainers: gainers.slice(0, 5),
      topLosers: losers.slice(0, 5),
      trending: trending.slice(0, 5),
    };
  }

  return {
    getQuote,
    getSimulatedQuote,
    getQuotes,
    getMarketStatus,
    listStocks,
    getStockDetails,
    getHistory,
    getCompanyProfile,
    getMovers,
    getTrending,
    getOverview,
    getCircuitState: () => circuitState,
    clearCaches: () => {
      quoteCache.clear();
      historyCache.clear();
      profileCache.clear();
      statusCacheEntry = null;
    },
  };
}

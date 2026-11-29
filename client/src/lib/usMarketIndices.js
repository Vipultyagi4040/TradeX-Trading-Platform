/**
 * Computes US-only equity benchmark proxy cards (S&P 500, NASDAQ 100, Dow Jones)
 * from live simulated USD stock quotes in the TradeX catalog.
 */

const US_INDEX_BASKETS = [
  {
    id: 'SPX',
    name: 'S&P 500 Proxy',
    subtitle: 'US Large-Cap Basket',
    baseLevel: 5850,
    exchangeFilter: 'US',
    symbols: null, // All catalog US equities
  },
  {
    id: 'NDX',
    name: 'NASDAQ 100 Proxy',
    subtitle: 'US Tech & Growth',
    baseLevel: 20400,
    exchangeFilter: 'NASDAQ',
    symbols: ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'NFLX', 'AMD', 'INTC'],
  },
  {
    id: 'DJI',
    name: 'Dow Jones Proxy',
    subtitle: 'US Blue-Chip Basket',
    baseLevel: 43200,
    exchangeFilter: 'NYSE',
    symbols: ['AAPL', 'MSFT', 'JPM', 'V', 'JNJ', 'WMT', 'PG', 'HD', 'DIS', 'KO'],
  },
];

function buildProxySparkline(prevVal, curVal, pctChange) {
  const drift = curVal - prevVal;
  const wave = Math.max(Math.abs(drift) * 0.45, prevVal * 0.0008);
  const sign = pctChange >= 0 ? 1 : -1;
  return [
    prevVal,
    prevVal + drift * 0.15 - sign * wave * 0.4,
    prevVal + drift * 0.35 + sign * wave * 0.25,
    prevVal + drift * 0.52 - sign * wave * 0.2,
    prevVal + drift * 0.72 + sign * wave * 0.35,
    prevVal + drift * 0.88,
    curVal,
  ];
}

export function computeUsBenchmarks(catalogStocks = [], liveQuotesMap = {}, overview = null) {
  const stockMap = new Map();

  const candidateLists = [
    catalogStocks,
    overview?.topGainers,
    overview?.topLosers,
    overview?.trending,
  ];

  for (const list of candidateLists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item?.symbol) continue;
      const sym = item.symbol.toUpperCase();
      const liveQ = liveQuotesMap[sym];
      const baseQ = item.quote || item;
      const mergedQuote = liveQ ? { ...baseQ, ...liveQ } : baseQ;
      stockMap.set(sym, { ...item, symbol: sym, quote: mergedQuote });
    }
  }

  const allStocks = [...stockMap.values()];

  return US_INDEX_BASKETS.map((basket) => {
    const constituents = basket.symbols
      ? allStocks.filter((s) => basket.symbols.includes(s.symbol))
      : basket.exchangeFilter === 'US'
        ? allStocks.filter((s) =>
            ['NASDAQ', 'NYSE'].includes((s.exchange || 'NASDAQ').toUpperCase()),
          )
        : allStocks;

    const valid = constituents.filter((s) => Number.isFinite(Number(s.quote?.price)));
    if (valid.length === 0) {
      return {
        id: basket.id,
        name: basket.name,
        subtitle: basket.subtitle,
        level: null,
        change: null,
        changePercent: null,
        sparkline: [],
        source: 'SIMULATED',
        constituentCount: 0,
      };
    }

    let pctSum = 0;
    for (const s of valid) {
      const q = s.quote;
      const p = Number(q.price);
      const prev = Number(q.previousClose);
      const pct =
        q.changePercent !== undefined && q.changePercent !== null
          ? Number(q.changePercent)
          : Number.isFinite(prev) && prev > 0
            ? ((p - prev) / prev) * 100
            : 0;
      pctSum += Number.isFinite(pct) ? pct : 0;
    }

    const avgPct = pctSum / valid.length;
    const changePoints = (basket.baseLevel * avgPct) / 100;
    const currentLevel = basket.baseLevel + changePoints;
    const sparkline = buildProxySparkline(basket.baseLevel, currentLevel, avgPct);
    const firstSource = valid[0]?.quote?.source || 'SIMULATED';

    return {
      id: basket.id,
      name: basket.name,
      subtitle: `${valid.length} US stocks`,
      level: currentLevel.toFixed(2),
      change: changePoints.toFixed(2),
      changePercent: avgPct.toFixed(2),
      sparkline,
      source: firstSource,
      constituentCount: valid.length,
    };
  });
}

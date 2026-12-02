import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Flame, Search, TrendingUp } from 'lucide-react';
import {
  useAddWatchlistMutation,
  useGetMarketMoversQuery,
  useGetMarketOverviewQuery,
  useGetMarketStatusQuery,
  useGetStocksQuery,
  useGetWatchlistQuery,
  useRemoveWatchlistMutation,
} from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { PriceChange } from '../../components/PriceChange.jsx';
import { StockTable } from '../../components/StockTable.jsx';
import {
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
  PageHeader,
  RubberSegment,
  Sparkline,
  StatusBadge,
} from '../../components/ui/index.js';
import { selectLiveQuotesMap } from '../../features/realtime/realtimeSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { extractErrorMessage, formatMoneyDisplay } from '../../lib/formatters.js';
import { extractMarketStatus } from '../../lib/marketStatus.js';
import { computeUsBenchmarks } from '../../lib/usMarketIndices.js';

const SECTORS = [
  'Technology',
  'Energy',
  'Communication Services',
  'Consumer Discretionary',
  'Consumer Staples',
  'Financials',
  'Healthcare',
];

function MarketIndicesBanner({ stocks, liveQuotesMap, overview, isLoading }) {
  const benchmarks = computeUsBenchmarks(stocks, liveQuotesMap, overview);

  return (
    <GlassPanel
      title="US Index Proxies"
      action={
        <StatusBadge status="SIMULATED" tone="ochre">
          SIMULATED
        </StatusBadge>
      }
      className="col-span-12 xl:col-span-5 flex flex-col"
    >
      <div className="space-y-2.5 flex-1 flex flex-col justify-between">
        {benchmarks.map((item) => (
          <div
            key={item.id}
            className="gd-panel-subtle flex items-center justify-between gap-3 p-3 transition-colors hover:bg-[var(--gd-raised)]"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-content-primary">{item.name}</p>
              <p className="text-[11px] text-content-muted">{item.subtitle}</p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {item.sparkline.length >= 2 ? (
                <div className="hidden sm:block">
                  <Sparkline data={item.sparkline} width={64} height={22} />
                </div>
              ) : null}
              {item.level !== null ? (
                <div className="text-right tabular-nums">
                  <span className="text-base font-extrabold text-content-primary">
                    {Number(item.level).toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                  <div className="mt-0.5">
                    <PriceChange value={item.change} percent={item.changePercent} size="xs" />
                  </div>
                </div>
              ) : (
                <span className="text-xs text-content-muted">
                  {isLoading ? 'Syncing US quotes...' : 'Market snapshot pending'}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </GlassPanel>
  );
}

const MOVER_TABS = [
  { key: 'gainers', label: 'Top Gainers' },
  { key: 'losers', label: 'Top Losers' },
  { key: 'active', label: 'Trending' },
];

const MOVER_SEGMENT_ITEMS = MOVER_TABS.map((t) => ({ value: t.key, label: t.label }));

function MoversStrip({ movers, moverType, onToggleType }) {
  return (
    <GlassPanel
      title="Market Movers"
      action={
        <div className="flex items-center gap-2">
          {moverType === 'active' ? (
            <Flame className="h-4 w-4 text-warn" aria-hidden="true" />
          ) : (
            <TrendingUp className="h-4 w-4 text-brand" aria-hidden="true" />
          )}
          <RubberSegment
            aria-label="Market mover tabs"
            items={MOVER_SEGMENT_ITEMS}
            value={moverType}
            onChange={(val) => onToggleType(val)}
            size="sm"
            radius={18}
            inset={2}
            equalSlots={false}
          />
        </div>
      }
      className="col-span-12 xl:col-span-7 flex flex-col"
    >
      <div className="flex-1">
        {movers.length === 0 ? (
          <p className="py-4 text-center text-xs text-content-muted">
            Mover data is currently unavailable.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {movers.slice(0, 6).map((m) => (
              <Link
                key={m.symbol}
                to={`/stocks/${m.symbol}`}
                className="gd-panel-subtle group flex flex-col justify-between gap-2 p-3.5 transition-colors hover:bg-[var(--gd-raised)]"
              >
                <div className="flex items-center justify-between gap-2 tabular-nums">
                  <span className="text-sm font-extrabold tracking-tight text-content-primary group-hover:text-brand">
                    {m.symbol}
                  </span>
                  <span className="text-sm font-bold text-content-primary">
                    {formatMoneyDisplay(m.quote?.price, 2)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="max-w-[95px] truncate text-[11px] text-content-muted">
                    {m.name}
                  </span>
                  <PriceChange value={m.quote?.change} percent={m.quote?.changePercent} size="xs" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </GlassPanel>
  );
}

function ScreenerFiltersBar({
  search,
  onSearchChange,
  sector,
  onSectorChange,
  exchange,
  onExchangeChange,
  priceBand,
  onPriceBandChange,
  changeBand,
  onChangeBandChange,
}) {
  return (
    <GlassPanel className="!p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <GlassInput
            type="text"
            icon={Search}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search symbol or company..."
            aria-label="Search symbol or company"
          />
        </div>

        <GlassSelect
          aria-label="Filter by sector"
          value={sector}
          onChange={(e) => onSectorChange(e.target.value)}
          options={[
            { value: '', label: 'All Sectors' },
            ...SECTORS.map((s) => ({ value: s, label: s })),
          ]}
        />

        <GlassSelect
          aria-label="Filter by exchange"
          value={exchange}
          onChange={(e) => onExchangeChange(e.target.value)}
          options={[
            { value: '', label: 'All Exchanges' },
            { value: 'NASDAQ', label: 'NASDAQ' },
            { value: 'NYSE', label: 'NYSE' },
            { value: 'NSE', label: 'NSE' },
          ]}
        />

        <GlassSelect
          aria-label="Filter by price range"
          value={priceBand}
          onChange={(e) => onPriceBandChange(e.target.value)}
          options={[
            { value: '', label: 'All Prices' },
            { value: 'under150', label: 'Under $150' },
            { value: '150to350', label: '$150 – $350' },
            { value: 'over350', label: 'Over $350' },
          ]}
        />

        <GlassSelect
          aria-label="Filter by daily change"
          value={changeBand}
          onChange={(e) => onChangeBandChange(e.target.value)}
          options={[
            { value: '', label: 'All Moves' },
            { value: 'up', label: 'Gainers (> 0%)' },
            { value: 'down', label: 'Losers (< 0%)' },
          ]}
        />
      </div>
    </GlassPanel>
  );
}

const PRICE_PREDICATES = {
  under150: (p) => p < 150,
  '150to350': (p) => p >= 150 && p <= 350,
  over350: (p) => p > 350,
};

const CHANGE_PREDICATES = {
  up: (pct) => pct > 0,
  down: (pct) => pct < 0,
};

function matchesScreenerFilters(stock, { exchange, priceBand, changeBand }) {
  if (exchange && stock.exchange !== exchange) return false;
  const priceCheck = PRICE_PREDICATES[priceBand];
  if (priceCheck && !priceCheck(Number(stock.quote?.price ?? 0))) return false;
  const changeCheck = CHANGE_PREDICATES[changeBand];
  if (changeCheck && !changeCheck(Number(stock.quote?.changePercent ?? 0))) return false;
  return true;
}

function StockCatalogResults({
  stocksQ,
  filteredStocks,
  page,
  setPage,
  watchedSymbols,
  onToggleWatchlist,
}) {
  if (stocksQ.isLoading) return <SkeletonRows rows={6} label="Loading market stocks" />;
  if (stocksQ.isError) {
    return <ErrorState message="Could not fetch stock catalog." onRetry={stocksQ.refetch} />;
  }

  const meta = stocksQ.data?.meta;
  if (filteredStocks.length === 0) {
    return (
      <EmptyState
        title="No matching stocks"
        description="Try clearing your search or adjusting the sector, exchange, or price filters."
      />
    );
  }

  return (
    <div className="space-y-4">
      <StockTable
        stocks={filteredStocks}
        watchedSymbols={watchedSymbols}
        onToggleWatchlist={onToggleWatchlist}
      />
      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-content-secondary tabular-nums">
          <span>
            Page <strong className="text-content-primary">{meta.page}</strong> of{' '}
            <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total}{' '}
            stocks)
          </span>
          <div className="flex gap-2">
            <GlassButton
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </GlassButton>
            <GlassButton
              variant="secondary"
              size="sm"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </GlassButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function buildStockQueryParams({ debouncedQuery, sector, exchange, priceBand, changeBand, page }) {
  const hasQuoteFilter = Boolean(priceBand || changeBand);
  return {
    q: debouncedQuery || undefined,
    sector: sector || undefined,
    exchange: exchange || undefined,
    page,
    limit: hasQuoteFilter ? 100 : 50,
  };
}

function resolveMoversList(isActiveTab, overviewPayload, moversPayload) {
  if (isActiveTab) return overviewPayload?.trending || [];
  return moversPayload?.stocks || moversPayload?.movers || [];
}

function useMarketScreenerQueries(filters) {
  const overviewQ = useGetMarketOverviewQuery();
  const marketStatusQ = useGetMarketStatusQuery();
  const isActiveTab = filters.moverType === 'active';
  const moversQ = useGetMarketMoversQuery(isActiveTab ? 'gainers' : filters.moverType, {
    skip: isActiveTab,
  });
  const stocksQ = useGetStocksQuery(buildStockQueryParams(filters));
  const watchlistQ = useGetWatchlistQuery();

  const overviewData = overviewQ.data?.data;
  return {
    overviewData,
    marketStatus: extractMarketStatus(marketStatusQ.data),
    stocksQ,
    watchlistItems: watchlistQ.data?.data?.items || [],
    moversList: resolveMoversList(isActiveTab, overviewData, moversQ.data?.data),
  };
}

export default function MarketPage() {
  const dispatch = useDispatch();
  const liveQuotesMap = useSelector(selectLiveQuotesMap);
  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('');
  const [exchange, setExchange] = useState('');
  const [priceBand, setPriceBand] = useState('');
  const [changeBand, setChangeBand] = useState('');
  const [moverType, setMoverType] = useState('gainers');
  const [page, setPage] = useState(1);

  const debouncedQuery = useDebouncedValue(search, 300);
  const { overviewData, marketStatus, stocksQ, watchlistItems, moversList } =
    useMarketScreenerQueries({
      debouncedQuery,
      sector,
      exchange,
      priceBand,
      changeBand,
      moverType,
      page,
    });
  const [addWatchlist] = useAddWatchlistMutation();
  const [removeWatchlist] = useRemoveWatchlistMutation();

  const watchedSymbols = useMemo(
    () => new Set(watchlistItems.map((w) => w.symbol)),
    [watchlistItems],
  );

  const rawStocks = useMemo(() => stocksQ.data?.data?.stocks || [], [stocksQ.data]);
  const filteredStocks = useMemo(
    () => rawStocks.filter((s) => matchesScreenerFilters(s, { exchange, priceBand, changeBand })),
    [rawStocks, exchange, priceBand, changeBand],
  );

  const applyFilterReset = (setter) => (val) => {
    setter(val);
    setPage(1);
  };

  async function handleToggleWatchlist(symbol, currentlyWatched) {
    try {
      await (currentlyWatched ? removeWatchlist(symbol) : addWatchlist(symbol)).unwrap();
      dispatch(
        addToast({
          type: 'success',
          title: 'Watchlist updated',
          message: currentlyWatched
            ? `${symbol} removed from watchlist.`
            : `${symbol} added to watchlist.`,
        }),
      );
    } catch (err) {
      dispatch(
        addToast({ type: 'error', title: 'Update failed', message: extractErrorMessage(err) }),
      );
    }
  }

  return (
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="US Markets"
        subtitle={`US equities (USD) • ${marketStatus.label}`}
        actions={<StatusBadge status="SIMULATED">Simulated USD Feed</StatusBadge>}
      />

      <div className="bento-grid items-stretch">
        <MarketIndicesBanner
          stocks={rawStocks}
          liveQuotesMap={liveQuotesMap}
          overview={overviewData}
          isLoading={stocksQ.isLoading}
        />

        <MoversStrip movers={moversList} moverType={moverType} onToggleType={setMoverType} />

        <div className="col-span-12 space-y-4">
          <ScreenerFiltersBar
            search={search}
            onSearchChange={applyFilterReset(setSearch)}
            sector={sector}
            onSectorChange={applyFilterReset(setSector)}
            exchange={exchange}
            onExchangeChange={applyFilterReset(setExchange)}
            priceBand={priceBand}
            onPriceBandChange={applyFilterReset(setPriceBand)}
            changeBand={changeBand}
            onChangeBandChange={applyFilterReset(setChangeBand)}
          />

          <StockCatalogResults
            stocksQ={stocksQ}
            filteredStocks={filteredStocks}
            page={page}
            setPage={setPage}
            watchedSymbols={watchedSymbols}
            onToggleWatchlist={handleToggleWatchlist}
          />
        </div>
      </div>
    </div>
  );
}

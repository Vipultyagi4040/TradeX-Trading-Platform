import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Briefcase,
  Clock,
  Compass,
  Flame,
  History,
  PieChart,
  Plus,
  Rocket,
  Star,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  useAddWatchlistMutation,
  useGetMarketOverviewQuery,
  useGetMarketStatusQuery,
  useGetOrdersQuery,
  useGetPortfolioAllocationQuery,
  useGetPortfolioHoldingsQuery,
  useGetPortfolioPerformanceQuery,
  useGetPortfolioSummaryQuery,
  useGetStocksQuery,
  useGetTransactionsQuery,
  useGetWatchlistQuery,
} from '../../app/api.js';
import { AllocationDonut } from '../../components/AllocationDonut.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { PortfolioValueChart } from '../../components/PortfolioValueChart.jsx';
import { PriceBadge } from '../../components/PriceBadge.jsx';
import { PriceChange } from '../../components/PriceChange.jsx';
import {
  AnimatedNumber,
  GlassButton,
  GlassPanel,
  PageHeader,
  RubberSegment,
  Sparkline,
  StatusBadge,
} from '../../components/ui/index.js';
import { selectLiveQuotesMap } from '../../features/realtime/realtimeSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import {
  extractErrorMessage,
  formatMoneyDisplay,
  formatSignedMoney,
  formatTimestamp,
} from '../../lib/formatters.js';
import { extractMarketStatus } from '../../lib/marketStatus.js';
import { computeUsBenchmarks } from '../../lib/usMarketIndices.js';

function HeroAccountBentoTile({ summary, marketStatus }) {
  const {
    totalValue,
    invested,
    availableCash,
    reservedCash,
    totalPnl,
    totalPnlPct,
    realizedPnl,
    dailyPnl = null,
    dailyPnlPct,
    dailyPnlReason,
    isStale,
    asOf,
  } = summary || {};

  return (
    <GlassPanel
      variant="hero"
      aria-label="Account summary metrics"
      className="order-1 xl:order-2 col-span-12 xl:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="gd-list-icon text-brand" aria-hidden="true">
            <Wallet />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-content-secondary">
            Account Value
          </span>
        </div>
        <PriceBadge
          source={isStale ? 'STALE' : 'SIMULATED'}
          asOf={asOf || marketStatus.asOf}
          isStale={isStale}
          compact
        />
      </div>

      <div className="py-1 text-center sm:py-2">
        <p className="text-4xl sm:text-5xl font-extrabold tracking-tight text-content-primary tabular-nums">
          <AnimatedNumber value={totalValue} format={(v) => formatMoneyDisplay(v, 2)} />
        </p>
        <p className="mt-2 text-xs text-content-muted tabular-nums">
          Invested in equities:{' '}
          <span className="font-semibold text-content-secondary">
            {formatMoneyDisplay(invested ?? 0, 2)}
          </span>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="gd-panel-subtle p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-content-muted">Buying Power</span>
            <StatusBadge tone="ink" showDot={false}>
              USD
            </StatusBadge>
          </div>
          <p className="mt-1.5 text-xl font-extrabold text-content-primary tabular-nums">
            <AnimatedNumber value={availableCash} format={(v) => formatMoneyDisplay(v, 2)} />
          </p>
          <p className="mt-0.5 text-[11px] text-content-muted tabular-nums">
            Reserved: {formatMoneyDisplay(reservedCash ?? 0, 2)}
          </p>
        </div>

        <div className="gd-panel-subtle p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-content-muted">Total Return</span>
            <Briefcase className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
          </div>
          <div className="mt-1.5">
            <PriceChange value={totalPnl} percent={totalPnlPct} size="lg" />
          </div>
          <p className="mt-0.5 text-[11px] text-content-muted tabular-nums">
            Realized: {formatMoneyDisplay(realizedPnl ?? 0, 2)}
          </p>
        </div>

        <div className="gd-panel-subtle flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-content-muted">
              <Clock className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
              <span>Day&apos;s Gain / Loss</span>
            </div>
            {dailyPnl !== null ? (
              <PriceChange value={dailyPnl} percent={dailyPnlPct} size="md" />
            ) : (
              <p className="text-xs font-semibold text-warn-text">
                {dailyPnlReason || 'Awaiting next market close'}
              </p>
            )}
          </div>
          <span className="text-[11px] text-content-muted">vs previous close</span>
        </div>
      </div>
    </GlassPanel>
  );
}

function UsMarketBenchmarksTile({ catalogStocks, liveQuotesMap, overview, isLoading }) {
  const benchmarks = computeUsBenchmarks(catalogStocks, liveQuotesMap, overview);

  return (
    <GlassPanel
      aria-label="US market index proxies"
      title="US Market Proxies"
      action={
        <StatusBadge status="SIMULATED" tone="ochre">
          SIMULATED
        </StatusBadge>
      }
      className="order-2 xl:order-1 col-span-12 md:col-span-6 xl:col-span-3 flex flex-col"
    >
      <div className="space-y-2.5 flex-1 flex flex-col justify-center">
        {benchmarks.map((idx) => (
          <Link
            key={idx.id}
            to="/market"
            className="gd-panel-subtle group flex items-center justify-between gap-2.5 p-2.5 transition-colors hover:bg-[var(--gd-raised)]"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-content-primary group-hover:text-brand transition-colors">
                {idx.name}
              </p>
              <p className="truncate text-[11px] text-content-muted">{idx.subtitle}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {idx.sparkline.length >= 2 ? (
                <div className="hidden 2xl:block">
                  <Sparkline data={idx.sparkline} width={44} height={18} />
                </div>
              ) : null}
              {idx.level !== null ? (
                <div className="text-right tabular-nums">
                  <p className="text-xs font-bold text-content-primary">
                    {Number(idx.level).toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <PriceChange value={idx.change} percent={idx.changePercent} size="xs" />
                </div>
              ) : (
                <span className="text-[11px] text-content-muted">
                  {isLoading ? 'Syncing...' : 'Pending'}
                </span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </GlassPanel>
  );
}

function OnboardingStarterCard({ suggestedStocks, watchlist, onAddWatchlist }) {
  const watchedSet = new Set((watchlist || []).map((w) => w.symbol));

  return (
    <GlassPanel>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <StatusBadge status="ACTIVE">
            <Rocket className="h-3 w-3" aria-hidden="true" /> Ready to trade
          </StatusBadge>
          <h2 className="text-base sm:text-lg font-extrabold text-content-primary">
            Buy your first US stock
          </h2>
          <p className="max-w-xl text-xs text-content-secondary leading-relaxed">
            Your paper-trading account is funded in simulated USD. Explore popular stocks below or
            open the terminal to place your first market or limit order.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to="/market" className="gd-primary">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buy your first stock</span>
          </Link>
          <Link to="/terminal" className="gd-secondary">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Terminal</span>
          </Link>
        </div>
      </div>

      {suggestedStocks.length > 0 ? (
        <div className="mt-5 border-t border-border-subtle pt-4">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-content-muted">
            Popular US Stocks
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {suggestedStocks.slice(0, 4).map((stock) => {
              const isWatched = watchedSet.has(stock.symbol);
              return (
                <div
                  key={stock.symbol}
                  className="gd-panel-subtle flex flex-col justify-between gap-2.5 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/stocks/${stock.symbol}`}
                        className="text-sm font-bold text-content-primary hover:text-brand"
                      >
                        {stock.symbol}
                      </Link>
                      <p className="truncate text-[11px] text-content-muted">{stock.name}</p>
                    </div>
                    <GlassButton
                      variant="secondary"
                      size="xs"
                      disabled={isWatched}
                      onClick={() => onAddWatchlist(stock.symbol)}
                      aria-label={
                        isWatched ? `${stock.symbol} in watchlist` : `Watch ${stock.symbol}`
                      }
                    >
                      {isWatched ? 'Watched' : '+ Watch'}
                    </GlassButton>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-sm font-bold text-content-primary">
                      {stock.quote?.price
                        ? formatMoneyDisplay(stock.quote.price, 2)
                        : 'Quote pending'}
                    </span>
                    <PriceChange
                      value={stock.quote?.change}
                      percent={stock.quote?.changePercent}
                      showValue={false}
                      size="xs"
                    />
                  </div>
                  <Link
                    to={`/stocks/${stock.symbol}`}
                    className="gd-primary !min-h-[34px] text-[11px]"
                  >
                    View &amp; Trade
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </GlassPanel>
  );
}

function TopHoldingsCard({ holdings, onBrowseMarket }) {
  return (
    <GlassPanel
      title="Holdings"
      subtitle="Top paper equity positions"
      action={
        <Link
          to="/portfolio"
          className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
        >
          <span>Portfolio</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      {holdings.length === 0 ? (
        <EmptyState
          title="No stock holdings yet"
          description="Buy shares from the Markets page or Terminal to track holdings and P/L here."
          action={
            <GlassButton variant="secondary" size="sm" onClick={onBrowseMarket}>
              Browse Markets
            </GlassButton>
          }
        />
      ) : (
        <ul className="divide-y divide-border-subtle text-xs">
          {holdings.slice(0, 5).map((h) => {
            const trendData = [Number(h.avgCost || h.lastPrice || 0), Number(h.lastPrice || 0)];
            return (
              <li
                key={h.symbol}
                className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-[var(--gd-inner)] px-2 rounded-lg"
              >
                <div className="min-w-0">
                  <Link
                    to={`/stocks/${h.symbol}`}
                    className="text-sm font-bold text-content-primary hover:text-brand"
                  >
                    {h.symbol}
                  </Link>
                  <p className="text-[11px] text-content-muted tabular-nums">
                    {Number(h.quantity).toLocaleString('en-US')} shares
                  </p>
                </div>

                <div className="hidden sm:block">
                  <Sparkline data={trendData} width={68} height={20} />
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-sm font-bold text-content-primary">
                    {formatMoneyDisplay(h.marketValue, 2)}
                  </p>
                  <PriceChange value={h.unrealizedPnl} percent={h.unrealizedPnlPct} size="xs" />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </GlassPanel>
  );
}

function DashboardWatchlistCard({ watchlist, suggestedStocks, onAddWatchlist, className = '' }) {
  const popularSuggestions = suggestedStocks.slice(0, 3);

  return (
    <GlassPanel
      title="Watchlist"
      subtitle="Pinned simulated tickers"
      action={
        <Link
          to="/watchlist"
          className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
        >
          <Star className="h-3.5 w-3.5 text-warn fill-warn" aria-hidden="true" />
          <span>Manage</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
      className={className}
    >
      {watchlist.length === 0 ? (
        <div className="space-y-3">
          <p className="text-xs text-content-secondary">
            Your watchlist is empty. Pin a stock to follow price changes right here.
          </p>
          {popularSuggestions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {popularSuggestions.map((s) => (
                <GlassButton
                  key={s.symbol}
                  variant="secondary"
                  size="xs"
                  leftIcon={Plus}
                  onClick={() => onAddWatchlist(s.symbol)}
                >
                  {s.symbol}
                </GlassButton>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <ul className="divide-y divide-border-subtle text-xs">
          {watchlist.slice(0, 5).map((w) => (
            <li
              key={w.symbol}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-[var(--gd-inner)]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Link
                  to={`/stocks/${w.symbol}`}
                  className="text-sm font-bold text-content-primary hover:text-brand"
                >
                  {w.symbol}
                </Link>
                {w.quote ? (
                  <PriceBadge source={w.quote.source} isStale={w.quote.isStale} compact />
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                <div className="text-right">
                  <p className="text-sm font-semibold text-content-primary">
                    {w.quote?.price ? formatMoneyDisplay(w.quote.price, 2) : 'Unavailable'}
                  </p>
                  <PriceChange
                    value={w.quote?.change}
                    percent={w.quote?.changePercent}
                    showValue={false}
                    size="xs"
                  />
                </div>
                <Link
                  to={`/terminal?symbol=${w.symbol}&side=BUY`}
                  className="gd-primary !min-h-[30px] !px-3 !py-1 !text-[11px]"
                >
                  Trade
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}

function OpenOrdersCard({ openOrders }) {
  return (
    <GlassPanel
      title="Open Orders"
      subtitle="Queued limit orders"
      action={
        <Link
          to="/orders"
          className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
        >
          <span>All orders</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      {openOrders.length === 0 ? (
        <p className="text-xs text-content-muted">No open limit orders queued.</p>
      ) : (
        <ul className="divide-y divide-border-subtle text-xs">
          {openOrders.map((o) => (
            <li
              key={o._id}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-[var(--gd-inner)]"
            >
              <div className="flex items-center gap-2">
                <StatusBadge status={o.side}>{o.side}</StatusBadge>
                <span className="font-semibold text-content-primary tabular-nums">
                  {o.quantity} {o.symbol}
                </span>
              </div>
              <span className="text-content-secondary tabular-nums">
                Limit {formatMoneyDisplay(o.limitPrice, 2)} ({o.timeInForce})
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}

const MOVER_TABS = [
  { key: 'gainers', label: 'Gainers' },
  { key: 'losers', label: 'Losers' },
  { key: 'trending', label: 'Trending' },
];

const MOVER_SEGMENT_ITEMS = MOVER_TABS.map((t) => ({ value: t.key, label: t.label }));

function MoversTrendingCard({ overview }) {
  const [activeTab, setActiveTab] = useState('gainers');
  const lists = {
    gainers: overview?.topGainers || [],
    losers: overview?.topLosers || [],
    trending: overview?.trending || [],
  };
  const items = lists[activeTab] || [];

  return (
    <GlassPanel
      title="Market Movers"
      subtitle="Daily leaders and most active"
      action={
        <div className="flex items-center gap-2">
          {activeTab === 'trending' ? (
            <Flame className="h-4 w-4 text-warn" aria-hidden="true" />
          ) : (
            <TrendingUp className="h-4 w-4 text-brand" aria-hidden="true" />
          )}
          <RubberSegment
            aria-label="Market mover categories"
            items={MOVER_SEGMENT_ITEMS}
            value={activeTab}
            onChange={(val) => setActiveTab(val)}
            size="sm"
            radius={18}
            inset={2}
            equalSlots={false}
          />
        </div>
      }
    >
      {items.length === 0 ? (
        <p className="text-xs text-content-muted">Market movers data is not available right now.</p>
      ) : (
        <ul className="divide-y divide-border-subtle text-xs">
          {items.slice(0, 5).map((item) => (
            <li
              key={item.symbol}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-[var(--gd-inner)]"
            >
              <div className="min-w-0">
                <Link
                  to={`/stocks/${item.symbol}`}
                  className="text-sm font-bold text-content-primary hover:text-brand"
                >
                  {item.symbol}
                </Link>
                <p className="max-w-[170px] truncate text-[11px] text-content-muted">{item.name}</p>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <div className="text-right">
                  <p className="text-sm font-semibold text-content-primary">
                    {formatMoneyDisplay(item.quote?.price, 2)}
                  </p>
                  <PriceChange
                    value={item.quote?.change}
                    percent={item.quote?.changePercent}
                    size="xs"
                  />
                </div>
                <Link
                  to={`/stocks/${item.symbol}`}
                  className="gd-secondary !min-h-[30px] !px-3 !py-1 !text-[11px]"
                >
                  Trade
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}

function RecentTransactionsCard({ transactions }) {
  return (
    <GlassPanel
      title="Recent Activity"
      subtitle="Latest ledger entries and fills"
      action={
        <Link
          to="/history"
          className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          <span>History</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      {transactions.length === 0 ? (
        <p className="text-xs text-content-muted">
          Your cash ledger entries and fills will appear here.
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle text-xs">
          {transactions.slice(0, 5).map((tx) => {
            const isPos = Number(tx.amount || 0) > 0;
            const tone = tx.type?.includes('BUY')
              ? 'coral'
              : tx.type?.includes('SELL') || tx.type?.includes('CREDIT')
                ? 'teal'
                : 'ink';
            return (
              <li
                key={tx._id}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-[var(--gd-inner)]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={tone}>{tx.type}</StatusBadge>
                    <span className="truncate text-[11px] text-content-muted">
                      {formatTimestamp(tx.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 max-w-[240px] truncate text-content-secondary">
                    {tx.description || 'Account ledger entry'}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-bold tabular-nums ${isPos ? 'text-gain-text' : 'text-loss-text'}`}
                >
                  {formatSignedMoney(tx.amount)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </GlassPanel>
  );
}

function unwrapPayload(query, field, fallback = null) {
  const payload = query?.data?.data;
  return payload && payload[field] !== undefined ? payload[field] : fallback;
}

function resolveSuggestedStocks(catalogStocks, overview) {
  if (catalogStocks.length > 0) return catalogStocks;
  if (overview?.trending?.length) return overview.trending;
  return overview?.topGainers || [];
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [perfRange, setPerfRange] = useState('1M');
  const liveQuotesMap = useSelector(selectLiveQuotesMap);

  const summaryQ = useGetPortfolioSummaryQuery();
  const holdingsQ = useGetPortfolioHoldingsQuery();
  const ordersQ = useGetOrdersQuery({ status: 'OPEN', limit: 5 });
  const watchlistQ = useGetWatchlistQuery();
  const marketStatusQ = useGetMarketStatusQuery();
  const allocationQ = useGetPortfolioAllocationQuery();
  const performanceQ = useGetPortfolioPerformanceQuery(perfRange);
  const overviewQ = useGetMarketOverviewQuery();
  const stocksQ = useGetStocksQuery({ limit: 20 });
  const transactionsQ = useGetTransactionsQuery({ limit: 5 });
  const [addWatchlist] = useAddWatchlistMutation();

  async function handleAddWatchlist(symbol) {
    try {
      await addWatchlist(symbol).unwrap();
      dispatch(
        addToast({ type: 'success', title: 'Added to watchlist', message: `${symbol} pinned.` }),
      );
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          title: 'Could not pin stock',
          message: extractErrorMessage(err),
        }),
      );
    }
  }

  if (summaryQ.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Portfolio Dashboard" subtitle="Loading simulated equity metrics..." />
        <SkeletonRows rows={5} label="Loading portfolio dashboard" />
      </div>
    );
  }

  if (summaryQ.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="Portfolio Dashboard" subtitle="Paper account summary" />
        <ErrorState message="Could not load portfolio summary." onRetry={summaryQ.refetch} />
      </div>
    );
  }

  const summary = unwrapPayload(summaryQ, 'summary');
  const holdings = unwrapPayload(holdingsQ, 'holdings', []);
  const watchlist = unwrapPayload(watchlistQ, 'items', []);
  const openOrders = unwrapPayload(ordersQ, 'orders', []);
  const allocation = unwrapPayload(allocationQ, 'allocation');
  const performance = unwrapPayload(performanceQ, 'performance');
  const overview = overviewQ?.data?.data || null;
  const catalogStocks = unwrapPayload(stocksQ, 'stocks', []);
  const transactions = unwrapPayload(transactionsQ, 'transactions', []);
  const marketStatus = extractMarketStatus(marketStatusQ.data);
  const suggestedStocks = resolveSuggestedStocks(catalogStocks, overview);

  return (
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Portfolio Dashboard"
        subtitle={`Simulated paper portfolio • ${marketStatus.label}`}
        actions={
          <>
            <Link to="/market" className="gd-secondary">
              <Compass aria-hidden="true" />
              <span>Explore Markets</span>
            </Link>
            <Link to="/terminal" className="gd-primary">
              <Activity aria-hidden="true" />
              <span>Trade Terminal</span>
            </Link>
          </>
        }
      />

      <div className="bento-grid items-stretch">
        <UsMarketBenchmarksTile
          catalogStocks={catalogStocks}
          liveQuotesMap={liveQuotesMap}
          overview={overview}
          isLoading={stocksQ.isLoading}
        />

        <HeroAccountBentoTile summary={summary} marketStatus={marketStatus} />

        <GlassPanel
          title="Asset Allocation"
          action={<PieChart className="h-4 w-4 text-brand" aria-hidden="true" />}
          className="order-3 xl:order-3 col-span-12 md:col-span-6 xl:col-span-3 flex flex-col"
        >
          <div className="flex flex-1 flex-col justify-center">
            <AllocationDonut slices={allocation?.slices || []} compact />
          </div>
        </GlassPanel>
      </div>

      {holdings.length === 0 ? (
        <OnboardingStarterCard
          suggestedStocks={suggestedStocks}
          watchlist={watchlist}
          onAddWatchlist={handleAddWatchlist}
        />
      ) : null}

      <div className="bento-grid items-stretch">
        <GlassPanel className="col-span-12 xl:col-span-8 flex flex-col justify-between">
          <PortfolioValueChart
            performance={performance}
            fallbackValue={summary?.totalValue}
            range={perfRange}
            onRangeChange={setPerfRange}
            isLoading={performanceQ.isLoading}
            showValue={false}
          />
        </GlassPanel>

        <div className="col-span-12 xl:col-span-4 flex">
          <DashboardWatchlistCard
            watchlist={watchlist}
            suggestedStocks={suggestedStocks}
            onAddWatchlist={handleAddWatchlist}
            className="w-full h-full flex flex-col"
          />
        </div>

        <div className="col-span-12 lg:col-span-7">
          <TopHoldingsCard holdings={holdings} onBrowseMarket={() => navigate('/market')} />
        </div>

        <div className="col-span-12 lg:col-span-5">
          <OpenOrdersCard openOrders={openOrders} />
        </div>

        <div className="col-span-12 lg:col-span-6">
          <MoversTrendingCard overview={overview} />
        </div>

        <div className="col-span-12 lg:col-span-6">
          <RecentTransactionsCard transactions={transactions} />
        </div>
      </div>
    </div>
  );
}

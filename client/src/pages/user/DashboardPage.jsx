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
import { AnimatedNumber } from '../../components/ui/AnimatedNumber.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.jsx';
import { RubberSegment } from '../../components/ui/RubberSegment.jsx';
import { Sparkline } from '../../components/ui/Sparkline.jsx';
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
    <Card
      variant="hero"
      aria-label="Account summary metrics"
      className="order-1 xl:order-2 col-span-12 xl:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-brand-border bg-brand-surface text-brand">
            <Wallet className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-content-secondary">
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

      <div className="text-center py-1 sm:py-2">
        <p className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-content-primary text-glow-violet tabular-nums">
          <AnimatedNumber value={totalValue} format={(v) => formatMoneyDisplay(v, 2)} />
        </p>
        <p className="mt-2 text-xs text-content-muted tabular-nums">
          Invested in equities:{' '}
          <span className="font-medium text-content-secondary">
            {formatMoneyDisplay(invested ?? 0, 2)}
          </span>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="bento-subtile p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-content-muted">Buying Power</span>
            <Badge variant="neutral" size="xs">
              USD
            </Badge>
          </div>
          <p className="mt-1.5 font-display text-xl font-bold text-content-primary text-glow-violet tabular-nums">
            <AnimatedNumber value={availableCash} format={(v) => formatMoneyDisplay(v, 2)} />
          </p>
          <p className="mt-0.5 text-[11px] text-content-muted tabular-nums">
            Reserved: {formatMoneyDisplay(reservedCash ?? 0, 2)}
          </p>
        </div>

        <div className="bento-subtile p-3.5 sm:p-4">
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

        <div className="bento-subtile px-4 py-3 sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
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
    </Card>
  );
}

function UsMarketBenchmarksTile({ catalogStocks, liveQuotesMap, overview, isLoading }) {
  const benchmarks = computeUsBenchmarks(catalogStocks, liveQuotesMap, overview);

  return (
    <Card
      aria-label="US market index proxies"
      className="order-2 xl:order-1 col-span-12 md:col-span-6 xl:col-span-3 flex flex-col"
    >
      <CardHeader className="py-3.5 px-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-brand" aria-hidden="true" />
            <CardTitle as="h2" className="font-display text-sm font-semibold text-content-primary">
              US Market Proxies
            </CardTitle>
          </div>
          <Badge variant="purple" size="xs">
            SIMULATED
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-3.5 pt-2.5 space-y-2 flex-1 flex flex-col justify-center">
        {benchmarks.map((idx) => (
          <Link
            key={idx.id}
            to="/market"
            className="bento-subtile group flex items-center justify-between gap-2.5 p-2.5 transition-colors hover:bg-[var(--glass-bg-hover)] hover:border-brand-border"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-content-primary group-hover:text-brand transition-colors">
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
      </CardContent>
    </Card>
  );
}

function OnboardingStarterCard({ suggestedStocks, watchlist, onAddWatchlist }) {
  const watchedSet = new Set((watchlist || []).map((w) => w.symbol));

  return (
    <Card className="border-brand-border p-5 sm:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-border bg-brand-surface px-2.5 py-0.5 text-[11px] font-semibold text-brand">
            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ready to trade</span>
          </div>
          <h2 className="font-display text-base sm:text-lg font-bold text-content-primary">
            Buy your first US stock
          </h2>
          <p className="max-w-xl text-xs text-content-secondary leading-relaxed">
            Your paper-trading account is funded in simulated USD. Explore popular stocks below or
            open the terminal to place your first market or limit order.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link to="/market">
            <Button variant="primary" size="sm" leftIcon={Compass}>
              Buy your first stock
            </Button>
          </Link>
          <Link to="/terminal">
            <Button variant="secondary" size="sm" leftIcon={Activity}>
              Open Terminal
            </Button>
          </Link>
        </div>
      </div>

      {suggestedStocks.length > 0 ? (
        <div className="mt-5 border-t border-border-subtle pt-4">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
            Popular US Stocks
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {suggestedStocks.slice(0, 4).map((stock) => {
              const isWatched = watchedSet.has(stock.symbol);
              return (
                <div
                  key={stock.symbol}
                  className="bento-subtile flex flex-col justify-between gap-2.5 p-3.5"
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
                    <button
                      type="button"
                      disabled={isWatched}
                      onClick={() => onAddWatchlist(stock.symbol)}
                      aria-label={
                        isWatched ? `${stock.symbol} in watchlist` : `Watch ${stock.symbol}`
                      }
                      className="royal-btn-secondary px-2.5 py-1 text-[10px] font-semibold text-content-secondary hover:text-content-primary disabled:opacity-60"
                    >
                      {isWatched ? 'Watched' : '+ Watch'}
                    </button>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="font-display text-sm font-bold text-content-primary">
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
                    className="royal-btn-primary inline-flex items-center justify-center py-1.5 text-[11px] font-semibold text-white"
                  >
                    View & Trade
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function TopHoldingsCard({ holdings, onBrowseMarket }) {
  return (
    <Card>
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-brand" aria-hidden="true" />
            <CardTitle as="h2" className="font-display text-sm font-semibold text-content-primary">
              Holdings
            </CardTitle>
          </div>
          <Link
            to="/portfolio"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            <span>Portfolio</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {holdings.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No stock holdings yet"
              description="Buy shares from the Markets page or Terminal to track holdings and P/L here."
              action={
                <Button variant="secondary" size="sm" onClick={onBrowseMarket}>
                  Browse Markets
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle text-xs">
            {holdings.slice(0, 5).map((h) => {
              const trendData = [Number(h.avgCost || h.lastPrice || 0), Number(h.lastPrice || 0)];
              return (
                <li
                  key={h.symbol}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--glass-bg-hover)] transition-colors"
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

                  <div className="text-right tabular-nums shrink-0">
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
      </CardContent>
    </Card>
  );
}

function DashboardWatchlistCard({ watchlist, suggestedStocks, onAddWatchlist, className = '' }) {
  const popularSuggestions = suggestedStocks.slice(0, 3);

  return (
    <Card className={className}>
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Star className="h-4 w-4 text-warn fill-warn" aria-hidden="true" />
            <CardTitle as="h2" className="font-display text-sm font-semibold text-content-primary">
              Watchlist
            </CardTitle>
          </div>
          <Link
            to="/watchlist"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            <span>Manage</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {watchlist.length === 0 ? (
          <div className="p-5 space-y-3">
            <p className="text-xs text-content-secondary">
              Your watchlist is empty. Pin a stock to follow price changes right here.
            </p>
            {popularSuggestions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {popularSuggestions.map((s) => (
                  <button
                    key={s.symbol}
                    type="button"
                    onClick={() => onAddWatchlist(s.symbol)}
                    className="royal-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-content-primary"
                  >
                    <Plus className="h-3 w-3 text-brand" aria-hidden="true" />
                    <span>{s.symbol}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle text-xs">
            {watchlist.slice(0, 5).map((w) => (
              <li
                key={w.symbol}
                className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-[var(--glass-bg-hover)] transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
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
                <div className="flex items-center gap-2.5 tabular-nums shrink-0">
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
                    className="royal-btn-primary px-3 py-1 text-[11px] font-semibold text-white"
                  >
                    Trade
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function OpenOrdersCard({ openOrders }) {
  return (
    <Card>
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-brand" aria-hidden="true" />
            <CardTitle as="h2" className="font-display text-sm font-semibold text-content-primary">
              Open Orders
            </CardTitle>
          </div>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            <span>All orders</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {openOrders.length === 0 ? (
          <p className="p-5 text-xs text-content-muted">No open limit orders queued.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-xs">
            {openOrders.map((o) => (
              <li
                key={o._id}
                className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-[var(--glass-bg-hover)] transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Badge variant={o.side === 'BUY' ? 'gain' : 'loss'} size="xs">
                    {o.side}
                  </Badge>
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
      </CardContent>
    </Card>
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
    <Card>
      <CardHeader className="py-3.5 px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {activeTab === 'trending' ? (
              <Flame className="h-4 w-4 text-warn" aria-hidden="true" />
            ) : (
              <TrendingUp className="h-4 w-4 text-brand" aria-hidden="true" />
            )}
            <CardTitle as="h2" className="font-display text-sm font-semibold text-content-primary">
              Market Movers
            </CardTitle>
          </div>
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
      </CardHeader>
      <CardContent className="p-0">
        {items.length === 0 ? (
          <p className="p-5 text-xs text-content-muted">
            Market movers data is not available right now.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle text-xs">
            {items.slice(0, 5).map((item) => (
              <li
                key={item.symbol}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-[var(--glass-bg-hover)] transition-colors"
              >
                <div className="min-w-0">
                  <Link
                    to={`/stocks/${item.symbol}`}
                    className="text-sm font-bold text-content-primary hover:text-brand"
                  >
                    {item.symbol}
                  </Link>
                  <p className="truncate text-[11px] text-content-muted max-w-[170px]">
                    {item.name}
                  </p>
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
                    className="royal-btn-secondary px-3 py-1 text-[11px] font-semibold text-content-primary"
                  >
                    Trade
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function RecentTransactionsCard({ transactions }) {
  return (
    <Card>
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-brand" aria-hidden="true" />
            <CardTitle as="h2" className="font-display text-sm font-semibold text-content-primary">
              Recent Activity
            </CardTitle>
          </div>
          <Link
            to="/history"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            <span>History</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {transactions.length === 0 ? (
          <p className="p-5 text-xs text-content-muted">
            Your cash ledger entries and fills will appear here.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle text-xs">
            {transactions.slice(0, 5).map((tx) => {
              const isPos = Number(tx.amount || 0) > 0;
              return (
                <li
                  key={tx._id}
                  className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-[var(--glass-bg-hover)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          tx.type?.includes('BUY')
                            ? 'loss'
                            : tx.type?.includes('SELL') || tx.type?.includes('CREDIT')
                              ? 'gain'
                              : 'neutral'
                        }
                        size="xs"
                      >
                        {tx.type}
                      </Badge>
                      <span className="truncate text-[11px] text-content-muted">
                        {formatTimestamp(tx.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-content-secondary max-w-[240px]">
                      {tx.description || 'Account ledger entry'}
                    </p>
                  </div>
                  <span
                    className={`font-semibold tabular-nums shrink-0 ${isPos ? 'text-gain-text' : 'text-loss-text'}`}
                  >
                    {formatSignedMoney(tx.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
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
        <h1 className="font-display text-3xl font-bold tracking-tight text-content-primary text-glow-violet">
          Portfolio <span className="text-royal-gradient">Dashboard</span>
        </h1>
        <SkeletonRows rows={5} label="Loading portfolio dashboard" />
      </div>
    );
  }

  if (summaryQ.isError) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-content-primary text-glow-violet">
          Portfolio <span className="text-royal-gradient">Dashboard</span>
        </h1>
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-content-primary text-glow-violet">
            Portfolio <span className="text-royal-gradient">Dashboard</span>
          </h1>
          <p className="mt-1 text-xs text-content-muted">
            Simulated paper portfolio • {marketStatus.label}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link to="/market">
            <Button variant="secondary" size="sm" leftIcon={Compass}>
              Explore Markets
            </Button>
          </Link>
          <Link to="/terminal">
            <Button variant="primary" size="sm" leftIcon={Activity}>
              Trade Terminal
            </Button>
          </Link>
        </div>
      </div>

      {/* Floating Hero Trio: Left US Proxies | Center Account Value Hero | Right Asset Allocation */}
      <div className="bento-grid items-stretch">
        <UsMarketBenchmarksTile
          catalogStocks={catalogStocks}
          liveQuotesMap={liveQuotesMap}
          overview={overview}
          isLoading={stocksQ.isLoading}
        />

        <HeroAccountBentoTile summary={summary} marketStatus={marketStatus} />

        <Card className="order-3 xl:order-3 col-span-12 md:col-span-6 xl:col-span-3 flex flex-col">
          <CardHeader className="py-3.5 px-4">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-brand" aria-hidden="true" />
              <CardTitle
                as="h2"
                className="font-display text-sm font-semibold text-content-primary"
              >
                Asset Allocation
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2 flex-1 flex flex-col justify-center">
            <AllocationDonut slices={allocation?.slices || []} compact />
          </CardContent>
        </Card>
      </div>

      {holdings.length === 0 ? (
        <OnboardingStarterCard
          suggestedStocks={suggestedStocks}
          watchlist={watchlist}
          onAddWatchlist={handleAddWatchlist}
        />
      ) : null}

      {/* Secondary Bento Grid: Portfolio Equity, Watchlist, Holdings, Orders, Movers & Activity */}
      <div className="bento-grid items-stretch">
        <Card className="col-span-12 xl:col-span-8 p-5 sm:p-6 flex flex-col justify-between">
          <PortfolioValueChart
            performance={performance}
            fallbackValue={summary?.totalValue}
            range={perfRange}
            onRangeChange={setPerfRange}
            isLoading={performanceQ.isLoading}
            showValue={false}
          />
        </Card>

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

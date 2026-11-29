import { lazy, Suspense, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, ShieldAlert, Star } from 'lucide-react';
import {
  useAddWatchlistMutation,
  useGetMarketStatusQuery,
  useGetPortfolioHoldingsQuery,
  useGetStockDetailQuery,
  useGetStockHistoryQuery,
  useGetStockProfileQuery,
  useGetWatchlistQuery,
  useRemoveWatchlistMutation,
} from '../../app/api.js';
import { ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { PriceBadge } from '../../components/PriceBadge.jsx';
import { PriceChange } from '../../components/PriceChange.jsx';
import { TradeTicket } from '../../components/TradeTicket.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { selectLiveQuote } from '../../features/realtime/realtimeSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractErrorMessage, formatMoneyDisplay } from '../../lib/formatters.js';
import { extractMarketStatus } from '../../lib/marketStatus.js';
import { useStockSubscription } from '../../lib/socketClient.js';

const CandlestickChart = lazy(() =>
  import('../../components/CandlestickChart.jsx').then((m) => ({
    default: m.CandlestickChart || m.TradingViewChart || m.default,
  })),
);

function formatStatValue(val, type) {
  if (val === null || val === undefined || val === '') return 'Unavailable';
  if (type === 'money') return formatMoneyDisplay(val, 2);
  if (type === 'number') {
    const n = Number(val);
    return Number.isFinite(n) ? n.toLocaleString('en-US') : 'Unavailable';
  }
  if (type === 'cap') {
    const cap = Number(val);
    if (!Number.isFinite(cap) || cap <= 0) return 'Unavailable';
    if (cap >= 1e12) return `$${(cap / 1e12).toFixed(2)}T`;
    if (cap >= 1e9) return `$${(cap / 1e9).toFixed(2)}B`;
    if (cap >= 1e6) return `$${(cap / 1e6).toFixed(1)}M`;
    return formatMoneyDisplay(cap, 0);
  }
  return String(val);
}

function DayRangeBar({ low, high, current, label }) {
  const lowNum = Number(low);
  const highNum = Number(high);
  const currNum = Number(current);
  if (!Number.isFinite(lowNum) || !Number.isFinite(highNum) || highNum <= lowNum) return null;

  const pct = Number.isFinite(currNum)
    ? Math.max(0, Math.min(100, ((currNum - lowNum) / (highNum - lowNum)) * 100))
    : 50;

  return (
    <div className="mt-4 rounded-xl liquid-glass-subtle p-3.5 tabular-nums">
      <div className="flex items-center justify-between text-[11px] text-content-muted mb-2">
        <span>Low: {formatMoneyDisplay(lowNum, 2)}</span>
        <span className="font-semibold text-content-secondary">{label}</span>
        <span>High: {formatMoneyDisplay(highNum, 2)}</span>
      </div>
      <div className="relative h-2 w-full rounded-full bg-app-subtle">
        <div
          className="h-full rounded-full bg-gradient-to-r from-loss via-warn to-gain"
          style={{ width: `${pct}%` }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full border-2 border-app-surface bg-brand shadow"
          style={{ left: `${pct}%` }}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

function resolveRangeBounds(quote) {
  const safeQuote = quote || {};
  const has52W =
    Number.isFinite(Number(safeQuote.week52Low)) && Number.isFinite(Number(safeQuote.week52High));
  return {
    low: has52W ? safeQuote.week52Low : safeQuote.low,
    high: has52W ? safeQuote.week52High : safeQuote.high,
    current: safeQuote.price,
    label: has52W ? '52-Week Price Range' : "Today's Price Range",
  };
}

function StockStatisticsCard({ quote, profile }) {
  const marketCapVal = quote?.marketCap ?? profile?.marketCap;
  const stats = [
    { label: 'Open', value: formatStatValue(quote?.open, 'money') },
    { label: 'Day High', value: formatStatValue(quote?.high, 'money') },
    { label: 'Day Low', value: formatStatValue(quote?.low, 'money') },
    { label: 'Prev Close', value: formatStatValue(quote?.previousClose, 'money') },
    { label: 'Volume', value: formatStatValue(quote?.volume, 'number') },
    { label: 'Market Cap', value: formatStatValue(marketCapVal, 'cap') },
    { label: '52W High', value: formatStatValue(quote?.week52High, 'money') },
    { label: '52W Low', value: formatStatValue(quote?.week52Low, 'money') },
  ];
  const bounds = resolveRangeBounds(quote);

  return (
    <Card>
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center justify-between">
          <CardTitle as="h2" className="text-sm font-semibold text-content-primary">
            Key Statistics
          </CardTitle>
          <span className="text-[11px] font-medium text-content-muted">USD</span>
        </div>
      </CardHeader>
      <CardContent className="p-5 pt-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="bento-subtile p-3">
              <p className="text-[11px] font-medium text-content-muted">{s.label}</p>
              <p className="mt-1 text-sm font-semibold text-content-primary tabular-nums">
                {s.value}
              </p>
            </div>
          ))}
        </div>
        <DayRangeBar
          low={bounds.low}
          high={bounds.high}
          current={bounds.current}
          label={bounds.label}
        />
      </CardContent>
    </Card>
  );
}

function UserPositionSnapshot({ symbol }) {
  const { data: holdingsData } = useGetPortfolioHoldingsQuery();
  const holdings = holdingsData?.data?.holdings || [];
  const position = holdings.find((h) => h.symbol === symbol);

  if (!position) return null;

  const avgCost = position.avgCost ?? position.averageBuyPrice ?? position.avgPrice;
  const lastPrice = Number(position.lastPrice ?? position.currentPrice ?? 0);
  const totalValue = position.marketValue ?? Number(position.quantity) * lastPrice;
  const pnl = position.unrealizedPnl ?? position.totalPnl ?? '0';
  const pnlPct = position.unrealizedPnlPct;

  return (
    <Card className="border-brand-border">
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center justify-between gap-2">
          <CardTitle as="h3" className="text-xs font-bold uppercase tracking-wider text-brand">
            Your {symbol} Position
          </CardTitle>
          <Badge variant="brand" size="xs">
            Holding
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-5 pt-3">
        <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
          <div className="bento-subtile p-3">
            <p className="text-content-muted text-[11px]">Shares Held</p>
            <p className="mt-1 text-sm font-bold text-content-primary">
              {Number(position.quantity).toLocaleString('en-US')}
            </p>
            {Number(position.lockedQuantity) > 0 ? (
              <p className="mt-0.5 text-[10px] text-content-muted">
                {position.lockedQuantity} locked in orders
              </p>
            ) : null}
          </div>
          <div className="bento-subtile p-3">
            <p className="text-content-muted text-[11px]">Average Cost</p>
            <p className="mt-1 text-sm font-semibold text-content-primary">
              {formatMoneyDisplay(avgCost, 2)}
            </p>
          </div>
          <div className="bento-subtile p-3">
            <p className="text-content-muted text-[11px]">Market Value</p>
            <p className="mt-1 text-sm font-bold text-content-primary">
              {formatMoneyDisplay(totalValue, 2)}
            </p>
          </div>
          <div className="bento-subtile p-3">
            <p className="text-content-muted text-[11px]">Unrealized P/L</p>
            <div className="mt-1">
              <PriceChange value={pnl} percent={pnlPct} size="sm" />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CompanyProfileCard({ stock, profile }) {
  if (!profile) return null;
  return (
    <Card>
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-brand" aria-hidden="true" />
          <CardTitle as="h2" className="text-sm font-semibold text-content-primary">
            About {stock?.name || stock?.symbol}
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="p-5 pt-3 space-y-3">
        <dl className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="bento-subtile p-3">
            <dt className="text-content-muted text-[11px]">Exchange</dt>
            <dd className="font-semibold text-content-primary mt-0.5">
              {profile.exchange || stock?.exchange || 'NASDAQ'}
            </dd>
          </div>
          <div className="bento-subtile p-3">
            <dt className="text-content-muted text-[11px]">Sector</dt>
            <dd className="font-semibold text-content-primary mt-0.5">
              {profile.sector || stock?.sector || 'Unavailable'}
            </dd>
          </div>
          <div className="bento-subtile p-3">
            <dt className="text-content-muted text-[11px]">Industry</dt>
            <dd className="font-semibold text-content-primary mt-0.5">
              {profile.industry || stock?.industry || 'Unavailable'}
            </dd>
          </div>
        </dl>
        {profile.description ? (
          <p className="text-xs leading-relaxed text-content-secondary border-t border-border-subtle pt-3">
            {profile.description}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function WatchlistToggleButton({ isWatched, onToggleWatchlist }) {
  return (
    <button
      type="button"
      onClick={onToggleWatchlist}
      aria-pressed={isWatched}
      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors select-none ${
        isWatched
          ? 'border-warn-border bg-warn-surface text-warn-text'
          : 'liquid-glass-subtle text-content-primary hover:border-border-strong'
      }`}
    >
      <Star
        className={`h-4 w-4 ${isWatched ? 'fill-warn text-warn' : 'text-content-muted'}`}
        aria-hidden="true"
      />
      <span>{isWatched ? 'Watchlisted' : 'Watchlist'}</span>
    </button>
  );
}

function StockHeaderQuoteRow({ quote, marketStatus }) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <span className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-content-primary text-glow-violet tabular-nums">
        {formatMoneyDisplay(quote?.price, 2)}
      </span>
      <PriceChange value={quote?.change} percent={quote?.changePercent} size="lg" />
      {quote ? (
        <PriceBadge source={quote.source} asOf={quote.asOf} isStale={quote.isStale} />
      ) : null}
      {marketStatus?.isOpen !== null ? (
        <span className="text-xs font-medium text-content-muted">• {marketStatus.label}</span>
      ) : null}
    </div>
  );
}

function StockHeaderTitleBar({ symbolLabel, stock, exchangeLabel, halted }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Link
        to="/market"
        className="inline-flex items-center gap-1 rounded-full liquid-glass-subtle px-3 py-1 text-xs text-content-secondary hover:text-content-primary transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Markets</span>
      </Link>
      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-content-primary text-glow-violet">
        {symbolLabel}
      </h1>
      <span className="text-sm font-medium text-content-secondary">{stock?.name}</span>
      {exchangeLabel ? (
        <Badge variant="neutral" size="xs">
          {exchangeLabel}
        </Badge>
      ) : null}
      {halted ? (
        <Badge variant="loss" size="xs">
          <ShieldAlert className="h-3 w-3 mr-1" aria-hidden="true" />
          Trading Halted
        </Badge>
      ) : null}
    </div>
  );
}

function StockHeader({
  stock,
  profile,
  liveQuote,
  marketStatus,
  isWatched,
  onToggleWatchlist,
  onQuickSide,
}) {
  const quote = liveQuote || stock?.quote;
  const exchangeLabel = profile?.exchange || stock?.exchange;
  const halted = Boolean(stock && !stock.isTradable);
  const symbolLabel = stock?.symbol || '';

  return (
    <Card variant="hero" className="p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1.5">
        <StockHeaderTitleBar
          symbolLabel={symbolLabel}
          stock={stock}
          exchangeLabel={exchangeLabel}
          halted={halted}
        />
        <StockHeaderQuoteRow quote={quote} marketStatus={marketStatus} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onQuickSide('BUY')}
          className="hidden xl:inline-flex royal-btn-primary bg-brand px-4 py-2 text-xs font-bold text-white shadow-sm transition-all"
        >
          Buy {symbolLabel}
        </button>
        <button
          type="button"
          onClick={() => onQuickSide('SELL')}
          className="hidden xl:inline-flex royal-btn-danger-pill bg-loss px-4 py-2 text-xs font-bold text-white shadow-sm transition-all"
        >
          Sell {symbolLabel}
        </button>
        <WatchlistToggleButton isWatched={isWatched} onToggleWatchlist={onToggleWatchlist} />
      </div>
    </Card>
  );
}

function StockDetailBody({
  upperSymbol,
  quote,
  candles,
  range,
  setRange,
  isHistoryLoading,
  profile,
  stock,
  quickSide,
  isMarketOpen,
  simulationMode,
  isTradable,
}) {
  return (
    <div className="bento-grid xl:items-start">
      <div className="col-span-12 xl:col-span-8 space-y-5">
        <Suspense fallback={<SkeletonRows rows={6} label="Loading chart component" />}>
          <CandlestickChart
            symbol={upperSymbol}
            candles={candles}
            range={range}
            onRangeChange={setRange}
            isLoading={isHistoryLoading}
            source={quote?.source || 'SIMULATED'}
            asOf={quote?.asOf}
          />
        </Suspense>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-12 items-stretch">
          <div className="md:col-span-7">
            <StockStatisticsCard quote={quote} profile={profile} />
          </div>
          <div className="md:col-span-5">
            <CompanyProfileCard stock={stock} profile={profile} />
          </div>
        </div>
      </div>

      <div
        id="stock-trade-ticket"
        className="col-span-12 xl:col-span-4 space-y-5 xl:sticky xl:top-20"
      >
        <div className="hidden xl:block">
          <TradeTicket
            symbol={upperSymbol}
            quote={quote}
            initialSide={quickSide}
            isMarketOpen={isMarketOpen}
            simulationMode={simulationMode}
            isTradable={isTradable}
          />
        </div>
        <UserPositionSnapshot symbol={upperSymbol} />
      </div>
    </div>
  );
}

function MobileTradeBar({ symbol, halted, onOpenSide }) {
  return (
    <div className="liquid-glass-chrome fixed bottom-[74px] left-3 right-3 z-20 flex items-center justify-between gap-2 rounded-xl border border-border-strong p-2.5 shadow-xl xl:hidden">
      <div className="pl-2 min-w-0">
        <p className="text-xs font-bold text-content-primary truncate">Trade {symbol}</p>
        <p className="text-[11px] text-content-muted">Simulated USD order</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={halted}
          onClick={() => onOpenSide('BUY')}
          className="rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
        >
          Buy
        </button>
        <button
          type="button"
          disabled={halted}
          onClick={() => onOpenSide('SELL')}
          className="rounded-xl bg-loss px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
        >
          Sell
        </button>
      </div>
    </div>
  );
}

function useStockWatchlist(upperSymbol) {
  const dispatch = useDispatch();
  const watchlistQ = useGetWatchlistQuery();
  const [addWatchlist] = useAddWatchlistMutation();
  const [removeWatchlist] = useRemoveWatchlistMutation();

  const watchedItems = watchlistQ.data?.data?.items || [];
  const serverWatchlisted = watchedItems.some((w) => w.symbol === upperSymbol);
  const [optimisticWatched, setOptimisticWatched] = useState(null);

  useEffect(() => {
    setOptimisticWatched(null);
  }, [upperSymbol, serverWatchlisted]);

  const isWatched = optimisticWatched !== null ? optimisticWatched : serverWatchlisted;

  async function toggleWatchlist() {
    const nextState = !isWatched;
    setOptimisticWatched(nextState);
    try {
      await (nextState ? addWatchlist(upperSymbol) : removeWatchlist(upperSymbol)).unwrap();
      const msg = nextState ? `${upperSymbol} added to your watchlist.` : `${upperSymbol} removed.`;
      dispatch(addToast({ type: 'success', title: 'Watchlist updated', message: msg }));
    } catch (err) {
      setOptimisticWatched(!nextState);
      dispatch(
        addToast({
          type: 'error',
          title: 'Watchlist update failed',
          message: extractErrorMessage(err),
        }),
      );
    }
  }

  return { isWatched, toggleWatchlist };
}

export default function StockDetailPage() {
  const { symbol = 'AAPL' } = useParams();
  const upperSymbol = symbol.toUpperCase();
  const [range, setRange] = useState('1M');
  const [quickSide, setQuickSide] = useState('BUY');
  const [mobileTicketOpen, setMobileTicketOpen] = useState(false);
  const liveQuote = useSelector(selectLiveQuote(upperSymbol));

  useStockSubscription(upperSymbol);

  const detailQ = useGetStockDetailQuery(upperSymbol);
  const historyQ = useGetStockHistoryQuery({ symbol: upperSymbol, range });
  const profileQ = useGetStockProfileQuery(upperSymbol);
  const marketStatusQ = useGetMarketStatusQuery();
  const { isWatched, toggleWatchlist } = useStockWatchlist(upperSymbol);

  function handleDesktopQuickSide(side) {
    setQuickSide(side);
    const el = document.getElementById('stock-trade-ticket');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function handleMobileQuickSide(side) {
    setQuickSide(side);
    setMobileTicketOpen(true);
  }

  if (detailQ.isLoading) return <SkeletonRows rows={6} label={`Loading ${upperSymbol} details`} />;
  if (detailQ.isError) {
    return (
      <ErrorState
        message={`Could not load stock details for ${upperSymbol}.`}
        onRetry={detailQ.refetch}
      />
    );
  }

  const stock = detailQ.data?.data?.stock;
  const activeQuote = liveQuote || stock?.quote;
  const candles = historyQ.data?.data?.candles || [];
  const profile = profileQ.data?.data?.profile;
  const marketStatus = extractMarketStatus(marketStatusQ.data);
  const isTradable = stock?.isTradable !== false;

  return (
    <div className="space-y-6 pb-24 xl:pb-0 animate-page-enter">
      <StockHeader
        stock={stock}
        profile={profile}
        liveQuote={liveQuote}
        marketStatus={marketStatus}
        isWatched={isWatched}
        onToggleWatchlist={toggleWatchlist}
        onQuickSide={handleDesktopQuickSide}
      />

      <StockDetailBody
        upperSymbol={upperSymbol}
        quote={activeQuote}
        candles={candles}
        range={range}
        setRange={setRange}
        isHistoryLoading={historyQ.isLoading}
        profile={profile}
        stock={stock}
        quickSide={quickSide}
        isMarketOpen={marketStatus.isOpen}
        simulationMode={marketStatus.canTradeAfterHours}
        isTradable={isTradable}
      />

      <MobileTradeBar
        symbol={upperSymbol}
        halted={!isTradable}
        onOpenSide={handleMobileQuickSide}
      />

      <Modal
        isOpen={mobileTicketOpen}
        onClose={() => setMobileTicketOpen(false)}
        title={`${quickSide === 'BUY' ? 'Buy' : 'Sell'} ${upperSymbol}`}
        maxWidth="max-w-md"
      >
        <TradeTicket
          symbol={upperSymbol}
          quote={activeQuote}
          initialSide={quickSide}
          isMarketOpen={marketStatus.isOpen}
          simulationMode={marketStatus.canTradeAfterHours}
          isTradable={isTradable}
          onOrderPlaced={() => setMobileTicketOpen(false)}
          className="border-0 p-0 shadow-none"
        />
      </Modal>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, LayoutGrid, Plus, Star, Table2, Trash2 } from 'lucide-react';
import {
  useAddWatchlistMutation,
  useGetWatchlistQuery,
  useRemoveWatchlistMutation,
} from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { PriceBadge } from '../../components/PriceBadge.jsx';
import { PriceChange } from '../../components/PriceChange.jsx';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { RubberSegment } from '../../components/ui/RubberSegment.jsx';
import { Sparkline } from '../../components/ui/Sparkline.jsx';
import { selectLiveQuotesMap } from '../../features/realtime/realtimeSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractErrorMessage, formatMoneyDisplay, formatTimestamp } from '../../lib/formatters.js';
import { useStockSubscription } from '../../lib/socketClient.js';

function getQuoteField(live, quote, field, fallback = null) {
  if (live && live[field] !== undefined) return live[field];
  if (quote && quote[field] !== undefined) return quote[field];
  return fallback;
}

function WatchlistBentoCard({ item, live, onRemove }) {
  const price = getQuoteField(live, item.quote, 'price');
  const change = getQuoteField(live, item.quote, 'change');
  const changePercent = getQuoteField(live, item.quote, 'changePercent');
  const source = getQuoteField(live, item.quote, 'source', 'SIMULATED');
  const asOf = getQuoteField(live, item.quote, 'asOf');
  const isStale = getQuoteField(live, item.quote, 'isStale');
  const numPrice = Number(price || 0);
  const numChange = Number(change || 0);
  const sparklineData = price ? [numPrice - numChange, numPrice - numChange * 0.4, numPrice] : [];

  return (
    <Card
      interactive
      className="col-span-12 sm:col-span-6 xl:col-span-4 p-5 flex flex-col justify-between gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link
              to={`/stocks/${item.symbol}`}
              className="font-display text-lg font-bold tracking-tight text-content-primary hover:text-brand transition-colors"
            >
              {item.symbol}
            </Link>
            {item.exchange ? (
              <Badge variant="neutral" size="xs">
                {item.exchange}
              </Badge>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-xs text-content-muted">
            {item.name || item.companyName}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRemove(item.symbol)}
          title={`Remove ${item.symbol} from watchlist`}
          aria-label={`Remove ${item.symbol}`}
          className="rounded-xl border border-transparent p-1.5 text-content-muted hover:border-loss-border hover:bg-loss-surface hover:text-loss-text transition-colors shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="bento-subtile flex items-center justify-between gap-3 p-3.5">
        <div className="tabular-nums">
          <p className="font-display text-xl font-bold text-content-primary text-glow-violet">
            {price ? formatMoneyDisplay(price, 2) : 'No quote'}
          </p>
          <div className="mt-0.5">
            <PriceChange value={change} percent={changePercent} size="xs" />
          </div>
        </div>
        <Sparkline data={sparklineData} width={72} height={26} />
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-col gap-1 min-w-0">
          <PriceBadge source={source} asOf={asOf} isStale={isStale} compact />
          {item.addedAt ? (
            <span className="text-content-muted truncate tabular-nums">
              Added {formatTimestamp(item.addedAt)}
            </span>
          ) : null}
        </div>
        <Link
          to={`/stocks/${item.symbol}`}
          className="royal-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-content-primary hover:text-brand shrink-0"
        >
          <span>Trade</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}

function WatchlistRow({ item, live, onRemove }) {
  const price = getQuoteField(live, item.quote, 'price');
  const change = getQuoteField(live, item.quote, 'change');
  const changePercent = getQuoteField(live, item.quote, 'changePercent');
  const source = getQuoteField(live, item.quote, 'source', 'SIMULATED');
  const asOf = getQuoteField(live, item.quote, 'asOf');
  const isStale = getQuoteField(live, item.quote, 'isStale');
  const numPrice = Number(price || 0);
  const numChange = Number(change || 0);
  const sparklineData = price ? [numPrice - numChange, numPrice - numChange * 0.4, numPrice] : [];

  return (
    <tr className="hover:bg-[var(--glass-bg-hover)] transition-colors">
      <td className="px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Link
            to={`/stocks/${item.symbol}`}
            className="text-sm font-bold text-content-primary hover:text-brand transition-colors"
          >
            {item.symbol}
          </Link>
          {item.exchange ? (
            <Badge variant="neutral" size="xs">
              {item.exchange}
            </Badge>
          ) : null}
        </div>
        <p className="text-[11px] text-content-muted">{item.name || item.companyName}</p>
      </td>

      <td className="px-4 py-3.5 text-right text-sm font-semibold text-content-primary tabular-nums">
        {price ? formatMoneyDisplay(price, 2) : 'No quote'}
      </td>

      <td className="px-4 py-3.5 text-right">
        <PriceChange value={change} percent={changePercent} size="xs" />
      </td>

      <td className="hidden sm:table-cell px-4 py-3.5 text-center">
        <div className="flex justify-center">
          <Sparkline data={sparklineData} width={65} height={18} />
        </div>
      </td>

      <td className="hidden md:table-cell px-4 py-3.5 text-content-muted whitespace-nowrap tabular-nums">
        {item.addedAt ? formatTimestamp(item.addedAt) : '—'}
      </td>

      <td className="px-4 py-3.5">
        <PriceBadge source={source} asOf={asOf} isStale={isStale} compact />
      </td>

      <td className="px-4 py-3.5 text-right">
        <div className="flex items-center justify-end gap-2">
          <Link
            to={`/stocks/${item.symbol}`}
            className="royal-btn-secondary inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-content-primary hover:text-brand"
          >
            <span>Trade</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => onRemove(item.symbol)}
            title={`Remove ${item.symbol} from watchlist`}
            aria-label={`Remove ${item.symbol}`}
            className="rounded-lg p-1.5 text-content-muted hover:bg-loss-surface hover:text-loss-text transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function WatchlistPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [symbolInput, setSymbolInput] = useState('');
  const [optimisticRemoved, setOptimisticRemoved] = useState([]);
  const [viewMode, setViewMode] = useState('bento');

  const watchlistQ = useGetWatchlistQuery();
  const [addWatchlist, { isLoading: isAdding }] = useAddWatchlistMutation();
  const [removeWatchlist] = useRemoveWatchlistMutation();

  const serverItems = useMemo(() => watchlistQ.data?.data?.items || [], [watchlistQ.data]);
  const liveQuotes = useSelector(selectLiveQuotesMap);

  useEffect(() => {
    setOptimisticRemoved([]);
  }, [serverItems]);

  const items = serverItems.filter((item) => !optimisticRemoved.includes(item.symbol));
  useStockSubscription(items.map((item) => item.symbol));

  const advancingCount = items.filter((item) => {
    const pct = Number(getQuoteField(liveQuotes[item.symbol], item.quote, 'changePercent', 0));
    return pct > 0;
  }).length;
  const exchangeCount = new Set(items.map((item) => item.exchange).filter(Boolean)).size;

  async function handleAdd(e) {
    e.preventDefault();
    const upper = symbolInput.trim().toUpperCase();
    if (!upper) return;
    try {
      await addWatchlist(upper).unwrap();
      setSymbolInput('');
      dispatch(
        addToast({ type: 'success', title: 'Watchlist updated', message: `${upper} added.` }),
      );
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Add failed', message: extractErrorMessage(err) }));
    }
  }

  async function handleRemove(symbol) {
    setOptimisticRemoved((prev) => [...prev, symbol]);
    try {
      await removeWatchlist(symbol).unwrap();
      dispatch(addToast({ type: 'info', title: 'Removed', message: `${symbol} removed.` }));
    } catch (err) {
      setOptimisticRemoved((prev) => prev.filter((s) => s !== symbol));
      dispatch(
        addToast({
          type: 'error',
          title: 'Remove failed (rolled back)',
          message: extractErrorMessage(err),
        }),
      );
    }
  }

  const viewItems = useMemo(
    () => [
      {
        value: 'bento',
        label: 'Grid',
        icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        value: 'table',
        label: 'Table',
        icon: <Table2 className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ],
    [],
  );

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Star className="h-5 w-5 text-warn fill-warn" aria-hidden="true" />
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-content-primary text-glow-violet">
              My <span className="text-royal-gradient">Watchlist</span>
            </h1>
          </div>
          <p className="mt-1 text-xs text-content-muted">
            Track simulated quotes and jump to quick trade tickets for saved stocks.
          </p>
        </div>

        <RubberSegment
          aria-label="Watchlist layout switcher"
          items={viewItems}
          value={viewMode}
          onChange={(val) => setViewMode(val)}
          size="md"
          radius={18}
          inset={3}
        />
      </div>

      <div className="bento-grid items-stretch">
        <Card
          variant="hero"
          className="col-span-12 lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-3"
        >
          <div>
            <h2 className="font-display text-sm font-semibold text-content-primary">
              Pin a Stock Symbol
            </h2>
            <p className="mt-0.5 text-xs text-content-muted">
              Add Indian NSE or US tickers to track simulated quotes.
            </p>
          </div>
          <form onSubmit={handleAdd} className="flex items-center gap-2">
            <label htmlFor="watchlist-add-symbol" className="sr-only">
              Add stock symbol
            </label>
            <input
              id="watchlist-add-symbol"
              type="text"
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value)}
              placeholder="Add symbol (e.g. NVDA or TCS)"
              maxLength={10}
              className="min-w-0 flex-1 rounded-control liquid-glass-subtle px-3.5 py-2 text-xs font-medium uppercase text-content-primary placeholder:normal-case placeholder:text-content-muted focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none transition-colors"
            />
            <Button
              type="submit"
              variant="buy"
              size="sm"
              loading={isAdding}
              disabled={!symbolInput.trim()}
              leftIcon={Plus}
            >
              Add
            </Button>
          </form>
        </Card>

        <div className="col-span-12 lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-content-muted">
              Tracked Symbols
            </span>
            <p className="mt-2 font-display text-3xl font-bold text-content-primary text-glow-violet tabular-nums">
              <AnimatedNumber value={items.length} format={(v) => Math.round(Number(v))} />
            </p>
            <span className="mt-1 text-[11px] text-content-muted">Persisted in watchlist</span>
          </Card>

          <Card className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-content-muted">
              Advancing Today
            </span>
            <p className="mt-2 font-display text-3xl font-bold text-gain-text tabular-nums">
              <AnimatedNumber value={advancingCount} format={(v) => Math.round(Number(v))} />
            </p>
            <span className="mt-1 text-[11px] text-content-muted">Positive daily move</span>
          </Card>

          <Card className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-content-muted">
              Markets Covered
            </span>
            <p className="mt-2 font-display text-3xl font-bold text-brand text-glow-violet tabular-nums">
              <AnimatedNumber value={exchangeCount || 1} format={(v) => Math.round(Number(v))} />
            </p>
            <span className="mt-1 text-[11px] text-content-muted">Active exchanges</span>
          </Card>
        </div>

        <div className="col-span-12">
          {watchlistQ.isLoading ? (
            <SkeletonRows rows={6} label="Loading watchlist" />
          ) : watchlistQ.isError ? (
            <ErrorState message="Could not load your watchlist." onRetry={watchlistQ.refetch} />
          ) : items.length === 0 ? (
            <EmptyState
              title="No stocks in your watchlist"
              description="Add a ticker symbol above or browse Markets to save stocks."
              action={
                <Button variant="secondary" size="sm" onClick={() => navigate('/market')}>
                  Browse Markets
                </Button>
              }
            />
          ) : viewMode === 'bento' ? (
            <div className="bento-grid">
              {items.map((item) => (
                <WatchlistBentoCard
                  key={item.symbol}
                  item={item}
                  live={liveQuotes[item.symbol]}
                  onRemove={handleRemove}
                />
              ))}
            </div>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] uppercase tracking-wider text-content-muted">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Stock / Exchange</th>
                      <th className="px-4 py-3 text-right font-semibold">Price</th>
                      <th className="px-4 py-3 text-right font-semibold">Change</th>
                      <th className="hidden sm:table-cell px-4 py-3 text-center font-semibold">
                        Trend
                      </th>
                      <th className="hidden md:table-cell px-4 py-3 font-semibold">Added</th>
                      <th className="px-4 py-3 font-semibold">Feed</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-content-primary">
                    {items.map((item) => (
                      <WatchlistRow
                        key={item.symbol}
                        item={item}
                        live={liveQuotes[item.symbol]}
                        onRemove={handleRemove}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

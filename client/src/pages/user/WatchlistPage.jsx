import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Globe,
  LayoutGrid,
  Plus,
  Star,
  Table2,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  useAddWatchlistMutation,
  useGetWatchlistQuery,
  useRemoveWatchlistMutation,
} from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { PriceBadge } from '../../components/PriceBadge.jsx';
import { PriceChange } from '../../components/PriceChange.jsx';
import {
  AnimatedNumber,
  GlassButton,
  GlassInput,
  GlassPanel,
  MetricCard,
  PageHeader,
  RubberSegment,
  Sparkline,
  StatusBadge,
} from '../../components/ui/index.js';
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
    <GlassPanel
      interactive
      className="col-span-12 sm:col-span-6 xl:col-span-4 flex flex-col justify-between gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link
              to={`/stocks/${item.symbol}`}
              className="text-lg font-extrabold tracking-tight text-content-primary transition-colors hover:text-brand"
            >
              {item.symbol}
            </Link>
            {item.exchange ? (
              <StatusBadge tone="ink" showDot={false}>
                {item.exchange}
              </StatusBadge>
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
          className="rounded-xl border border-transparent p-1.5 text-content-muted transition-colors hover:border-loss-border hover:bg-loss-surface hover:text-loss-text shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="gd-panel-subtle flex items-center justify-between gap-3 p-3.5">
        <div className="tabular-nums">
          <p className="text-xl font-extrabold text-content-primary">
            {price ? formatMoneyDisplay(price, 2) : 'No quote'}
          </p>
          <div className="mt-0.5">
            <PriceChange value={change} percent={changePercent} size="xs" />
          </div>
        </div>
        <Sparkline data={sparklineData} width={72} height={26} />
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex min-w-0 flex-col gap-1">
          <PriceBadge source={source} asOf={asOf} isStale={isStale} compact />
          {item.addedAt ? (
            <span className="truncate tabular-nums text-content-muted">
              Added {formatTimestamp(item.addedAt)}
            </span>
          ) : null}
        </div>
        <Link
          to={`/stocks/${item.symbol}`}
          className="gd-secondary !min-h-[32px] !px-3 !py-1 !text-xs shrink-0"
        >
          <span>Trade</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </GlassPanel>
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
    <tr className="transition-colors hover:bg-[var(--gd-inner)]">
      <td>
        <div className="flex items-center gap-2">
          <Link
            to={`/stocks/${item.symbol}`}
            className="text-sm font-bold text-content-primary transition-colors hover:text-brand"
          >
            {item.symbol}
          </Link>
          {item.exchange ? (
            <StatusBadge tone="ink" showDot={false}>
              {item.exchange}
            </StatusBadge>
          ) : null}
        </div>
        <p className="text-[11px] font-normal text-content-muted">
          {item.name || item.companyName}
        </p>
      </td>

      <td className="!text-right text-sm font-semibold tabular-nums text-content-primary">
        {price ? formatMoneyDisplay(price, 2) : 'No quote'}
      </td>

      <td className="!text-right">
        <PriceChange value={change} percent={changePercent} size="xs" />
      </td>

      <td className="hidden sm:table-cell !text-center">
        <div className="flex justify-center">
          <Sparkline data={sparklineData} width={65} height={18} />
        </div>
      </td>

      <td className="hidden md:table-cell whitespace-nowrap tabular-nums text-content-muted">
        {item.addedAt ? formatTimestamp(item.addedAt) : '—'}
      </td>

      <td>
        <PriceBadge source={source} asOf={asOf} isStale={isStale} compact />
      </td>

      <td className="!text-right">
        <div className="flex items-center justify-end gap-2">
          <Link
            to={`/stocks/${item.symbol}`}
            className="gd-secondary !min-h-[30px] !px-3 !py-1 !text-xs"
          >
            <span>Trade</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => onRemove(item.symbol)}
            title={`Remove ${item.symbol} from watchlist`}
            aria-label={`Remove ${item.symbol}`}
            className="rounded-lg p-1.5 text-content-muted transition-colors hover:bg-loss-surface hover:text-loss-text"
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
      <PageHeader
        title="My Watchlist"
        subtitle="Track simulated quotes and jump to quick trade tickets for saved stocks."
        actions={
          <RubberSegment
            aria-label="Watchlist layout switcher"
            items={viewItems}
            value={viewMode}
            onChange={(val) => setViewMode(val)}
            size="md"
            radius={18}
            inset={3}
          />
        }
      />

      <div className="bento-grid items-stretch">
        <GlassPanel
          variant="hero"
          title="Pin a Stock Symbol"
          subtitle="Add Indian NSE or US tickers to track simulated quotes."
          className="col-span-12 lg:col-span-5 flex flex-col justify-between gap-3"
        >
          <form onSubmit={handleAdd} className="flex items-center gap-2">
            <label htmlFor="watchlist-add-symbol" className="sr-only">
              Add stock symbol
            </label>
            <GlassInput
              id="watchlist-add-symbol"
              type="text"
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value)}
              placeholder="Add symbol (e.g. NVDA or TCS)"
              maxLength={10}
              inputClassName="uppercase placeholder:normal-case font-semibold"
              className="flex-1 min-w-0"
            />
            <GlassButton
              type="submit"
              variant="buy"
              size="sm"
              loading={isAdding}
              disabled={!symbolInput.trim()}
              leftIcon={Plus}
            >
              Add
            </GlassButton>
          </form>
        </GlassPanel>

        <div className="col-span-12 lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <MetricCard
            label="Tracked Symbols"
            icon={Star}
            tone="teal"
            value={<AnimatedNumber value={items.length} format={(v) => Math.round(Number(v))} />}
            detail="Persisted in watchlist"
          />
          <MetricCard
            label="Advancing Today"
            icon={TrendingUp}
            value={<AnimatedNumber value={advancingCount} format={(v) => Math.round(Number(v))} />}
            detail="Positive daily move"
          />
          <MetricCard
            label="Markets Covered"
            icon={Globe}
            value={
              <AnimatedNumber value={exchangeCount || 1} format={(v) => Math.round(Number(v))} />
            }
            detail="Active exchanges"
          />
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
                <GlassButton variant="secondary" size="sm" onClick={() => navigate('/market')}>
                  Browse Markets
                </GlassButton>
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
            <GlassPanel className="!p-3 sm:!p-4">
              <div className="gd-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Stock / Exchange</th>
                      <th scope="col" className="!text-right">
                        Price
                      </th>
                      <th scope="col" className="!text-right">
                        Change
                      </th>
                      <th scope="col" className="hidden sm:table-cell !text-center">
                        Trend
                      </th>
                      <th scope="col" className="hidden md:table-cell">
                        Added
                      </th>
                      <th scope="col">Feed</th>
                      <th scope="col" className="!text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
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
            </GlassPanel>
          )}
        </div>
      </div>
    </div>
  );
}

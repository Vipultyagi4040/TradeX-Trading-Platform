import { lazy, Suspense, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, Briefcase, ClipboardList, XCircle } from 'lucide-react';
import {
  useCancelOrderMutation,
  useGetMarketStatusQuery,
  useGetOrdersQuery,
  useGetPortfolioHoldingsQuery,
  useGetStockDetailQuery,
  useGetStockHistoryQuery,
  useGetStocksQuery,
} from '../../app/api.js';
import { SkeletonRows } from '../../components/FeedbackStates.jsx';
import { PriceBadge } from '../../components/PriceBadge.jsx';
import { PriceChange } from '../../components/PriceChange.jsx';
import { TerminalMarketWatch } from '../../components/TerminalMarketWatch.jsx';
import { TerminalOrderBook } from '../../components/TerminalOrderBook.jsx';
import { TradeTicket } from '../../components/TradeTicket.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Card, CardContent, CardHeader } from '../../components/ui/Card.jsx';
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

function TerminalDockOpenOrders({ openOrders, onCancelOrder, isCancelling }) {
  if (openOrders.length === 0) {
    return (
      <p className="p-6 text-center text-xs text-content-muted">
        No open limit orders awaiting execution.
      </p>
    );
  }
  return (
    <div className="divide-y divide-border-subtle text-xs">
      {openOrders.map((o) => (
        <div
          key={o._id}
          className="flex flex-wrap items-center justify-between gap-2 p-3.5 hover:bg-[var(--glass-bg-hover)] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Badge variant={o.side === 'BUY' ? 'gain' : 'loss'} size="xs">
              {o.side}
            </Badge>
            <span className="font-bold text-content-primary">{o.symbol}</span>
            <span className="text-content-secondary tabular-nums">{o.quantity} shares</span>
          </div>
          <div className="flex items-center gap-3 tabular-nums">
            <span className="text-content-secondary">
              @ {o.limitPrice ? formatMoneyDisplay(o.limitPrice, 2) : 'MKT'} ({o.timeInForce})
            </span>
            <button
              type="button"
              disabled={isCancelling}
              onClick={() => onCancelOrder(o._id)}
              className="royal-btn-danger-pill inline-flex items-center gap-1 border border-loss-border bg-loss-surface px-3 py-1 text-[11px] font-semibold text-loss-text disabled:opacity-50"
            >
              <XCircle className="h-3 w-3" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function TerminalDockPositions({ holdings, onSelectSymbol }) {
  if (holdings.length === 0) {
    return (
      <p className="p-6 text-center text-xs text-content-muted">
        No open stock positions. Portfolio is 100% cash.
      </p>
    );
  }
  return (
    <div className="divide-y divide-border-subtle text-xs">
      {holdings.map((h) => (
        <div
          key={h.symbol}
          className="flex flex-wrap items-center justify-between gap-2 p-3.5 hover:bg-[var(--glass-bg-hover)] transition-colors"
        >
          <button
            type="button"
            onClick={() => onSelectSymbol(h.symbol)}
            className="text-left group"
          >
            <span className="text-sm font-bold text-content-primary group-hover:text-brand">
              {h.symbol}
            </span>
            <span className="block text-[11px] text-content-muted tabular-nums">
              {Number(h.quantity).toLocaleString('en-US')} shares • Avg{' '}
              {formatMoneyDisplay(h.avgCost, 2)}
            </span>
          </button>
          <div className="text-right tabular-nums">
            <p className="font-bold text-content-primary">{formatMoneyDisplay(h.marketValue, 2)}</p>
            <PriceChange value={h.unrealizedPnl} percent={h.unrealizedPnlPct} size="xs" />
          </div>
        </div>
      ))}
    </div>
  );
}

function TerminalWorkspaceDock({
  symbol,
  orders,
  openOrders,
  holdings,
  onSelectSymbol,
  onCancelOrder,
  isCancelling,
}) {
  const [tab, setTab] = useState('open');
  const tabs = [
    { key: 'open', label: `Open Orders (${openOrders.length})`, icon: ClipboardList },
    { key: 'positions', label: `Positions (${holdings.length})`, icon: Briefcase },
    { key: 'symbol', label: `${symbol} Orders (${orders.length})`, icon: Activity },
  ];

  return (
    <Card>
      <CardHeader className="py-2.5 px-4 border-b border-border-subtle">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTab(t.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'royal-btn-primary bg-brand text-white shadow-sm'
                      : 'text-content-secondary hover:bg-[var(--glass-bg-hover)] hover:text-content-primary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          <Link to="/orders" className="text-[11px] font-semibold text-brand hover:underline">
            All orders
          </Link>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {tab === 'open' ? (
          <TerminalDockOpenOrders
            openOrders={openOrders}
            onCancelOrder={onCancelOrder}
            isCancelling={isCancelling}
          />
        ) : tab === 'positions' ? (
          <TerminalDockPositions holdings={holdings} onSelectSymbol={onSelectSymbol} />
        ) : orders.length === 0 ? (
          <p className="p-6 text-center text-xs text-content-muted">
            No recent orders recorded for {symbol}.
          </p>
        ) : (
          <div className="divide-y divide-border-subtle text-xs">
            {orders.map((o) => (
              <div
                key={o._id}
                className="flex items-center justify-between p-3.5 hover:bg-[var(--glass-bg-hover)] transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Badge variant={o.side === 'BUY' ? 'gain' : 'loss'} size="xs">
                    {o.side}
                  </Badge>
                  <span className="font-semibold text-content-primary tabular-nums">
                    {o.quantity} shares
                  </span>
                  <span className="text-[11px] text-content-muted">({o.type})</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="text-[11px] font-semibold text-content-secondary uppercase">
                    {o.status}
                  </span>
                  <span className="text-content-primary font-semibold">
                    {o.avgFillPrice ? `@ ${formatMoneyDisplay(o.avgFillPrice, 2)}` : 'Pending'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TerminalHeader({ selectedSymbol, catalog, marketStatus, onSelectSymbol }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-brand" aria-hidden="true" />
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-content-primary text-glow-violet">
            Trading <span className="text-royal-gradient">Terminal</span>
          </h1>
        </div>
        <p className="mt-0.5 text-xs text-content-muted">
          US equities workspace • {marketStatus.label}
        </p>
      </div>

      <div className="flex items-center gap-2.5">
        <label htmlFor="terminal-symbol" className="text-xs font-medium text-content-secondary">
          Symbol
        </label>
        <select
          id="terminal-symbol"
          value={selectedSymbol}
          onChange={(e) => onSelectSymbol(e.target.value)}
          className="rounded-control liquid-glass-subtle px-3 py-1.5 text-sm font-bold text-content-primary transition-colors focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none"
        >
          {catalog.length === 0 ? (
            <option value={selectedSymbol}>{selectedSymbol}</option>
          ) : (
            catalog.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol} — {s.name}
              </option>
            ))
          )}
        </select>
      </div>
    </div>
  );
}

function TerminalQuoteBar({ selectedSymbol, stockName, quote }) {
  return (
    <Card
      variant="hero"
      className="col-span-12 lg:col-span-7 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <span className="font-display text-2xl font-bold tracking-tight text-content-primary text-glow-violet">
            {selectedSymbol}
          </span>
          <span className="ml-2 text-xs text-content-muted font-medium">{stockName}</span>
        </div>

        <div className="flex items-center gap-3 tabular-nums border-l border-border-subtle pl-4">
          <span className="font-display text-2xl sm:text-3xl font-bold text-content-primary text-glow-violet">
            {formatMoneyDisplay(quote?.price, 2)}
          </span>
          <PriceChange value={quote?.change} percent={quote?.changePercent} size="md" />
        </div>
      </div>

      {quote ? (
        <PriceBadge source={quote.source} asOf={quote.asOf} isStale={quote.isStale} />
      ) : null}
    </Card>
  );
}

function extractArray(query, field) {
  const payload = query?.data?.data;
  return payload && Array.isArray(payload[field]) ? payload[field] : [];
}

function useTerminalData(selectedSymbol, range) {
  const stocksQ = useGetStocksQuery({ limit: 50 });
  const detailQ = useGetStockDetailQuery(selectedSymbol);
  const historyQ = useGetStockHistoryQuery({ symbol: selectedSymbol, range });
  const ordersQ = useGetOrdersQuery({ symbol: selectedSymbol, limit: 8 });
  const openOrdersQ = useGetOrdersQuery({ status: 'OPEN', limit: 20 });
  const holdingsQ = useGetPortfolioHoldingsQuery();
  const marketStatusQ = useGetMarketStatusQuery();

  return {
    catalog: extractArray(stocksQ, 'stocks'),
    stock: detailQ.data?.data?.stock ?? null,
    candles: extractArray(historyQ, 'candles'),
    orders: extractArray(ordersQ, 'orders'),
    openOrders: extractArray(openOrdersQ, 'orders'),
    holdings: extractArray(holdingsQ, 'holdings'),
    marketStatus: extractMarketStatus(marketStatusQ.data),
    isHistoryLoading: historyQ.isLoading,
  };
}

export default function TerminalPage() {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedSymbol, setSelectedSymbol] = useState(
    (searchParams.get('symbol') || 'AAPL').toUpperCase(),
  );
  const [range, setRange] = useState('1M');
  const [presetLimitPrice, setPresetLimitPrice] = useState('');
  const initialSide = searchParams.get('side')?.toUpperCase() === 'SELL' ? 'SELL' : 'BUY';
  const liveQuote = useSelector(selectLiveQuote(selectedSymbol));

  const [cancelOrder, { isLoading: isCancelling }] = useCancelOrderMutation();
  const { catalog, stock, candles, orders, openOrders, holdings, marketStatus, isHistoryLoading } =
    useTerminalData(selectedSymbol, range);

  useStockSubscription(selectedSymbol);

  const quote = liveQuote || stock?.quote;
  const isTradable = stock?.isTradable !== false;

  function handleSymbolChange(sym) {
    const upper = sym.toUpperCase();
    setSelectedSymbol(upper);
    setPresetLimitPrice('');
    setSearchParams({ symbol: upper });
  }

  async function handleCancelOrder(orderId) {
    try {
      await cancelOrder(orderId).unwrap();
      dispatch(addToast({ type: 'info', title: 'Order cancelled', message: 'Order released.' }));
    } catch (err) {
      dispatch(
        addToast({
          type: 'error',
          title: 'Cancel failed',
          message: extractErrorMessage(err, 'Could not cancel order.'),
        }),
      );
    }
  }

  return (
    <div className="bento-grid items-start animate-page-enter">
      <div className="col-span-12 lg:col-span-5">
        <Card className="p-4 sm:p-5">
          <TerminalHeader
            selectedSymbol={selectedSymbol}
            catalog={catalog}
            marketStatus={marketStatus}
            onSelectSymbol={handleSymbolChange}
          />
        </Card>
      </div>

      <TerminalQuoteBar
        selectedSymbol={selectedSymbol}
        stockName={stock?.name || ''}
        quote={quote}
      />

      <div className="col-span-12 xl:col-span-3">
        <TerminalMarketWatch
          catalog={catalog}
          selectedSymbol={selectedSymbol}
          onSelectSymbol={handleSymbolChange}
        />
      </div>

      <div className="col-span-12 lg:col-span-7 xl:col-span-6 space-y-5">
        <Suspense fallback={<SkeletonRows rows={5} label="Loading chart" />}>
          <CandlestickChart
            symbol={selectedSymbol}
            candles={candles}
            range={range}
            onRangeChange={setRange}
            isLoading={isHistoryLoading}
            source={quote?.source || 'SIMULATED'}
            asOf={quote?.asOf}
          />
        </Suspense>

        <TerminalWorkspaceDock
          symbol={selectedSymbol}
          orders={orders}
          openOrders={openOrders}
          holdings={holdings}
          onSelectSymbol={handleSymbolChange}
          onCancelOrder={handleCancelOrder}
          isCancelling={isCancelling}
        />
      </div>

      <div className="col-span-12 lg:col-span-5 xl:col-span-3 space-y-5 xl:sticky xl:top-20">
        <TradeTicket
          symbol={selectedSymbol}
          quote={quote}
          initialSide={initialSide}
          presetLimitPrice={presetLimitPrice}
          isMarketOpen={marketStatus.isOpen}
          simulationMode={marketStatus.canTradeAfterHours}
          isTradable={isTradable}
        />
        <TerminalOrderBook
          symbol={selectedSymbol}
          price={quote?.price}
          onSelectPrice={(p) => setPresetLimitPrice(p)}
        />
      </div>
    </div>
  );
}

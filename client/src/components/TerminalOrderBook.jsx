import { useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { useGetTradesQuery } from '../app/api.js';
import { formatMoneyDisplay, formatTimestamp } from '../lib/formatters.js';
import { Badge } from './ui/Badge.jsx';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card.jsx';

function buildSimulatedDepth(price) {
  const base = Number(price || 0);
  if (!Number.isFinite(base) || base <= 0) return { bids: [], asks: [], maxQty: 1 };

  const tick = Math.max(0.01, Number((base * 0.0004).toFixed(2)));
  const seed = Math.round(base * 100);
  const bids = [];
  const asks = [];

  for (let i = 1; i <= 5; i += 1) {
    const bidQty = ((seed * (i + 3)) % 240) + 45;
    const askQty = ((seed * (i + 7)) % 240) + 45;
    bids.push({
      price: (base - tick * i).toFixed(2),
      qty: bidQty,
      orders: ((seed + i) % 9) + 1,
    });
    asks.push({
      price: (base + tick * i).toFixed(2),
      qty: askQty,
      orders: ((seed + i * 2) % 9) + 1,
    });
  }

  const maxQty = Math.max(...bids.map((b) => b.qty), ...asks.map((a) => a.qty), 1);
  return { bids, asks, maxQty };
}

function DepthSideList({ rows, maxQty, side, onSelectPrice }) {
  const isBid = side === 'BID';
  return (
    <div className="space-y-1">
      <div className="flex justify-between px-1 text-[10px] font-semibold uppercase text-content-muted">
        <span>{isBid ? 'Bid' : 'Ask'}</span>
        <span>Qty</span>
      </div>
      {rows.map((r) => {
        const pct = Math.round((r.qty / maxQty) * 100);
        return (
          <button
            key={`${side}-${r.price}`}
            type="button"
            onClick={() => onSelectPrice?.(r.price)}
            title={`Use $${r.price} as Limit Price`}
            className="relative w-full overflow-hidden rounded-lg px-2 py-1 text-[11px] tabular-nums flex items-center justify-between hover:ring-1 hover:ring-brand-border transition-all"
          >
            <span
              className={`absolute inset-y-0 right-0 ${isBid ? 'bg-gain-surface' : 'bg-loss-surface'}`}
              style={{ width: `${pct}%` }}
              aria-hidden="true"
            />
            <span
              className={`relative z-10 font-semibold ${isBid ? 'text-gain-text' : 'text-loss-text'}`}
            >
              ${r.price}
            </span>
            <span className="relative z-10 text-content-secondary">{r.qty}</span>
          </button>
        );
      })}
    </div>
  );
}

export function TerminalOrderBook({ symbol, price, onSelectPrice }) {
  const [tab, setTab] = useState('depth');
  const tradesQ = useGetTradesQuery({ symbol, limit: 8 });
  const trades = tradesQ.data?.data?.trades || [];
  const depth = useMemo(() => buildSimulatedDepth(price), [price]);

  return (
    <Card>
      <CardHeader className="py-3 px-4 border-b border-border-subtle">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            <CardTitle
              as="h2"
              className="font-display text-xs font-semibold uppercase tracking-wider text-content-primary"
            >
              Order Book
            </CardTitle>
          </div>
          <Badge variant="purple" size="xs">
            SIMULATED DEPTH
          </Badge>
        </div>

        <div
          role="group"
          aria-label="Order book and trades toggle"
          className="mt-2.5 grid grid-cols-2 gap-1 rounded-full liquid-glass-subtle p-1"
        >
          <button
            type="button"
            aria-pressed={tab === 'depth'}
            onClick={() => setTab('depth')}
            className={`rounded-full py-1 text-[11px] font-semibold transition-all ${
              tab === 'depth'
                ? 'royal-btn-primary bg-brand text-white shadow-sm'
                : 'text-content-secondary hover:text-content-primary'
            }`}
          >
            Market Depth
          </button>
          <button
            type="button"
            aria-pressed={tab === 'trades'}
            onClick={() => setTab('trades')}
            className={`rounded-full py-1 text-[11px] font-semibold transition-all ${
              tab === 'trades'
                ? 'royal-btn-primary bg-brand text-white shadow-sm'
                : 'text-content-secondary hover:text-content-primary'
            }`}
          >
            Recent Trades
          </button>
        </div>
      </CardHeader>

      <CardContent className="p-3.5">
        {tab === 'depth' ? (
          depth.bids.length === 0 ? (
            <p className="py-4 text-center text-xs text-content-muted">Waiting for quote feed...</p>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <DepthSideList
                  rows={depth.bids}
                  maxQty={depth.maxQty}
                  side="BID"
                  onSelectPrice={onSelectPrice}
                />
                <DepthSideList
                  rows={depth.asks}
                  maxQty={depth.maxQty}
                  side="ASK"
                  onSelectPrice={onSelectPrice}
                />
              </div>
              <p className="text-[10px] text-center text-content-muted">
                Click any price row to pre-fill limit price
              </p>
            </div>
          )
        ) : trades.length === 0 ? (
          <p className="py-4 text-center text-xs text-content-muted">
            No completed trades for {symbol} yet.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle text-[11px]">
            {trades.map((tr) => (
              <li key={tr._id} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-2">
                  <Badge variant={tr.side === 'BUY' ? 'gain' : 'loss'} size="xs">
                    {tr.side}
                  </Badge>
                  <span className="font-semibold text-content-primary tabular-nums">
                    {tr.quantity}
                  </span>
                </div>
                <div className="text-right tabular-nums">
                  <span className="font-semibold text-content-primary">
                    {formatMoneyDisplay(tr.price, 2)}
                  </span>
                  <span className="block text-[10px] text-content-muted">
                    {formatTimestamp(tr.executedAt)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

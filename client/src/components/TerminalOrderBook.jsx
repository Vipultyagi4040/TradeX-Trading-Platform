import { useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { useGetTradesQuery } from '../app/api.js';
import { formatMoneyDisplay, formatTimestamp } from '../lib/formatters.js';
import { GlassPanel, StatusBadge } from './ui/index.js';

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
            className="relative w-full overflow-hidden rounded-lg px-2 py-1 text-[11px] tabular-nums flex items-center justify-between hover:ring-1 hover:ring-[var(--gd-rim)] transition-all"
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
    <GlassPanel className="!p-0 overflow-hidden">
      <div className="py-3 px-4 border-b border-border-subtle">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-[var(--gd-teal)]" aria-hidden="true" />
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-content-primary">
              Order Book
            </h2>
          </div>
          <StatusBadge tone="ink" showDot={false}>
            SIMULATED DEPTH
          </StatusBadge>
        </div>

        <div
          role="group"
          aria-label="Order book and trades toggle"
          className="gd-period mt-2.5 grid grid-cols-2 w-full"
        >
          <button
            type="button"
            aria-pressed={tab === 'depth'}
            onClick={() => setTab('depth')}
            className="!min-w-0 !min-h-[30px]"
          >
            Market Depth
          </button>
          <button
            type="button"
            aria-pressed={tab === 'trades'}
            onClick={() => setTab('trades')}
            className="!min-w-0 !min-h-[30px]"
          >
            Recent Trades
          </button>
        </div>
      </div>

      <div className="p-3.5">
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
                  <StatusBadge tone={tr.side === 'BUY' ? 'teal' : 'coral'} showDot={false}>
                    {tr.side}
                  </StatusBadge>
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
      </div>
    </GlassPanel>
  );
}

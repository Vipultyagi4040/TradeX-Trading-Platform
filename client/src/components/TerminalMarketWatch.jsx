import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Search } from 'lucide-react';
import { selectLiveQuotesMap } from '../features/realtime/realtimeSlice.js';
import { formatMoneyDisplay } from '../lib/formatters.js';
import { GlassInput, GlassPanel, StatusBadge } from './ui/index.js';

function formatWatchPct(pct) {
  if (pct > 0) return { cls: 'text-gain-text', text: `▲ +${pct.toFixed(2)}%` };
  if (pct < 0) return { cls: 'text-loss-text', text: `▼ ${pct.toFixed(2)}%` };
  return { cls: 'text-content-muted', text: `${pct.toFixed(2)}%` };
}

function MarketWatchRow({ stock, live, isSelected, onSelectSymbol }) {
  const price = live?.price ?? stock.quote?.price;
  const pct = Number(live?.changePercent ?? stock.quote?.changePercent ?? 0);
  const delta = formatWatchPct(pct);

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelectSymbol(stock.symbol)}
        aria-current={isSelected ? 'true' : undefined}
        className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
          isSelected
            ? 'border border-[var(--gd-rim)] bg-[var(--gd-raised)]'
            : 'border border-transparent hover:bg-[var(--gd-inner)]'
        }`}
      >
        <div className="min-w-0">
          <p
            className={`font-display text-xs font-bold tracking-tight ${
              isSelected ? 'text-[var(--gd-teal)]' : 'text-content-primary'
            }`}
          >
            {stock.symbol}
          </p>
          <p className="truncate text-[10px] text-content-muted max-w-[120px]">{stock.name}</p>
        </div>
        <div className="text-right tabular-nums shrink-0">
          <p className="font-display text-xs font-bold text-content-primary">
            {price ? formatMoneyDisplay(price, 2) : 'No quote'}
          </p>
          <p className={`text-[10px] font-semibold ${delta.cls}`}>{delta.text}</p>
        </div>
      </button>
    </li>
  );
}

export function TerminalMarketWatch({ catalog = [], selectedSymbol, onSelectSymbol }) {
  const [query, setQuery] = useState('');
  const liveQuotes = useSelector(selectLiveQuotesMap);

  const term = query.trim().toLowerCase();
  const filtered = term
    ? catalog.filter(
        (s) => s.symbol.toLowerCase().includes(term) || s.name?.toLowerCase().includes(term),
      )
    : catalog;

  return (
    <GlassPanel className="flex flex-col !p-0 overflow-hidden">
      <div className="py-3 px-4 border-b border-border-subtle space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-content-primary">
            Market Watch
          </h2>
          <StatusBadge tone="ink" showDot={false}>
            {filtered.length} US Stocks
          </StatusBadge>
        </div>

        <GlassInput
          icon={Search}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter symbols..."
          aria-label="Filter market watch symbols"
          inputClassName="text-xs"
        />
      </div>

      <div className="p-2 max-h-[300px] xl:max-h-[620px] overflow-y-auto">
        {filtered.length === 0 ? (
          <p className="p-4 text-center text-xs text-content-muted">No matching symbols.</p>
        ) : (
          <ul className="space-y-1">
            {filtered.map((s) => (
              <MarketWatchRow
                key={s.symbol}
                stock={s}
                live={liveQuotes[s.symbol]}
                isSelected={s.symbol === selectedSymbol}
                onSelectSymbol={onSelectSymbol}
              />
            ))}
          </ul>
        )}
      </div>
    </GlassPanel>
  );
}

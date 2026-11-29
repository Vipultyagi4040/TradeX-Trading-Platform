import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Search } from 'lucide-react';
import { selectLiveQuotesMap } from '../features/realtime/realtimeSlice.js';
import { formatMoneyDisplay } from '../lib/formatters.js';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card.jsx';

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
            ? 'border border-brand-border bg-brand-surface'
            : 'border border-transparent hover:bg-[var(--glass-bg-hover)]'
        }`}
      >
        <div className="min-w-0">
          <p
            className={`font-display text-xs font-bold tracking-tight ${
              isSelected ? 'text-brand' : 'text-content-primary'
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
    <Card className="flex flex-col">
      <CardHeader className="py-3 px-4 border-b border-border-subtle space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <CardTitle
            as="h2"
            className="text-xs font-semibold uppercase tracking-wider text-content-primary"
          >
            Market Watch
          </CardTitle>
          <span className="rounded-md liquid-glass-subtle px-1.5 py-0.5 text-[10px] font-medium text-content-muted tabular-nums">
            {filtered.length} US Stocks
          </span>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-content-muted"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter symbols..."
            aria-label="Filter market watch symbols"
            className="w-full rounded-xl liquid-glass-subtle pl-8 pr-3 py-1.5 text-xs text-content-primary placeholder:text-content-muted focus:border-brand focus:outline-none"
          />
        </div>
      </CardHeader>

      <CardContent className="p-2 max-h-[300px] xl:max-h-[620px] overflow-y-auto">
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
      </CardContent>
    </Card>
  );
}

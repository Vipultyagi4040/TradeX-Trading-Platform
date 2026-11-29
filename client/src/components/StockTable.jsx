import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown, Star } from 'lucide-react';
import { formatMoneyDisplay } from '../lib/formatters.js';
import { PriceBadge } from './PriceBadge.jsx';
import { PriceChange } from './PriceChange.jsx';
import { Sparkline } from './ui/Sparkline.jsx';

function formatCompactCap(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 'N/A';
  if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
  if (num >= 1e9) return `$${(num / 1e9).toFixed(1)}B`;
  if (num >= 1e6) return `$${(num / 1e6).toFixed(1)}M`;
  return `$${num.toLocaleString('en-US')}`;
}

function formatCompactVol(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 'N/A';
  if (num >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (num >= 1e3) return `${(num / 1e3).toFixed(0)}K`;
  return num.toLocaleString('en-US');
}

function compareStockRows(a, b, sortField, sortDir) {
  const numericExtractors = {
    price: (row) => Number(row.quote?.price ?? 0),
    changePercent: (row) => Number(row.quote?.changePercent ?? 0),
    volume: (row) => Number(row.quote?.volume ?? 0),
    marketCap: (row) => Number(row.quote?.marketCap ?? 0),
  };

  if (numericExtractors[sortField]) {
    const diff = numericExtractors[sortField](a) - numericExtractors[sortField](b);
    return sortDir === 'asc' ? diff : -diff;
  }

  const cmp = String(a[sortField] ?? '').localeCompare(String(b[sortField] ?? ''));
  return sortDir === 'asc' ? cmp : -cmp;
}

function SortIcon({ active, dir }) {
  if (!active) {
    return <ArrowUpDown className="h-3 w-3 text-content-muted opacity-60" aria-hidden="true" />;
  }
  return dir === 'asc' ? (
    <ArrowUp className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
  ) : (
    <ArrowDown className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
  );
}

function WatchlistStarCell({ symbol, isWatched, onToggleWatchlist }) {
  if (!onToggleWatchlist) return null;
  const label = isWatched ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`;
  return (
    <button
      type="button"
      onClick={() => onToggleWatchlist(symbol, isWatched)}
      aria-label={label}
      aria-pressed={isWatched}
      className="rounded-lg p-1 text-content-muted hover:text-warn transition-colors"
    >
      <Star
        className={`h-3.5 w-3.5 ${isWatched ? 'fill-warn text-warn' : ''}`}
        aria-hidden="true"
      />
    </button>
  );
}

function StockQuoteSourceCell({ quote }) {
  if (!quote) {
    return <span className="text-xs text-content-muted">Unavailable</span>;
  }
  return <PriceBadge source={quote.source} asOf={quote.asOf} isStale={quote.isStale} compact />;
}

function resolveStockSparkline(quote) {
  if (!quote?.price) return [];
  const price = Number(quote.price ?? 0);
  const change = Number(quote.change ?? 0);
  return [price - change, price - change * 0.4, price + change * 0.15, price];
}

function StockTableRow({ stock, isWatched, onToggleWatchlist, showQuickTrade }) {
  const quote = stock.quote;
  const sparklineData = resolveStockSparkline(quote);

  return (
    <tr className="hover:bg-[var(--glass-bg-hover)] transition-colors">
      <td className="px-4 py-3.5 font-bold text-content-primary">
        <div className="flex items-center gap-2">
          <WatchlistStarCell
            symbol={stock.symbol}
            isWatched={isWatched}
            onToggleWatchlist={onToggleWatchlist}
          />
          <div>
            <Link
              to={`/stocks/${stock.symbol}`}
              className="hover:text-brand transition-colors font-display text-sm font-bold tracking-tight"
            >
              {stock.symbol}
            </Link>
            {stock.exchange ? (
              <span className="block text-[10px] font-medium text-content-muted">
                {stock.exchange}
              </span>
            ) : null}
          </div>
        </div>
      </td>
      <td className="px-4 py-3.5 text-content-secondary font-medium max-w-[190px] truncate">
        {stock.name}
      </td>
      <td className="hidden md:table-cell px-4 py-3.5 text-xs text-content-muted">
        {stock.sector || 'US Equities'}
      </td>
      <td className="px-4 py-3.5 text-right font-display font-bold text-content-primary tabular-nums text-sm">
        {quote?.price ? formatMoneyDisplay(quote.price, 2) : 'No quote'}
      </td>
      <td className="px-4 py-3.5 text-right">
        <PriceChange value={quote?.change} percent={quote?.changePercent} size="xs" />
      </td>
      <td className="hidden lg:table-cell px-4 py-3.5 text-right text-xs text-content-secondary tabular-nums">
        {formatCompactVol(quote?.volume)}
      </td>
      <td className="hidden lg:table-cell px-4 py-3.5 text-right text-xs text-content-secondary tabular-nums">
        {formatCompactCap(quote?.marketCap)}
      </td>
      <td className="hidden sm:table-cell px-4 py-3.5 text-center">
        <div className="flex justify-center">
          <Sparkline data={sparklineData} width={65} height={18} />
        </div>
      </td>
      <td className="hidden xl:table-cell px-4 py-3.5">
        <StockQuoteSourceCell quote={quote} />
      </td>
      {showQuickTrade ? (
        <td className="px-4 py-3.5 text-right">
          <Link
            to={`/stocks/${stock.symbol}`}
            className="royal-btn-secondary inline-flex items-center px-3 py-1 text-xs font-semibold text-content-primary hover:text-brand"
          >
            Trade
          </Link>
        </td>
      ) : null}
    </tr>
  );
}

export function StockTable({
  stocks = [],
  showQuickTrade = true,
  watchedSymbols,
  onToggleWatchlist,
}) {
  const [sortField, setSortField] = useState('symbol');
  const [sortDir, setSortDir] = useState('asc');

  function toggleSort(field) {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'symbol' || field === 'name' ? 'asc' : 'desc');
    }
  }

  const sortedStocks = useMemo(() => {
    const copy = [...stocks];
    copy.sort((a, b) => compareStockRows(a, b, sortField, sortDir));
    return copy;
  }, [stocks, sortField, sortDir]);

  const visibleRows = sortedStocks.slice(0, 200);

  return (
    <div className="liquid-glass w-full overflow-x-auto rounded-card">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] uppercase tracking-wider text-content-muted">
          <tr>
            <th className="px-4 py-3">
              <button
                type="button"
                onClick={() => toggleSort('symbol')}
                className="inline-flex items-center gap-1.5 font-semibold text-content-secondary hover:text-content-primary transition-colors"
              >
                <span>Symbol</span> <SortIcon active={sortField === 'symbol'} dir={sortDir} />
              </button>
            </th>
            <th className="px-4 py-3">
              <button
                type="button"
                onClick={() => toggleSort('name')}
                className="inline-flex items-center gap-1.5 font-semibold text-content-secondary hover:text-content-primary transition-colors"
              >
                <span>Company</span> <SortIcon active={sortField === 'name'} dir={sortDir} />
              </button>
            </th>
            <th className="hidden md:table-cell px-4 py-3 font-semibold">Sector</th>
            <th className="px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => toggleSort('price')}
                className="inline-flex items-center gap-1.5 font-semibold text-content-secondary hover:text-content-primary transition-colors ml-auto"
              >
                <span>Last Price</span> <SortIcon active={sortField === 'price'} dir={sortDir} />
              </button>
            </th>
            <th className="px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => toggleSort('changePercent')}
                className="inline-flex items-center gap-1.5 font-semibold text-content-secondary hover:text-content-primary transition-colors ml-auto"
              >
                <span>Change</span>{' '}
                <SortIcon active={sortField === 'changePercent'} dir={sortDir} />
              </button>
            </th>
            <th className="hidden lg:table-cell px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => toggleSort('volume')}
                className="inline-flex items-center gap-1.5 font-semibold text-content-secondary hover:text-content-primary transition-colors ml-auto"
              >
                <span>Volume</span> <SortIcon active={sortField === 'volume'} dir={sortDir} />
              </button>
            </th>
            <th className="hidden lg:table-cell px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => toggleSort('marketCap')}
                className="inline-flex items-center gap-1.5 font-semibold text-content-secondary hover:text-content-primary transition-colors ml-auto"
              >
                <span>Mkt Cap</span> <SortIcon active={sortField === 'marketCap'} dir={sortDir} />
              </button>
            </th>
            <th className="hidden sm:table-cell px-4 py-3 text-center font-semibold">Trend</th>
            <th className="hidden xl:table-cell px-4 py-3 font-semibold">Source</th>
            {showQuickTrade ? <th className="px-4 py-3 text-right font-semibold">Action</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle text-content-primary">
          {visibleRows.map((stock) => (
            <StockTableRow
              key={stock.symbol}
              stock={stock}
              isWatched={Boolean(watchedSymbols?.has(stock.symbol))}
              onToggleWatchlist={onToggleWatchlist}
              showQuickTrade={showQuickTrade}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

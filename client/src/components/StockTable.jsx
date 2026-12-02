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
      className="rounded-lg p-1 text-content-muted transition-colors hover:text-warn"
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
    <tr className="transition-colors hover:bg-[var(--gd-inner)]">
      <td className="font-bold text-content-primary">
        <div className="flex items-center gap-2">
          <WatchlistStarCell
            symbol={stock.symbol}
            isWatched={isWatched}
            onToggleWatchlist={onToggleWatchlist}
          />
          <div>
            <Link
              to={`/stocks/${stock.symbol}`}
              className="text-sm font-bold tracking-tight transition-colors hover:text-brand"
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
      <td className="max-w-[190px] truncate font-medium text-content-secondary">{stock.name}</td>
      <td className="hidden md:table-cell text-xs text-content-muted">
        {stock.sector || 'US Equities'}
      </td>
      <td className="!text-right text-sm font-bold tabular-nums text-content-primary">
        {quote?.price ? formatMoneyDisplay(quote.price, 2) : 'No quote'}
      </td>
      <td className="!text-right">
        <PriceChange value={quote?.change} percent={quote?.changePercent} size="xs" />
      </td>
      <td className="hidden lg:table-cell !text-right text-xs tabular-nums text-content-secondary">
        {formatCompactVol(quote?.volume)}
      </td>
      <td className="hidden lg:table-cell !text-right text-xs tabular-nums text-content-secondary">
        {formatCompactCap(quote?.marketCap)}
      </td>
      <td className="hidden sm:table-cell !text-center">
        <div className="flex justify-center">
          <Sparkline data={sparklineData} width={65} height={18} />
        </div>
      </td>
      <td className="hidden xl:table-cell">
        <StockQuoteSourceCell quote={quote} />
      </td>
      {showQuickTrade ? (
        <td className="!text-right">
          <Link
            to={`/stocks/${stock.symbol}`}
            className="gd-secondary !min-h-[30px] !px-3 !py-1 !text-[11px]"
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
    <div className="gd-panel !p-3 sm:!p-4">
      <div className="gd-table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <button
                  type="button"
                  onClick={() => toggleSort('symbol')}
                  className="inline-flex items-center gap-1.5 font-bold hover:text-content-primary"
                >
                  <span>Symbol</span> <SortIcon active={sortField === 'symbol'} dir={sortDir} />
                </button>
              </th>
              <th scope="col">
                <button
                  type="button"
                  onClick={() => toggleSort('name')}
                  className="inline-flex items-center gap-1.5 font-bold hover:text-content-primary"
                >
                  <span>Company</span> <SortIcon active={sortField === 'name'} dir={sortDir} />
                </button>
              </th>
              <th scope="col" className="hidden md:table-cell">
                Sector
              </th>
              <th scope="col" className="!text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('price')}
                  className="ml-auto inline-flex items-center gap-1.5 font-bold hover:text-content-primary"
                >
                  <span>Last Price</span> <SortIcon active={sortField === 'price'} dir={sortDir} />
                </button>
              </th>
              <th scope="col" className="!text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('changePercent')}
                  className="ml-auto inline-flex items-center gap-1.5 font-bold hover:text-content-primary"
                >
                  <span>Change</span>{' '}
                  <SortIcon active={sortField === 'changePercent'} dir={sortDir} />
                </button>
              </th>
              <th scope="col" className="hidden lg:table-cell !text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('volume')}
                  className="ml-auto inline-flex items-center gap-1.5 font-bold hover:text-content-primary"
                >
                  <span>Volume</span> <SortIcon active={sortField === 'volume'} dir={sortDir} />
                </button>
              </th>
              <th scope="col" className="hidden lg:table-cell !text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('marketCap')}
                  className="ml-auto inline-flex items-center gap-1.5 font-bold hover:text-content-primary"
                >
                  <span>Mkt Cap</span> <SortIcon active={sortField === 'marketCap'} dir={sortDir} />
                </button>
              </th>
              <th scope="col" className="hidden sm:table-cell !text-center">
                Trend
              </th>
              <th scope="col" className="hidden xl:table-cell">
                Source
              </th>
              {showQuickTrade ? (
                <th scope="col" className="!text-right">
                  Action
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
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
    </div>
  );
}

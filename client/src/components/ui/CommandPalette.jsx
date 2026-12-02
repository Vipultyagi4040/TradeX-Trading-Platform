import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Briefcase,
  ClipboardList,
  Command,
  Gift,
  History,
  LayoutDashboard,
  Loader2,
  Search,
  ShieldAlert,
  Sliders,
  Star,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useGetStocksQuery } from '../../app/api.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { formatMoneyDisplay } from '../../lib/formatters.js';
import { DataSourceBadge } from './DataSourceBadge.jsx';
import { PriceChange } from './PriceChange.jsx';

const USER_SHORTCUTS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Markets', to: '/market', icon: TrendingUp },
  { label: 'Trade Terminal', to: '/terminal', icon: Activity },
  { label: 'Portfolio & Holdings', to: '/portfolio', icon: Briefcase },
  { label: 'Watchlist', to: '/watchlist', icon: Star },
  { label: 'Orders', to: '/orders', icon: ClipboardList },
  { label: 'Transaction History', to: '/history', icon: History },
  { label: 'Deposit & Funds', to: '/funds', icon: Wallet },
  { label: 'Referrals', to: '/referral', icon: Gift },
  { label: 'Account Settings', to: '/profile', icon: Sliders },
];

const ADMIN_SHORTCUTS = [
  { label: 'Admin Overview', to: '/admin', icon: ShieldAlert },
  { label: 'Manage Users', to: '/admin/users', icon: Users },
  { label: 'Manage Stocks', to: '/admin/stocks', icon: TrendingUp },
  { label: 'Order Monitor', to: '/admin/orders', icon: ClipboardList },
  { label: 'Audit Logs', to: '/admin/audit', icon: History },
];

function resolveCommandPaletteLists(stocksData, trimmedQuery, isAdmin) {
  const rawStocks =
    stocksData?.data?.stocks || (Array.isArray(stocksData?.data) ? stocksData.data : []);
  const qLower = trimmedQuery.toLowerCase();

  const filteredStocks = trimmedQuery
    ? rawStocks
        .filter((s) => {
          const sym = (s.symbol || '').toLowerCase();
          const co = (s.name || s.companyName || '').toLowerCase();
          return sym.includes(qLower) || co.includes(qLower);
        })
        .slice(0, 6)
    : rawStocks.slice(0, 5);

  const allNav = isAdmin ? [...USER_SHORTCUTS, ...ADMIN_SHORTCUTS] : USER_SHORTCUTS;
  const filteredNav = trimmedQuery
    ? allNav.filter((n) => n.label.toLowerCase().includes(qLower))
    : USER_SHORTCUTS.slice(0, 6);

  return { filteredStocks, filteredNav };
}

function extractStockRowMeta(stock) {
  const quote = stock.quote || stock;
  const price = quote.price ?? stock.currentPrice ?? stock.price;
  return {
    companyName: stock.name || stock.companyName || '',
    hasPrice: price !== undefined && price !== null,
    price,
    change: quote.change ?? stock.change,
    changePercent: quote.changePercent ?? stock.changePercent,
    source: quote.source ?? stock.source ?? 'SIMULATED',
    isStale: quote.isStale ?? stock.isStale ?? false,
  };
}

function CommandPaletteStockRow({ stock, isSelected, onSelect }) {
  const meta = extractStockRowMeta(stock);

  return (
    <button
      type="button"
      onClick={() => onSelect(stock.symbol)}
      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
        isSelected
          ? 'border border-brand-border bg-brand-surface text-content-primary'
          : 'border border-transparent text-content-secondary hover:bg-[var(--glass-bg-hover)] hover:text-content-primary'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="font-bold text-content-primary tracking-tight shrink-0">
          {stock.symbol}
        </span>
        {meta.companyName ? (
          <span className="truncate text-content-secondary">{meta.companyName}</span>
        ) : null}
        <DataSourceBadge source={meta.source} isStale={meta.isStale} compact />
      </div>
      <div className="flex items-center gap-3 tabular-nums shrink-0">
        <span className="font-semibold text-content-primary">
          {meta.hasPrice ? formatMoneyDisplay(meta.price, 2) : 'Unavailable'}
        </span>
        <PriceChange value={meta.change} percent={meta.changePercent} showValue={false} size="xs" />
      </div>
    </button>
  );
}

export function CommandPalette({ isOpen, onClose, isAdmin = false }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const previousFocusRef = useRef(null);
  const titleId = useId();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebouncedValue(trimmedQuery, 200);

  const { data: stocksData, isFetching } = useGetStocksQuery(
    { ...(debouncedQuery ? { q: debouncedQuery } : {}), limit: 12 },
    { skip: !isOpen },
  );

  const { filteredStocks, filteredNav } = resolveCommandPaletteLists(
    stocksData,
    trimmedQuery,
    isAdmin,
  );
  const totalItems = filteredStocks.length + filteredNav.length;
  const safeIndex = totalItems > 0 ? Math.min(selectedIndex, totalItems - 1) : 0;

  useEffect(() => {
    if (!isOpen) return undefined;
    previousFocusRef.current = document.activeElement;
    setQuery('');
    setSelectedIndex(0);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      clearTimeout(focusTimer);
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen]);

  const handleSelectStock = useCallback(
    (symbol) => {
      onClose();
      navigate(`/stocks/${symbol}`);
    },
    [navigate, onClose],
  );

  const handleSelectNav = useCallback(
    (to) => {
      onClose();
      navigate(to);
    },
    [navigate, onClose],
  );

  const handleSelectCurrent = useCallback(() => {
    if (totalItems === 0) return;
    if (safeIndex < filteredStocks.length) {
      const stock = filteredStocks[safeIndex];
      if (stock) handleSelectStock(stock.symbol);
    } else {
      const navItem = filteredNav[safeIndex - filteredStocks.length];
      if (navItem) handleSelectNav(navItem.to);
    }
  }, [filteredNav, filteredStocks, handleSelectNav, handleSelectStock, safeIndex, totalItems]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % (totalItems || 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + (totalItems || 1)) % (totalItems || 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSelectCurrent();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, totalItems, handleSelectCurrent, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4"
    >
      <div
        className="fixed inset-0 bg-overlay backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="liquid-glass-hero relative w-full max-w-xl overflow-hidden rounded-card text-content-primary shadow-2xl">
        <h2 id={titleId} className="sr-only">
          Search stocks or navigate pages
        </h2>

        <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-3.5">
          {isFetching ? (
            <Loader2 className="h-4 w-4 animate-spin text-brand shrink-0" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4 text-content-muted shrink-0" aria-hidden="true" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search symbol, company name, or page..."
            aria-label="Search symbol, company name, or page"
            className="flex-1 bg-transparent text-sm text-content-primary placeholder:text-content-muted focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center gap-1 rounded liquid-glass-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-content-muted">
            <Command className="h-3 w-3" aria-hidden="true" /> K
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {filteredStocks.length > 0 ? (
            <div className="mb-2">
              <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                Stocks
              </p>
              {filteredStocks.map((stock, idx) => (
                <CommandPaletteStockRow
                  key={stock.symbol}
                  stock={stock}
                  isSelected={safeIndex === idx}
                  onSelect={handleSelectStock}
                />
              ))}
            </div>
          ) : null}

          {filteredNav.length > 0 ? (
            <div>
              <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                Pages
              </p>
              {filteredNav.map((nav, idx) => {
                const itemIndex = filteredStocks.length + idx;
                const isSelected = safeIndex === itemIndex;
                const Icon = nav.icon;
                return (
                  <button
                    key={nav.to}
                    type="button"
                    onClick={() => handleSelectNav(nav.to)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border border-brand-border bg-brand-surface text-content-primary'
                        : 'border border-transparent text-content-secondary hover:bg-[var(--glass-bg-hover)] hover:text-content-primary'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-content-muted" aria-hidden="true" />
                    <span className="font-medium">{nav.label}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {totalItems === 0 ? (
            <div className="py-8 text-center text-xs text-content-muted">
              {isFetching ? 'Searching stocks...' : 'No matching stocks or pages found.'}
            </div>
          ) : null}
        </div>

        <div className="liquid-glass-subtle flex items-center justify-between border-t border-x-0 border-b-0 border-border-subtle px-4 py-2 text-[11px] text-content-muted">
          <span>
            Navigate <kbd className="font-mono text-content-primary">↑</kbd>{' '}
            <kbd className="font-mono text-content-primary">↓</kbd>
          </span>
          <span>
            Open <kbd className="font-mono text-content-primary">Enter</kbd>
          </span>
          <span>
            Close <kbd className="font-mono text-content-primary">Esc</kbd>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

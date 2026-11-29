import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { AlertOctagon, CheckCircle2, Plus, Search } from 'lucide-react';
import {
  useCreateAdminStockMutation,
  useGetAdminStocksQuery,
  useToggleAdminStockTradingMutation,
} from '../../app/api.js';
import { ConfirmModal } from '../../components/ConfirmModal.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { addToast } from '../../features/ui/toastSlice.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { extractErrorMessage } from '../../lib/formatters.js';

function AdminStocksCatalogSection({ stocksQ, stocks, onSelectToggle }) {
  if (stocksQ.isLoading) return <SkeletonRows rows={6} label="Loading admin stock catalog" />;
  if (stocksQ.isError)
    return <ErrorState message="Could not load stocks." onRetry={stocksQ.refetch} />;
  if (stocks.length === 0) {
    return <EmptyState title="No stocks found" description="Try clearing the search filter." />;
  }

  return (
    <div className="liquid-glass overflow-hidden rounded-xl">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
            <tr>
              <th className="px-4 py-3">Symbol</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Exchange</th>
              <th className="px-4 py-3">Sector</th>
              <th className="px-4 py-3">Trading Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {stocks.map((s) => (
              <tr key={s.symbol} className="hover:bg-[var(--glass-bg-hover)] transition-colors">
                <td className="px-4 py-3.5 text-sm font-bold text-content-primary">{s.symbol}</td>
                <td className="px-4 py-3.5 text-content-secondary">{s.name}</td>
                <td className="px-4 py-3.5 text-content-muted">{s.exchange || 'NASDAQ'}</td>
                <td className="px-4 py-3.5">
                  <Badge variant="neutral" size="xs">
                    {s.sector || 'General'}
                  </Badge>
                </td>
                <td className="px-4 py-3.5">
                  <Badge variant={s.isTradable ? 'gain' : 'loss'} size="xs">
                    {s.isTradable ? (
                      <CheckCircle2 className="h-3 w-3 mr-1 inline" aria-hidden="true" />
                    ) : (
                      <AlertOctagon className="h-3 w-3 mr-1 inline" aria-hidden="true" />
                    )}
                    {s.isTradable ? 'Enabled' : 'Halted'}
                  </Badge>
                </td>
                <td className="px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectToggle(s)}
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                      s.isTradable
                        ? 'border-loss-border bg-loss-surface text-loss-text hover:opacity-85'
                        : 'border-gain-border bg-gain-surface text-gain-text hover:opacity-85'
                    }`}
                  >
                    {s.isTradable ? 'Halt Trading' : 'Resume Trading'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminStocksPage() {
  const dispatch = useDispatch();
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [exchange, setExchange] = useState('NASDAQ');
  const [sector, setSector] = useState('Technology');
  const [search, setSearch] = useState('');
  const [toggleTarget, setToggleTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');

  const debouncedQ = useDebouncedValue(search, 250);
  const stocksQ = useGetAdminStocksQuery({
    ...(debouncedQ ? { q: debouncedQ } : {}),
    limit: 50,
  });
  const [createStock, { isLoading: isCreating }] = useCreateAdminStockMutation();
  const [toggleTrading, { isLoading: isToggling }] = useToggleAdminStockTradingMutation();

  const stocks = stocksQ.data?.data?.stocks || [];

  async function handleCreate(e) {
    e.preventDefault();
    try {
      await createStock({ symbol, name, exchange, sector }).unwrap();
      setSymbol('');
      setName('');
      dispatch(
        addToast({
          type: 'success',
          title: 'Stock added',
          message: `${symbol.toUpperCase()} is now listed in USD catalog.`,
        }),
      );
    } catch (err) {
      dispatch(
        addToast({ type: 'error', title: 'Create failed', message: extractErrorMessage(err) }),
      );
    }
  }

  async function handleConfirmToggle() {
    if (!toggleTarget) return;
    try {
      const nextState = !toggleTarget.isTradable;
      const res = await toggleTrading({
        symbol: toggleTarget.symbol,
        isTradable: nextState,
        reason,
        ...(password ? { password } : {}),
      }).unwrap();
      setToggleTarget(null);
      setReason('');
      setPassword('');
      dispatch(
        addToast({
          type: 'success',
          title: `${toggleTarget.symbol} updated`,
          message: `Cancelled open orders: ${res?.data?.cancelledOrdersCount ?? 0}`,
        }),
      );
    } catch (err) {
      dispatch(
        addToast({ type: 'error', title: 'Update failed', message: extractErrorMessage(err) }),
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-content-primary">
            Stocks
          </h1>
          <p className="mt-1 text-xs text-content-secondary">
            Add US equities (USD) or toggle symbol trading halts.
          </p>
        </div>

        <div className="relative w-full sm:w-auto">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-content-muted"
            aria-hidden="true"
          />
          <label htmlFor="adm-stock-search" className="sr-only">
            Search stocks
          </label>
          <input
            id="adm-stock-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter symbol or name..."
            className="rounded-xl liquid-glass-subtle pl-9 pr-3.5 py-2 text-xs text-content-primary placeholder:text-content-muted focus:border-brand focus:outline-none transition-colors w-full sm:w-60"
          />
        </div>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
          <Plus className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-content-primary">Add New US Equity</h2>
        </div>

        <form
          onSubmit={handleCreate}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 sm:items-end"
        >
          <div>
            <label
              htmlFor="adm-new-sym"
              className="mb-1.5 block text-xs font-medium text-content-secondary"
            >
              Symbol
            </label>
            <input
              id="adm-new-sym"
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="e.g. PLTR"
              required
              className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm font-semibold uppercase text-content-primary placeholder:normal-case placeholder:text-content-muted focus:border-brand focus:outline-none transition-colors"
            />
          </div>
          <div>
            <label
              htmlFor="adm-new-name"
              className="mb-1.5 block text-xs font-medium text-content-secondary"
            >
              Company Name
            </label>
            <input
              id="adm-new-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Palantir Technologies Inc."
              required
              className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary placeholder:text-content-muted focus:border-brand focus:outline-none transition-colors"
            />
          </div>
          <div>
            <label
              htmlFor="adm-new-exchange"
              className="mb-1.5 block text-xs font-medium text-content-secondary"
            >
              Exchange
            </label>
            <select
              id="adm-new-exchange"
              value={exchange}
              onChange={(e) => setExchange(e.target.value)}
              className="w-full rounded-xl liquid-glass-subtle px-3 py-2 text-sm text-content-primary focus:border-brand focus:outline-none transition-colors"
            >
              <option value="NASDAQ">NASDAQ</option>
              <option value="NYSE">NYSE</option>
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="adm-new-sector"
              className="mb-1.5 block text-xs font-medium text-content-secondary"
            >
              Sector
            </label>
            <input
              id="adm-new-sector"
              type="text"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              required
              className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary placeholder:text-content-muted focus:border-brand focus:outline-none transition-colors"
            />
          </div>
          <Button type="submit" variant="primary" size="md" loading={isCreating} leftIcon={Plus}>
            Add Stock
          </Button>
        </form>
      </Card>

      <AdminStocksCatalogSection
        stocksQ={stocksQ}
        stocks={stocks}
        onSelectToggle={setToggleTarget}
      />

      <ConfirmModal
        isOpen={Boolean(toggleTarget)}
        title={`${toggleTarget?.isTradable ? 'Halt' : 'Resume'} Trading — ${toggleTarget?.symbol || ''}`}
        confirmVariant={toggleTarget?.isTradable ? 'danger' : 'primary'}
        isBusy={isToggling}
        onCancel={() => setToggleTarget(null)}
        onConfirm={handleConfirmToggle}
      >
        <div className="space-y-4 pt-1">
          <div>
            <label
              htmlFor="halt-reason"
              className="mb-1.5 block text-xs font-medium text-content-secondary"
            >
              Audit Reason (required)
            </label>
            <input
              id="halt-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Manual trading halt test"
              className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary focus:border-brand focus:outline-none transition-colors"
            />
          </div>
          {toggleTarget?.isTradable ? (
            <div>
              <label
                htmlFor="halt-reauth-pw"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Admin Password (required if open orders exist)
              </label>
              <input
                id="halt-reauth-pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary focus:border-brand focus:outline-none transition-colors"
              />
            </div>
          ) : null}
        </div>
      </ConfirmModal>
    </div>
  );
}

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
import {
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
  PageHeader,
  StatusBadge,
} from '../../components/ui/index.js';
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
    <GlassPanel>
      <div className="gd-table-scroll">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Company</th>
              <th>Exchange</th>
              <th>Sector</th>
              <th>Trading Status</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {stocks.map((s) => (
              <tr key={s.symbol} className="hover:bg-[var(--gd-inner)] transition-colors">
                <td className="text-sm font-bold text-content-primary">{s.symbol}</td>
                <td className="text-content-secondary">{s.name}</td>
                <td className="text-content-muted">{s.exchange || 'NASDAQ'}</td>
                <td>
                  <StatusBadge tone="ink" showDot={false}>
                    {s.sector || 'General'}
                  </StatusBadge>
                </td>
                <td>
                  <StatusBadge tone={s.isTradable ? 'teal' : 'coral'} showDot={false}>
                    {s.isTradable ? (
                      <CheckCircle2 className="h-3 w-3 inline" aria-hidden="true" />
                    ) : (
                      <AlertOctagon className="h-3 w-3 inline" aria-hidden="true" />
                    )}
                    <span>{s.isTradable ? 'Enabled' : 'Halted'}</span>
                  </StatusBadge>
                </td>
                <td className="text-right">
                  <GlassButton
                    size="xs"
                    variant={s.isTradable ? 'danger' : 'buy'}
                    onClick={() => onSelectToggle(s)}
                  >
                    {s.isTradable ? 'Halt Trading' : 'Resume Trading'}
                  </GlassButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GlassPanel>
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
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Stocks"
        subtitle="Add US equities (USD) or toggle symbol trading halts."
        actions={
          <div className="w-full sm:w-60">
            <GlassInput
              id="adm-stock-search"
              type="search"
              icon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter symbol or name..."
              aria-label="Search stocks"
              inputClassName="text-xs"
            />
          </div>
        }
      />

      <GlassPanel
        title={
          <span className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
            <span>Add New US Equity</span>
          </span>
        }
      >
        <form
          onSubmit={handleCreate}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 sm:items-end"
        >
          <div>
            <label
              htmlFor="adm-new-sym"
              className="mb-1.5 block text-xs font-semibold text-content-secondary"
            >
              Symbol
            </label>
            <GlassInput
              id="adm-new-sym"
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="e.g. PLTR"
              required
              inputClassName="font-semibold uppercase placeholder:normal-case"
            />
          </div>
          <div>
            <label
              htmlFor="adm-new-name"
              className="mb-1.5 block text-xs font-semibold text-content-secondary"
            >
              Company Name
            </label>
            <GlassInput
              id="adm-new-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Palantir Technologies Inc."
              required
            />
          </div>
          <GlassSelect
            id="adm-new-exchange"
            label="Exchange"
            value={exchange}
            onChange={(e) => setExchange(e.target.value)}
          >
            <option value="NASDAQ">NASDAQ</option>
            <option value="NYSE">NYSE</option>
            <option value="NSE">NSE</option>
            <option value="BSE">BSE</option>
          </GlassSelect>
          <div>
            <label
              htmlFor="adm-new-sector"
              className="mb-1.5 block text-xs font-semibold text-content-secondary"
            >
              Sector
            </label>
            <GlassInput
              id="adm-new-sector"
              type="text"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              required
            />
          </div>
          <GlassButton
            type="submit"
            variant="primary"
            size="md"
            loading={isCreating}
            leftIcon={Plus}
          >
            Add Stock
          </GlassButton>
        </form>
      </GlassPanel>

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
          <GlassInput
            id="halt-reason"
            label="Audit Reason (required)"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Manual trading halt test"
          />
          {toggleTarget?.isTradable ? (
            <GlassInput
              id="halt-reauth-pw"
              label="Admin Password (required if open orders exist)"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
            />
          ) : null}
        </div>
      </ConfirmModal>
    </div>
  );
}

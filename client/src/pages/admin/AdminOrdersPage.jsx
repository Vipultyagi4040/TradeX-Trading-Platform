import { useState } from 'react';
import { Filter, Search } from 'lucide-react';
import { useGetAdminOrdersQuery } from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { formatMoneyDisplay, formatTimestamp } from '../../lib/formatters.js';

function getOrderBadgeVariant(status) {
  if (status === 'EXECUTED') return 'gain';
  if (status === 'OPEN') return 'brand';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'loss';
  return 'neutral';
}

export default function AdminOrdersPage() {
  const [status, setStatus] = useState('');
  const [symbol, setSymbol] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSymbol = useDebouncedValue(symbol.trim().toUpperCase(), 250);
  const validSymbol = /^[A-Z.-]{1,10}$/.test(debouncedSymbol) ? debouncedSymbol : '';

  const ordersQ = useGetAdminOrdersQuery({
    ...(status ? { status } : {}),
    ...(validSymbol ? { symbol: validSymbol } : {}),
    page,
    limit: 50,
  });
  const orders = ordersQ.data?.data?.orders || [];
  const meta = ordersQ.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-content-primary">
            Order Monitor
          </h1>
          <p className="mt-1 text-xs text-content-secondary">
            Monitor simulated order flow across all user accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative w-full sm:w-auto">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-content-muted"
              aria-hidden="true"
            />
            <label htmlFor="adm-orders-symbol" className="sr-only">
              Filter orders by symbol
            </label>
            <input
              id="adm-orders-symbol"
              type="text"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value.toUpperCase());
                setPage(1);
              }}
              placeholder="Symbol (e.g. AAPL)"
              maxLength={10}
              className="w-full sm:w-40 rounded-xl liquid-glass-subtle pl-8 pr-3 py-2 text-xs font-medium uppercase text-content-primary placeholder:normal-case placeholder:text-content-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-content-muted" aria-hidden="true" />
            <label htmlFor="adm-orders-status" className="sr-only">
              Filter orders by status
            </label>
            <select
              id="adm-orders-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-xl liquid-glass-subtle px-3 py-2 text-xs font-semibold text-content-primary focus:border-brand focus:outline-none transition-colors"
            >
              <option value="">All Statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="EXECUTED">EXECUTED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="EXPIRED">EXPIRED</option>
            </select>
          </div>
        </div>
      </div>

      {ordersQ.isLoading ? (
        <SkeletonRows rows={6} label="Loading admin orders" />
      ) : ordersQ.isError ? (
        <ErrorState message="Failed to load orders." onRetry={ordersQ.refetch} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders match filter"
          description="Try selecting a different status or symbol filter."
        />
      ) : (
        <div className="space-y-4">
          <div className="liquid-glass overflow-hidden rounded-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">User ID</th>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3 text-right">Fill / Limit Price</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {orders.map((o) => (
                    <tr key={o._id} className="hover:bg-[var(--glass-bg-hover)] transition-colors">
                      <td className="px-4 py-3 text-content-muted whitespace-nowrap tabular-nums">
                        {formatTimestamp(o.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-content-secondary">
                        <span className="rounded liquid-glass-subtle px-2 py-0.5">{o.userId}</span>
                      </td>
                      <td className="px-4 py-3 text-content-primary tabular-nums">
                        <span
                          className={`inline-block font-bold mr-1.5 ${
                            o.side === 'BUY' ? 'text-gain-text' : 'text-loss-text'
                          }`}
                        >
                          {o.side}
                        </span>
                        <span className="font-semibold">{o.quantity}</span>{' '}
                        <span className="font-bold text-content-primary">{o.symbol}</span>{' '}
                        <span className="text-content-muted">({o.type})</span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-content-primary">
                        {o.avgFillPrice
                          ? formatMoneyDisplay(o.avgFillPrice, 4)
                          : o.limitPrice
                            ? formatMoneyDisplay(o.limitPrice, 4)
                            : 'Market'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={getOrderBadgeVariant(o.status)} size="xs" dot>
                          {o.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-content-secondary tabular-nums">
              <span>
                Page <strong className="text-content-primary">{meta.page}</strong> of{' '}
                <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total}{' '}
                orders)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-xl liquid-glass-subtle px-3 py-1.5 font-semibold text-content-primary hover:bg-[var(--glass-bg-hover)] disabled:opacity-40 transition-colors"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-xl liquid-glass-subtle px-3 py-1.5 font-semibold text-content-primary hover:bg-[var(--glass-bg-hover)] disabled:opacity-40 transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

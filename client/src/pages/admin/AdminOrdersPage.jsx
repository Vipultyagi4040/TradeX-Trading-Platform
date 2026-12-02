import { useState } from 'react';
import { Filter, Search } from 'lucide-react';
import { useGetAdminOrdersQuery } from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import {
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
  PageHeader,
  StatusBadge,
} from '../../components/ui/index.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { formatMoneyDisplay, formatTimestamp } from '../../lib/formatters.js';

function getOrderBadgeTone(status) {
  if (status === 'EXECUTED') return 'teal';
  if (status === 'OPEN') return 'ochre';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'coral';
  return 'ink';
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
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Order Monitor"
        subtitle="Monitor simulated order flow across all user accounts."
        actions={
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="w-full sm:w-44">
              <GlassInput
                id="adm-orders-symbol"
                icon={Search}
                type="text"
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value.toUpperCase());
                  setPage(1);
                }}
                placeholder="Symbol (e.g. AAPL)"
                aria-label="Filter orders by symbol"
                maxLength={10}
                inputClassName="text-xs font-medium uppercase placeholder:normal-case"
              />
            </div>

            <GlassSelect
              id="adm-orders-status"
              icon={Filter}
              aria-label="Filter orders by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              selectClassName="text-xs font-semibold"
            >
              <option value="">All Statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="EXECUTED">EXECUTED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="EXPIRED">EXPIRED</option>
            </GlassSelect>
          </div>
        }
      />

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
          <GlassPanel>
            <div className="gd-table-scroll">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>User ID</th>
                    <th>Order</th>
                    <th className="text-right">Fill / Limit Price</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o._id} className="hover:bg-[var(--gd-inner)] transition-colors">
                      <td className="text-content-muted whitespace-nowrap tabular-nums">
                        {formatTimestamp(o.createdAt)}
                      </td>
                      <td className="font-mono text-content-secondary">
                        <span className="gd-panel-subtle !rounded-md px-2 py-0.5">{o.userId}</span>
                      </td>
                      <td className="text-content-primary tabular-nums">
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
                      <td className="text-right font-semibold tabular-nums text-content-primary">
                        {o.avgFillPrice
                          ? formatMoneyDisplay(o.avgFillPrice, 4)
                          : o.limitPrice
                            ? formatMoneyDisplay(o.limitPrice, 4)
                            : 'Market'}
                      </td>
                      <td>
                        <StatusBadge tone={getOrderBadgeTone(o.status)} showDot>
                          {o.status}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassPanel>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-content-secondary tabular-nums">
              <span>
                Page <strong className="text-content-primary">{meta.page}</strong> of{' '}
                <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total}{' '}
                orders)
              </span>
              <div className="flex gap-2">
                <GlassButton
                  variant="secondary"
                  size="xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </GlassButton>
                <GlassButton
                  variant="secondary"
                  size="xs"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </GlassButton>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { Eye, Search } from 'lucide-react';
import { useCancelOrderMutation, useGetOrdersQuery } from '../../app/api.js';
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
import { Modal } from '../../components/ui/Modal.jsx';
import { addToast } from '../../features/ui/toastSlice.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { extractErrorMessage, formatMoneyDisplay, formatTimestamp } from '../../lib/formatters.js';

const STATUS_TABS = [
  { key: '', label: 'All Orders' },
  { key: 'OPEN', label: 'Open' },
  { key: 'EXECUTED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'REJECTED', label: 'Rejected' },
];

function OrderStatusBadge({ status }) {
  let tone = 'ink';
  if (status === 'EXECUTED') tone = 'teal';
  else if (status === 'CANCELLED' || status === 'REJECTED') tone = 'coral';
  else if (status === 'OPEN' || status === 'EXPIRED') tone = 'ochre';

  return (
    <StatusBadge tone={tone} showDot>
      {status}
    </StatusBadge>
  );
}

function OrderRow({ order, onSelectReceipt, onCancelTarget }) {
  const shortId = order._id ? String(order._id).slice(-8).toUpperCase() : 'UNKNOWN';
  return (
    <tr className="hover:bg-[var(--gd-inner)] transition-colors">
      <td className="font-mono text-[11px] text-content-muted whitespace-nowrap">#{shortId}</td>
      <td className="text-content-muted whitespace-nowrap tabular-nums">
        {formatTimestamp(order.createdAt)}
      </td>
      <td className="text-sm font-bold text-content-primary">
        <Link
          to={`/stocks/${order.symbol}`}
          className="hover:text-[var(--gd-teal)] transition-colors"
        >
          {order.symbol}
        </Link>
      </td>
      <td>
        <StatusBadge tone={order.side === 'BUY' ? 'teal' : 'coral'} showDot={false}>
          {order.side}
        </StatusBadge>
      </td>
      <td className="text-xs font-medium text-content-secondary">{order.type}</td>
      <td className="text-right font-semibold text-content-primary tabular-nums">
        {Number(order.quantity).toLocaleString('en-US')}
      </td>
      <td className="text-right tabular-nums text-content-secondary">
        {order.limitPrice ? formatMoneyDisplay(order.limitPrice, 2) : '—'}
      </td>
      <td className="text-right font-semibold text-content-primary tabular-nums">
        {order.avgFillPrice ? formatMoneyDisplay(order.avgFillPrice, 4) : 'Pending'}
      </td>
      <td>
        <div className="flex flex-wrap items-center gap-1.5">
          <OrderStatusBadge status={order.status} />
          {order.executionSession === 'SIMULATED_AFTER_HOURS' ? (
            <StatusBadge tone="ink" showDot={false}>
              SIMULATED
            </StatusBadge>
          ) : null}
        </div>
        {order.rejectReason ? (
          <span className="block text-[11px] font-mono text-loss-text mt-0.5">
            ({order.rejectReason})
          </span>
        ) : null}
      </td>
      <td className="text-right">
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onSelectReceipt(order)}
            title="View order details"
            aria-label={`View ${order.symbol} order details`}
            className="gd-icon-button !min-w-[32px] !min-h-[32px] text-content-muted hover:text-content-primary"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          {order.status === 'OPEN' ? (
            <GlassButton variant="danger" size="xs" onClick={() => onCancelTarget(order)}>
              Cancel
            </GlassButton>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

function OrderReceiptModal({ receipt, onClose }) {
  if (!receipt) return null;
  return (
    <Modal
      isOpen={Boolean(receipt)}
      onClose={onClose}
      title={`Order Receipt — ${receipt.symbol}`}
      description={`Order ID: ${receipt._id}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-3.5 text-xs">
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <span className="text-content-muted">Status</span>
          <OrderStatusBadge status={receipt.status} />
        </div>
        <div className="gd-panel-subtle space-y-2 p-3.5 text-content-secondary tabular-nums">
          <div className="flex justify-between">
            <span>Side</span>
            <span className="font-bold text-content-primary">{receipt.side}</span>
          </div>
          <div className="flex justify-between">
            <span>Order Type</span>
            <span className="font-bold text-content-primary">{receipt.type}</span>
          </div>
          <div className="flex justify-between">
            <span>Quantity</span>
            <span className="font-bold text-content-primary">
              {Number(receipt.quantity).toLocaleString('en-US')} shares
            </span>
          </div>
          {receipt.limitPrice ? (
            <div className="flex justify-between">
              <span>Limit Price</span>
              <span className="font-bold text-content-primary">
                {formatMoneyDisplay(receipt.limitPrice, 2)}
              </span>
            </div>
          ) : null}
          {receipt.avgFillPrice ? (
            <div className="flex justify-between">
              <span>Fill Price</span>
              <span className="font-bold text-gain-text">
                {formatMoneyDisplay(receipt.avgFillPrice, 4)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span>Time in Force</span>
            <span className="font-medium text-content-primary">{receipt.timeInForce}</span>
          </div>
          {receipt.executionSession === 'SIMULATED_AFTER_HOURS' ? (
            <div className="flex items-center justify-between">
              <span>Execution Mode</span>
              <StatusBadge tone="ink" showDot={false}>
                SIMULATED (After-Hours)
              </StatusBadge>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-border-subtle pt-2 text-[11px] text-content-muted">
            <span>Created</span>
            <span>{formatTimestamp(receipt.createdAt)}</span>
          </div>
          {receipt.updatedAt ? (
            <div className="flex justify-between text-[11px] text-content-muted">
              <span>Updated</span>
              <span>{formatTimestamp(receipt.updatedAt)}</span>
            </div>
          ) : null}
        </div>
        <div className="pt-1 text-center">
          <Link
            to={`/stocks/${receipt.symbol}`}
            onClick={onClose}
            className="inline-flex items-center gap-1 font-semibold text-[var(--gd-teal)] hover:underline"
          >
            <span>View {receipt.symbol}</span>
          </Link>
        </div>
      </div>
    </Modal>
  );
}

function OrdersFilterBar({
  symbolSearch,
  setSymbolSearch,
  status,
  setStatus,
  side,
  setSide,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  setPage,
}) {
  return (
    <GlassPanel className="col-span-12 lg:col-span-7 flex flex-col justify-between gap-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-content-muted">
        Filter & Search Orders
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex-1 min-w-[170px]">
          <GlassInput
            icon={Search}
            type="text"
            value={symbolSearch}
            onChange={(e) => {
              setSymbolSearch(e.target.value.toUpperCase());
              setPage(1);
            }}
            placeholder="Filter by symbol (e.g. AAPL)"
            aria-label="Filter orders by symbol"
            maxLength={10}
            inputClassName="uppercase placeholder:normal-case text-xs font-medium"
          />
        </div>

        <GlassSelect
          id="orders-status-filter"
          aria-label="Filter orders by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          selectClassName="text-xs font-medium"
        >
          <option value="">All Statuses</option>
          <option value="OPEN">Open / Pending</option>
          <option value="EXECUTED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="REJECTED">Rejected</option>
          <option value="EXPIRED">Expired</option>
        </GlassSelect>

        <GlassSelect
          id="orders-side-filter"
          aria-label="Filter orders by side"
          value={side}
          onChange={(e) => {
            setSide(e.target.value);
            setPage(1);
          }}
          selectClassName="text-xs font-medium"
        >
          <option value="">All Sides</option>
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
        </GlassSelect>

        <GlassInput
          type="date"
          aria-label="Orders from date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="w-auto min-w-[138px]"
          inputClassName="text-xs"
        />
        <GlassInput
          type="date"
          aria-label="Orders to date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="w-auto min-w-[138px]"
          inputClassName="text-xs"
        />
      </div>
    </GlassPanel>
  );
}

function OrdersPagination({ meta, page, setPage }) {
  if (!meta || meta.totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between text-xs text-content-secondary tabular-nums">
      <span>
        Page <strong className="text-content-primary">{meta.page}</strong> of{' '}
        <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total} orders)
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
  );
}

function buildOrdersQueryParams({ status, side, cleanSymbol, fromDate, toDate, page }) {
  const params = { page, limit: 20 };
  if (status) params.status = status;
  if (side) params.side = side;
  if (cleanSymbol && /^[A-Z.-]{1,10}$/.test(cleanSymbol)) params.symbol = cleanSymbol;
  if (fromDate) params.from = new Date(`${fromDate}T00:00:00.000Z`).toISOString();
  if (toDate) params.to = new Date(`${toDate}T23:59:59.999Z`).toISOString();
  return params;
}

export default function OrdersPage() {
  const dispatch = useDispatch();
  const [symbolSearch, setSymbolSearch] = useState('');
  const [status, setStatus] = useState('');
  const [side, setSide] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const cleanSymbol = useDebouncedValue(symbolSearch.trim().toUpperCase(), 250);
  const ordersQ = useGetOrdersQuery(
    buildOrdersQueryParams({ status, side, cleanSymbol, fromDate, toDate, page }),
  );
  const [cancelOrder, { isLoading: isCancelling }] = useCancelOrderMutation();

  const orders = ordersQ.data?.data?.orders || [];
  const meta = ordersQ.data?.meta;

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    try {
      await cancelOrder(cancelTarget._id).unwrap();
      const cancelledSym = cancelTarget.symbol;
      setCancelTarget(null);
      dispatch(
        addToast({
          type: 'success',
          title: 'Order cancelled',
          message: `Cancelled ${cancelledSym} reservation.`,
        }),
      );
    } catch (err) {
      setCancelTarget(null);
      dispatch(
        addToast({ type: 'error', title: 'Cancel failed', message: extractErrorMessage(err) }),
      );
    }
  }

  return (
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Trade Orders"
        subtitle="Review open, completed, cancelled, and rejected simulated orders."
      />

      <div className="bento-grid items-stretch">
        <GlassPanel
          variant="hero"
          className="col-span-12 lg:col-span-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-content-muted">
              Order Queue Views
            </p>
            <StatusBadge tone="ink" showDot={false}>
              {meta?.total ?? orders.length} Matching
            </StatusBadge>
          </div>
          <div role="group" aria-label="Order status filter tabs" className="gd-period flex-wrap">
            {STATUS_TABS.map((t) => (
              <button
                key={t.label}
                type="button"
                aria-pressed={status === t.key}
                onClick={() => {
                  setStatus(t.key);
                  setPage(1);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </GlassPanel>

        <OrdersFilterBar
          symbolSearch={symbolSearch}
          setSymbolSearch={setSymbolSearch}
          status={status}
          setStatus={setStatus}
          side={side}
          setSide={setSide}
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
          setPage={setPage}
        />

        <div className="col-span-12">
          {ordersQ.isLoading ? (
            <SkeletonRows rows={6} label="Loading orders" />
          ) : ordersQ.isError ? (
            <ErrorState message="Could not load orders." onRetry={ordersQ.refetch} />
          ) : orders.length === 0 ? (
            <EmptyState
              title="No orders found"
              description="Try adjusting your status or side filters."
            />
          ) : (
            <div className="space-y-4">
              <GlassPanel>
                <div className="gd-table-scroll">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr>
                        <th>Order ID</th>
                        <th>Time</th>
                        <th>Symbol</th>
                        <th>Side</th>
                        <th>Type</th>
                        <th className="text-right">Quantity</th>
                        <th className="text-right">Limit</th>
                        <th className="text-right">Fill Price</th>
                        <th>Status</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="text-content-primary">
                      {orders.map((o) => (
                        <OrderRow
                          key={o._id}
                          order={o}
                          onSelectReceipt={setSelectedReceipt}
                          onCancelTarget={setCancelTarget}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassPanel>

              <OrdersPagination meta={meta} page={page} setPage={setPage} />
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(cancelTarget)}
        title="Cancel Open Order"
        confirmLabel="Cancel Order"
        confirmVariant="danger"
        isBusy={isCancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      >
        <p className="text-xs text-content-secondary">
          Cancel your{' '}
          <strong className="font-bold text-content-primary">
            {cancelTarget?.type} {cancelTarget?.side}
          </strong>{' '}
          order for{' '}
          <strong className="font-bold text-content-primary tabular-nums">
            {cancelTarget?.quantity} {cancelTarget?.symbol}
          </strong>
          ? Any reserved funds or locked shares will return to your available balance.
        </p>
      </ConfirmModal>

      <OrderReceiptModal receipt={selectedReceipt} onClose={() => setSelectedReceipt(null)} />
    </div>
  );
}

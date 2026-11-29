import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Download, History, Search, Wallet } from 'lucide-react';
import {
  useGetPortfolioSummaryQuery,
  useGetTradesQuery,
  useGetTransactionsQuery,
} from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { buildCsvContent, triggerCsvDownload } from '../../lib/csvExport.js';
import { formatMoneyDisplay, formatSignedMoney, formatTimestamp } from '../../lib/formatters.js';

function HistorySummaryCards({ trades, summary, tab, onSwitchTab, canExport, onExportCsv }) {
  const totals = useMemo(() => {
    let buyTotal = 0;
    let sellTotal = 0;
    for (const tr of trades) {
      const val = Number(tr.notional || 0);
      if (tr.side === 'BUY') buyTotal += val;
      if (tr.side === 'SELL') sellTotal += val;
    }
    return { buyTotal, sellTotal };
  }, [trades]);

  return (
    <section aria-label="Activity summary" className="col-span-12 bento-grid items-stretch">
      <Card
        variant="hero"
        className="col-span-12 lg:col-span-5 p-5 flex flex-col justify-between gap-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
              Available Cash
            </span>
            <p className="mt-1.5 font-display text-3xl sm:text-4xl font-bold text-content-primary text-glow-violet tabular-nums">
              <AnimatedNumber
                value={summary?.availableCash ?? 0}
                format={(v) => formatMoneyDisplay(v, 2)}
              />
            </p>
          </div>
          <Wallet className="h-5 w-5 text-brand shrink-0" aria-hidden="true" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
          <div
            role="group"
            aria-label="History view tabs"
            className="flex items-center gap-1 rounded-full liquid-glass-subtle p-1"
          >
            <button
              type="button"
              aria-pressed={tab === 'trades'}
              onClick={() => onSwitchTab('trades')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all select-none ${
                tab === 'trades'
                  ? 'royal-btn-primary bg-brand text-white shadow-sm'
                  : 'text-content-secondary hover:text-content-primary'
              }`}
            >
              Executed Trades
            </button>
            <button
              type="button"
              aria-pressed={tab === 'transactions'}
              onClick={() => onSwitchTab('transactions')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all select-none ${
                tab === 'transactions'
                  ? 'royal-btn-primary bg-brand text-white shadow-sm'
                  : 'text-content-secondary hover:text-content-primary'
              }`}
            >
              Cash Ledger
            </button>
          </div>

          <Button
            variant="secondary"
            size="sm"
            leftIcon={Download}
            disabled={!canExport}
            onClick={onExportCsv}
          >
            Export CSV
          </Button>
        </div>
      </Card>

      <div className="col-span-12 lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-content-muted">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Total Buy Value
            </span>
            <ArrowUpRight className="h-4 w-4 text-gain" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold text-content-primary text-glow-violet tabular-nums">
            <AnimatedNumber value={totals.buyTotal} format={(v) => formatMoneyDisplay(v, 2)} />
          </p>
          <span className="mt-1 text-[11px] text-content-muted">Completed purchases</span>
        </Card>

        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-content-muted">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Total Sell Value
            </span>
            <ArrowDownLeft className="h-4 w-4 text-loss" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold text-content-primary text-glow-violet tabular-nums">
            <AnimatedNumber value={totals.sellTotal} format={(v) => formatMoneyDisplay(v, 2)} />
          </p>
          <span className="mt-1 text-[11px] text-content-muted">Completed sales</span>
        </Card>
      </div>
    </section>
  );
}

function getTxBadgeVariant(type = '') {
  if (type.includes('BUY') || type === 'RESERVE') return 'loss';
  if (type.includes('SELL') || type.includes('CREDIT') || type === 'RELEASE') return 'gain';
  return 'neutral';
}

function TransactionsTable({ transactions, onSelectItem }) {
  if (transactions.length === 0) {
    return (
      <EmptyState
        title="No cash transactions"
        description="Your deposits, orders, and settlements will appear here."
      />
    );
  }
  return (
    <div className="liquid-glass overflow-x-auto rounded-card">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] uppercase tracking-wider text-content-secondary">
          <tr>
            <th className="px-4 py-3 font-semibold">Ref</th>
            <th className="px-4 py-3 font-semibold">Date</th>
            <th className="px-4 py-3 font-semibold">Type</th>
            <th className="px-4 py-3 font-semibold">Description</th>
            <th className="px-4 py-3 text-right font-semibold">Amount</th>
            <th className="px-4 py-3 text-right font-semibold">Balance After</th>
            <th className="px-4 py-3 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle text-content-primary">
          {transactions.map((t) => {
            const isPositive = Number(t.amount || 0) > 0;
            const shortId = t._id ? String(t._id).slice(-8).toUpperCase() : `SEQ-${t.sequence}`;
            return (
              <tr
                key={t._id || t.sequence}
                onClick={() => onSelectItem({ kind: 'transaction', data: t })}
                className="cursor-pointer hover:bg-[var(--glass-bg-hover)] transition-colors"
              >
                <td className="px-4 py-3.5 font-mono text-[11px] text-content-muted">#{shortId}</td>
                <td className="px-4 py-3.5 text-content-muted whitespace-nowrap tabular-nums">
                  {formatTimestamp(t.createdAt)}
                </td>
                <td className="px-4 py-3.5 text-xs">
                  <Badge variant={getTxBadgeVariant(t.type)} size="xs">
                    {t.type}
                  </Badge>
                </td>
                <td className="px-4 py-3.5 text-content-secondary max-w-[260px] truncate">
                  {t.description || 'Account ledger entry'}
                </td>
                <td
                  className={`px-4 py-3.5 text-right font-semibold tabular-nums ${
                    isPositive ? 'text-gain-text' : 'text-loss-text'
                  }`}
                >
                  {formatSignedMoney(t.amount)}
                </td>
                <td className="px-4 py-3.5 text-right font-semibold text-content-primary tabular-nums">
                  {formatMoneyDisplay(t.balanceAfter, 2)}
                </td>
                <td className="px-4 py-3.5">
                  <Badge variant="gain" size="xs">
                    SETTLED
                  </Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TradesTable({ trades, onSelectItem }) {
  if (trades.length === 0) {
    return (
      <EmptyState
        title="No completed trades"
        description="Your completed trades will appear here."
      />
    );
  }
  return (
    <div className="liquid-glass overflow-x-auto rounded-card">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] uppercase tracking-wider text-content-secondary">
          <tr>
            <th className="px-4 py-3 font-semibold">Ref</th>
            <th className="px-4 py-3 font-semibold">Date</th>
            <th className="px-4 py-3 font-semibold">Symbol</th>
            <th className="px-4 py-3 font-semibold">Side</th>
            <th className="px-4 py-3 text-right font-semibold">Qty</th>
            <th className="px-4 py-3 text-right font-semibold">Price</th>
            <th className="px-4 py-3 text-right font-semibold">Total Value</th>
            <th className="px-4 py-3 text-right font-semibold">Realized P/L</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle text-content-primary">
          {trades.map((tr) => {
            const shortId = tr._id ? String(tr._id).slice(-8).toUpperCase() : 'TRADE';
            return (
              <tr
                key={tr._id}
                onClick={() => onSelectItem({ kind: 'trade', data: tr })}
                className="cursor-pointer hover:bg-[var(--glass-bg-hover)] transition-colors"
              >
                <td className="px-4 py-3.5 font-mono text-[11px] text-content-muted">#{shortId}</td>
                <td className="px-4 py-3.5 text-content-muted whitespace-nowrap tabular-nums">
                  {formatTimestamp(tr.executedAt)}
                </td>
                <td className="px-4 py-3.5 text-sm font-bold text-content-primary">
                  <Link
                    to={`/stocks/${tr.symbol}`}
                    onClick={(e) => e.stopPropagation()}
                    className="hover:text-brand transition-colors"
                  >
                    {tr.symbol}
                  </Link>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={tr.side === 'BUY' ? 'gain' : 'loss'} size="xs">
                      {tr.side}
                    </Badge>
                    {tr.executionSession === 'SIMULATED_AFTER_HOURS' ? (
                      <Badge variant="purple" size="xs">
                        SIMULATED
                      </Badge>
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right font-semibold text-content-primary tabular-nums">
                  {Number(tr.quantity).toLocaleString('en-US')}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-content-secondary">
                  {formatMoneyDisplay(tr.price, 4)}
                </td>
                <td className="px-4 py-3.5 text-right font-semibold text-content-primary tabular-nums">
                  {formatMoneyDisplay(tr.notional, 2)}
                </td>
                <td
                  className={`px-4 py-3.5 text-right font-semibold tabular-nums ${
                    tr.realizedPnl
                      ? Number(tr.realizedPnl) >= 0
                        ? 'text-gain-text'
                        : 'text-loss-text'
                      : 'text-content-muted'
                  }`}
                >
                  {tr.realizedPnl ? formatSignedMoney(tr.realizedPnl) : 'N/A'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HistoryDetailModal({ selectedItem, onClose }) {
  if (!selectedItem) return null;
  const { kind, data } = selectedItem;
  return (
    <Modal
      isOpen={Boolean(selectedItem)}
      onClose={onClose}
      title={kind === 'trade' ? `Trade Details — ${data.symbol}` : 'Cash Transaction Details'}
      description={`Reference: ${data._id || data.executionId || `#${data.sequence}`}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-2.5 rounded-xl liquid-glass-subtle p-4 text-xs text-content-secondary tabular-nums">
        {kind === 'trade' ? (
          <>
            <div className="flex justify-between">
              <span>Symbol</span>
              <strong className="text-content-primary">{data.symbol}</strong>
            </div>
            <div className="flex justify-between">
              <span>Side & Quantity</span>
              <strong className="text-content-primary">
                {data.side} {data.quantity} shares
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Fill Price</span>
              <strong className="text-content-primary">{formatMoneyDisplay(data.price, 4)}</strong>
            </div>
            <div className="flex justify-between">
              <span>Total Value</span>
              <strong className="text-content-primary">
                {formatMoneyDisplay(data.notional, 2)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Executed At</span>
              <span>{formatTimestamp(data.executedAt)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Execution Source</span>
              <Badge
                variant={
                  data.executionSession === 'SIMULATED_AFTER_HOURS' ||
                  data.priceSource === 'SIMULATED'
                    ? 'purple'
                    : 'neutral'
                }
                size="xs"
              >
                {data.executionSession === 'SIMULATED_AFTER_HOURS'
                  ? 'SIMULATED (After-Hours)'
                  : data.priceSource || 'SIMULATED'}
              </Badge>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between">
              <span>Type</span>
              <strong className="text-content-primary">{data.type}</strong>
            </div>
            <div className="flex justify-between">
              <span>Description</span>
              <strong className="text-content-primary">{data.description || 'Ledger entry'}</strong>
            </div>
            <div className="flex justify-between">
              <span>Amount</span>
              <strong className="text-content-primary">{formatSignedMoney(data.amount)}</strong>
            </div>
            <div className="flex justify-between">
              <span>Balance After</span>
              <strong className="text-content-primary">
                {formatMoneyDisplay(data.balanceAfter, 2)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Date</span>
              <span>{formatTimestamp(data.createdAt)}</span>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function buildDateParams({ fromDate, toDate }) {
  const params = {};
  if (fromDate) params.from = new Date(`${fromDate}T00:00:00.000Z`).toISOString();
  if (toDate) params.to = new Date(`${toDate}T23:59:59.999Z`).toISOString();
  return params;
}

function matchesTransactionFilter(tx, typeFilter, cleanSearchLower) {
  const amt = Number(tx.amount || 0);
  if (typeFilter === 'DEPOSIT') {
    if (tx.type !== 'INITIAL_CREDIT' && !(tx.type === 'ADMIN_ADJUSTMENT' && amt > 0)) {
      return false;
    }
  } else if (typeFilter === 'WITHDRAWAL') {
    if (!(tx.type === 'ADMIN_ADJUSTMENT' && amt < 0)) {
      return false;
    }
  }
  if (!cleanSearchLower) return true;
  return (
    tx.type?.toLowerCase().includes(cleanSearchLower) ||
    tx.description?.toLowerCase().includes(cleanSearchLower)
  );
}

function filterTradeRows(rawTrades, cleanSearchLower) {
  if (!cleanSearchLower) return rawTrades;
  return rawTrades.filter(
    (tr) =>
      tr.symbol?.toLowerCase().includes(cleanSearchLower) ||
      tr.side?.toLowerCase().includes(cleanSearchLower),
  );
}

function HistoryFilterBar({
  tab,
  search,
  onSearchChange,
  typeFilter,
  onTypeChange,
  sideFilter,
  onSideChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
}) {
  return (
    <Card className="col-span-12 p-4 flex flex-wrap items-center gap-3">
      <div className="relative flex-1 min-w-[200px]">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-content-muted"
          aria-hidden="true"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={
            tab === 'trades' ? 'Search by stock symbol...' : 'Search ledger descriptions...'
          }
          aria-label="Search history records"
          className="w-full rounded-control liquid-glass-subtle pl-8 pr-3 py-2 text-xs text-content-primary placeholder:text-content-muted focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none"
        />
      </div>

      {tab === 'transactions' ? (
        <select
          value={typeFilter}
          onChange={(e) => onTypeChange(e.target.value)}
          aria-label="Filter ledger by transaction type"
          className="rounded-control liquid-glass-subtle px-3 py-2 text-xs font-medium text-content-primary focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none"
        >
          <option value="">All Transaction Types</option>
          <option value="DEPOSIT">Deposits</option>
          <option value="WITHDRAWAL">Withdrawals</option>
          <option value="BUY">Stock Buy</option>
          <option value="SELL">Stock Sell</option>
          <option value="RESERVE">Order Reserve</option>
          <option value="RELEASE">Reserve Release</option>
        </select>
      ) : (
        <select
          value={sideFilter}
          onChange={(e) => onSideChange(e.target.value)}
          aria-label="Filter trades by side"
          className="rounded-control liquid-glass-subtle px-3 py-2 text-xs font-medium text-content-primary focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none"
        >
          <option value="">All Sides</option>
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
        </select>
      )}

      <input
        type="date"
        aria-label="History from date"
        value={fromDate}
        onChange={(e) => onFromDateChange(e.target.value)}
        className="rounded-control liquid-glass-subtle px-2.5 py-1.5 text-xs text-content-primary focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none"
      />
      <input
        type="date"
        aria-label="History to date"
        value={toDate}
        onChange={(e) => onToDateChange(e.target.value)}
        className="rounded-control liquid-glass-subtle px-2.5 py-1.5 text-xs text-content-primary focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none"
      />
    </Card>
  );
}

export default function HistoryPage() {
  const [tab, setTab] = useState('trades');
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState('');
  const [sideFilter, setSideFilter] = useState('');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);

  const cleanSearch = useDebouncedValue(search.trim(), 200);
  const cleanSearchLower = cleanSearch.toLowerCase();
  const dateParams = buildDateParams({ fromDate, toDate });

  const summaryQ = useGetPortfolioSummaryQuery();
  const transactionsQ = useGetTransactionsQuery({
    page,
    limit: 20,
    ...(typeFilter ? { type: typeFilter } : {}),
    ...(cleanSearch ? { q: cleanSearch } : {}),
    ...dateParams,
  });
  const tradesQ = useGetTradesQuery({
    page,
    limit: 20,
    ...(sideFilter ? { side: sideFilter } : {}),
    ...(cleanSearch ? { q: cleanSearch } : {}),
    ...dateParams,
  });

  const activeQuery = tab === 'transactions' ? transactionsQ : tradesQ;
  const rawTransactions = useMemo(
    () => transactionsQ.data?.data?.transactions || [],
    [transactionsQ.data],
  );
  const rawTrades = useMemo(() => tradesQ.data?.data?.trades || [], [tradesQ.data]);

  const transactions = useMemo(
    () => rawTransactions.filter((t) => matchesTransactionFilter(t, typeFilter, cleanSearchLower)),
    [rawTransactions, typeFilter, cleanSearchLower],
  );

  const trades = useMemo(
    () => filterTradeRows(rawTrades, cleanSearchLower),
    [rawTrades, cleanSearchLower],
  );

  const applyFilterReset = (setter) => (val) => {
    setter(val);
    setPage(1);
  };

  const meta = activeQuery.data?.meta;

  function switchTab(nextTab) {
    setTab(nextTab);
    setPage(1);
  }

  function handleExportCsv() {
    if (tab === 'transactions') {
      const csv = buildCsvContent(
        ['ID', 'Timestamp', 'Type', 'Description', 'Amount', 'Balance After'],
        transactions.map((t) => [
          t._id || t.sequence,
          t.createdAt,
          t.type,
          t.description || '',
          t.amount,
          t.balanceAfter,
        ]),
      );
      triggerCsvDownload('tradex-cash-ledger.csv', csv);
    } else {
      const csv = buildCsvContent(
        ['Executed At', 'Symbol', 'Side', 'Quantity', 'Price', 'Notional', 'Realized P/L'],
        trades.map((tr) => [
          tr.executedAt,
          tr.symbol,
          tr.side,
          tr.quantity,
          tr.price,
          tr.notional,
          tr.realizedPnl ?? '',
        ]),
      );
      triggerCsvDownload('tradex-executed-trades.csv', csv);
    }
  }

  const canExport = tab === 'transactions' ? transactions.length > 0 : trades.length > 0;

  return (
    <div className="space-y-6 animate-page-enter">
      <div>
        <div className="flex items-center gap-2.5">
          <History className="h-5 w-5 text-brand" aria-hidden="true" />
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-content-primary text-glow-violet">
            Activity <span className="text-royal-gradient">History</span>
          </h1>
        </div>
        <p className="mt-1 text-xs text-content-muted">
          View your completed trades and cash ledger entries.
        </p>
      </div>

      <div className="bento-grid">
        <HistorySummaryCards
          trades={rawTrades}
          summary={summaryQ.data?.data?.summary}
          tab={tab}
          onSwitchTab={switchTab}
          canExport={canExport}
          onExportCsv={handleExportCsv}
        />

        <HistoryFilterBar
          tab={tab}
          search={search}
          onSearchChange={applyFilterReset(setSearch)}
          typeFilter={typeFilter}
          onTypeChange={applyFilterReset(setTypeFilter)}
          sideFilter={sideFilter}
          onSideChange={applyFilterReset(setSideFilter)}
          fromDate={fromDate}
          onFromDateChange={applyFilterReset(setFromDate)}
          toDate={toDate}
          onToDateChange={applyFilterReset(setToDate)}
        />

        <div className="col-span-12 space-y-4">
          {activeQuery.isLoading ? (
            <SkeletonRows rows={6} label="Loading history" />
          ) : activeQuery.isError ? (
            <ErrorState message="Could not load history records." onRetry={activeQuery.refetch} />
          ) : tab === 'transactions' ? (
            <TransactionsTable transactions={transactions} onSelectItem={setSelectedItem} />
          ) : (
            <TradesTable trades={trades} onSelectItem={setSelectedItem} />
          )}

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-content-secondary tabular-nums">
              <span>
                Page <strong className="text-content-primary">{meta.page}</strong> of{' '}
                <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total}{' '}
                records)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="royal-btn-secondary px-4 py-1.5 font-semibold text-content-primary disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="royal-btn-secondary px-4 py-1.5 font-semibold text-content-primary disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <HistoryDetailModal selectedItem={selectedItem} onClose={() => setSelectedItem(null)} />
    </div>
  );
}

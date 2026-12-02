import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Briefcase, Compass, History, Layers, PieChart, Wallet } from 'lucide-react';
import {
  useGetPortfolioAllocationQuery,
  useGetPortfolioHoldingsQuery,
  useGetPortfolioPerformanceQuery,
  useGetPortfolioSummaryQuery,
  useGetTransactionsQuery,
} from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { PortfolioValueChart } from '../../components/PortfolioValueChart.jsx';
import { PriceBadge } from '../../components/PriceBadge.jsx';
import { PriceChange } from '../../components/PriceChange.jsx';
import {
  AnimatedNumber,
  GlassButton,
  GlassPanel,
  MetricCard,
  PageHeader,
  StatusBadge,
} from '../../components/ui/index.js';
import { Sparkline } from '../../components/ui/Sparkline.jsx';
import { formatMoneyDisplay, formatSignedMoney, formatTimestamp } from '../../lib/formatters.js';

const AllocationDonut = lazy(() =>
  import('../../components/AllocationDonut.jsx').then((m) => ({ default: m.AllocationDonut })),
);

function resolvePortfolioMetrics(summary) {
  const safe = summary || {};
  return {
    totalValue: safe.totalValue,
    invested: safe.invested,
    reservedCash: safe.reservedCash ?? 0,
    availableCash: safe.availableCash,
    isStale: safe.isStale,
    asOf: safe.asOf,
    pnlValue: safe.totalPnl ?? safe.unrealizedPnl,
    pnlPct: safe.totalPnlPct ?? safe.unrealizedPnlPct,
    unrealizedPnl: safe.unrealizedPnl ?? 0,
    realizedPnl: safe.realizedPnl ?? 0,
  };
}

function PortfolioMetricsGrid({ summary }) {
  const metrics = resolvePortfolioMetrics(summary);

  return (
    <section
      aria-label="Portfolio summary metrics"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 h-full content-between"
    >
      <MetricCard
        tone="teal"
        label="Total Portfolio Value"
        icon={Wallet}
        value={
          <AnimatedNumber value={metrics.totalValue} format={(v) => formatMoneyDisplay(v, 2)} />
        }
        footer={
          <div className="mt-1 flex w-full flex-wrap items-center justify-between gap-2">
            <PriceBadge
              source={metrics.isStale ? 'STALE' : 'SIMULATED'}
              asOf={metrics.asOf}
              isStale={metrics.isStale}
              compact
            />
            <span className="text-[11px] opacity-90 tabular-nums">
              Invested {formatMoneyDisplay(metrics.invested, 2)}
            </span>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetricCard
          label="Invested Value"
          badge={
            <StatusBadge tone="ink" showDot={false}>
              Cost
            </StatusBadge>
          }
          value={
            <AnimatedNumber value={metrics.invested} format={(v) => formatMoneyDisplay(v, 2)} />
          }
          subtext="Avg cost basis"
        />

        <MetricCard
          label="Cash in Open Orders"
          badge={
            <StatusBadge tone="ink" showDot={false}>
              USD
            </StatusBadge>
          }
          value={
            <AnimatedNumber value={metrics.reservedCash} format={(v) => formatMoneyDisplay(v, 2)} />
          }
          subtext={`Free: ${formatMoneyDisplay(metrics.availableCash, 2)}`}
        />
      </div>

      <GlassPanel className="p-4 sm:p-5">
        <div className="flex items-center justify-between text-content-muted">
          <p className="text-[11px] font-medium">Total Returns &amp; P/L</p>
          <span className="gd-metric-icon" aria-hidden="true">
            <Briefcase className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-2">
          <PriceChange value={metrics.pnlValue} percent={metrics.pnlPct} size="lg" />
        </div>
        <p className="mt-1.5 text-[11px] text-content-muted tabular-nums">
          Unrealized {formatMoneyDisplay(metrics.unrealizedPnl, 2)} • Realized{' '}
          {formatMoneyDisplay(metrics.realizedPnl, 2)}
        </p>
      </GlassPanel>
    </section>
  );
}

function HoldingsTable({ holdings, onBrowseMarket }) {
  if (holdings.length === 0) {
    return (
      <EmptyState
        title="No stocks in your portfolio"
        description="Buy a US stock from Markets or the Trading Terminal to start tracking holdings."
        action={
          <GlassButton variant="primary" size="sm" leftIcon={Compass} onClick={onBrowseMarket}>
            Buy your first stock
          </GlassButton>
        }
      />
    );
  }

  return (
    <div className="gd-table-scroll">
      <table className="w-full text-left text-xs">
        <thead>
          <tr>
            <th>Stock</th>
            <th className="text-right">Shares (Locked)</th>
            <th className="text-right">Avg Cost</th>
            <th className="text-right">Last Price</th>
            <th className="text-right">Invested</th>
            <th className="text-right">Market Value</th>
            <th className="text-right">Return</th>
            <th className="hidden sm:table-cell text-center">Trend</th>
            <th className="hidden xl:table-cell">Source</th>
            <th className="text-right">Action</th>
          </tr>
        </thead>
        <tbody className="text-content-primary">
          {holdings.map((h) => {
            const investedVal = h.totalCost ?? Number(h.quantity || 0) * Number(h.avgCost || 0);
            const trendData = [Number(h.avgCost || h.lastPrice || 0), Number(h.lastPrice || 0)];
            return (
              <tr key={h.symbol} className="hover:bg-[var(--gd-inner)] transition-colors">
                <td>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/stocks/${h.symbol}`}
                      className="text-sm font-bold text-content-primary hover:text-[var(--gd-teal)] transition-colors"
                    >
                      {h.symbol}
                    </Link>
                    {h.exchange ? (
                      <StatusBadge tone="ink" showDot={false}>
                        {h.exchange}
                      </StatusBadge>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-content-muted">{h.name || h.sector}</p>
                </td>
                <td className="text-right text-xs tabular-nums">
                  <span className="font-semibold text-content-primary">
                    {Number(h.quantity).toLocaleString('en-US')}
                  </span>{' '}
                  <span
                    className={
                      Number(h.lockedQuantity) > 0 ? 'text-[var(--gd-ochre)]' : 'text-content-muted'
                    }
                  >
                    ({h.lockedQuantity})
                  </span>
                </td>
                <td className="text-right tabular-nums text-content-secondary">
                  {formatMoneyDisplay(h.avgCost, 2)}
                </td>
                <td className="text-right font-medium text-content-primary tabular-nums">
                  {formatMoneyDisplay(h.lastPrice, 2)}
                </td>
                <td className="text-right tabular-nums text-content-secondary">
                  {formatMoneyDisplay(investedVal, 2)}
                </td>
                <td className="text-right font-bold text-content-primary tabular-nums">
                  {formatMoneyDisplay(h.marketValue, 2)}
                </td>
                <td className="text-right">
                  <PriceChange value={h.unrealizedPnl} percent={h.unrealizedPnlPct} size="xs" />
                </td>
                <td className="hidden sm:table-cell text-center">
                  <div className="flex justify-center">
                    <Sparkline data={trendData} width={65} height={18} />
                  </div>
                </td>
                <td className="hidden xl:table-cell">
                  <PriceBadge source={h.priceSource} isStale={h.isStale} compact />
                </td>
                <td className="text-right">
                  <Link
                    to={`/stocks/${h.symbol}`}
                    className="gd-secondary inline-flex items-center gap-1 !min-h-[30px] !px-3 !py-1 text-xs font-semibold"
                  >
                    <span>Trade</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PortfolioHeader() {
  return (
    <PageHeader
      title="Your Portfolio"
      subtitle="Track your simulated holdings, returns, and asset breakdown."
      actions={
        <>
          <Link to="/market">
            <GlassButton variant="secondary" size="sm" leftIcon={Compass}>
              Explore Markets
            </GlassButton>
          </Link>
          <Link to="/terminal">
            <GlassButton variant="primary" size="sm">
              Trade Terminal
            </GlassButton>
          </Link>
        </>
      }
    />
  );
}

function PortfolioAllocationCard({ allocation }) {
  const slices = allocation?.slices || [];

  return (
    <GlassPanel
      className="h-full"
      title={
        <span className="inline-flex items-center gap-2">
          <PieChart className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
          <span>Asset Allocation</span>
        </span>
      }
    >
      <Suspense fallback={<SkeletonRows rows={3} label="Loading allocation chart" />}>
        <AllocationDonut slices={slices} />
      </Suspense>
    </GlassPanel>
  );
}

function PortfolioSectorCard({ allocation, holdings }) {
  const sectors = useMemo(() => {
    const slices = allocation?.slices || [];
    const totalsBySector = new Map();
    let grandTotal = 0;

    for (const s of slices) {
      const val = Number(s.value || 0);
      if (val <= 0) continue;
      const key = s.sector || 'Other';
      totalsBySector.set(key, (totalsBySector.get(key) || 0) + val);
      grandTotal += val;
    }

    return [...totalsBySector.entries()]
      .map(([name, value]) => ({
        name,
        value,
        pct: grandTotal > 0 ? Math.round((value / grandTotal) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [allocation]);

  return (
    <GlassPanel
      className="h-full flex flex-col justify-between"
      title={
        <span className="inline-flex items-center gap-2">
          <Layers className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
          <span>Sector Allocation</span>
        </span>
      }
      action={
        <StatusBadge tone="ink" showDot={false}>
          {holdings.length} Holdings
        </StatusBadge>
      }
    >
      <div className="space-y-3 flex-1">
        {sectors.length === 0 ? (
          <p className="py-4 text-xs text-content-muted">
            Sector breakdown appears once you hold equity positions.
          </p>
        ) : (
          sectors.map((sec) => (
            <div key={sec.name} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-content-primary">{sec.name}</span>
                <span className="text-content-secondary tabular-nums shrink-0">
                  {formatMoneyDisplay(sec.value, 2)} ({sec.pct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--gd-track)]">
                <div
                  className="h-full rounded-full bg-[var(--gd-teal)] transition-all duration-300"
                  style={{ width: `${Math.min(100, sec.pct)}%` }}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </GlassPanel>
  );
}

function PortfolioTransactionsSection({ transactions }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-content-primary">
            Recent Transaction History
          </h2>
        </div>
        <Link to="/history" className="text-xs font-semibold text-[var(--gd-teal)] hover:underline">
          View full history
        </Link>
      </div>
      {transactions.length === 0 ? (
        <EmptyState
          title="No transactions yet"
          description="Your deposits, buys, and sells will appear here."
        />
      ) : (
        <div className="gd-table-scroll">
          <table className="w-full text-left text-xs">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Description</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Balance After</th>
              </tr>
            </thead>
            <tbody className="text-content-primary">
              {transactions.map((t) => {
                const isPos = Number(t.amount || 0) > 0;
                const badgeTone = t.type?.includes('BUY')
                  ? 'coral'
                  : t.type?.includes('SELL') || t.type?.includes('CREDIT')
                    ? 'teal'
                    : 'ink';
                return (
                  <tr key={t._id} className="hover:bg-[var(--gd-inner)] transition-colors">
                    <td className="text-content-muted whitespace-nowrap tabular-nums">
                      {formatTimestamp(t.createdAt)}
                    </td>
                    <td>
                      <StatusBadge tone={badgeTone} showDot={false}>
                        {t.type}
                      </StatusBadge>
                    </td>
                    <td className="text-content-secondary max-w-[260px] truncate">
                      {t.description || 'Account ledger entry'}
                    </td>
                    <td
                      className={`text-right font-semibold tabular-nums ${
                        isPos ? 'text-gain-text' : 'text-loss-text'
                      }`}
                    >
                      {formatSignedMoney(t.amount)}
                    </td>
                    <td className="text-right font-semibold text-content-primary tabular-nums">
                      {formatMoneyDisplay(t.balanceAfter, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function unwrapDataField(query, field, fallback = null) {
  const payload = query?.data?.data;
  return payload && payload[field] !== undefined ? payload[field] : fallback;
}

export default function PortfolioPage() {
  const navigate = useNavigate();
  const [perfRange, setPerfRange] = useState('1M');

  const summaryQ = useGetPortfolioSummaryQuery();
  const holdingsQ = useGetPortfolioHoldingsQuery();
  const allocationQ = useGetPortfolioAllocationQuery();
  const performanceQ = useGetPortfolioPerformanceQuery(perfRange);
  const transactionsQ = useGetTransactionsQuery({ limit: 8 });

  if (summaryQ.isLoading || holdingsQ.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Your Portfolio"
          subtitle="Track your simulated holdings, returns, and asset breakdown."
        />
        <SkeletonRows rows={6} label="Loading portfolio" />
      </div>
    );
  }

  if (summaryQ.isError || holdingsQ.isError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Your Portfolio"
          subtitle="Track your simulated holdings, returns, and asset breakdown."
        />
        <ErrorState message="Could not load portfolio details." onRetry={summaryQ.refetch} />
      </div>
    );
  }

  const holdings = unwrapDataField(holdingsQ, 'holdings', []);
  const summary = unwrapDataField(summaryQ, 'summary');
  const allocation = unwrapDataField(allocationQ, 'allocation');
  const performance = unwrapDataField(performanceQ, 'performance');
  const transactions = unwrapDataField(transactionsQ, 'transactions', []);

  return (
    <div className="space-y-6 animate-page-enter">
      <PortfolioHeader />

      <div className="bento-grid items-stretch">
        <GlassPanel className="col-span-12 xl:col-span-8 flex flex-col justify-between">
          <PortfolioValueChart
            performance={performance}
            fallbackValue={summary?.totalValue}
            range={perfRange}
            onRangeChange={setPerfRange}
            isLoading={performanceQ.isLoading}
          />
        </GlassPanel>

        <div className="col-span-12 xl:col-span-4">
          <PortfolioMetricsGrid summary={summary} />
        </div>

        <div className="col-span-12 lg:col-span-7">
          <PortfolioAllocationCard allocation={allocation} />
        </div>

        <div className="col-span-12 lg:col-span-5">
          <PortfolioSectorCard allocation={allocation} holdings={holdings} />
        </div>

        <GlassPanel
          className="col-span-12 space-y-4"
          title={`Holdings (${holdings.length})`}
          action={
            <PriceBadge
              source={summary?.isStale ? 'STALE' : 'SIMULATED'}
              asOf={summary?.asOf}
              isStale={summary?.isStale}
            />
          }
        >
          <HoldingsTable holdings={holdings} onBrowseMarket={() => navigate('/market')} />
        </GlassPanel>

        <GlassPanel className="col-span-12">
          <PortfolioTransactionsSection transactions={transactions} />
        </GlassPanel>
      </div>
    </div>
  );
}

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
import { AnimatedNumber } from '../../components/ui/AnimatedNumber.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.jsx';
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
      <Card variant="hero" className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-content-muted">
          <p className="text-[11px] font-semibold uppercase tracking-wider">
            Total Portfolio Value
          </p>
          <Wallet className="h-4 w-4 text-brand" aria-hidden="true" />
        </div>
        <p className="mt-2 font-display text-3xl sm:text-4xl font-bold text-content-primary text-glow-violet tabular-nums">
          <AnimatedNumber value={metrics.totalValue} format={(v) => formatMoneyDisplay(v, 2)} />
        </p>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <PriceBadge
            source={metrics.isStale ? 'STALE' : 'SIMULATED'}
            asOf={metrics.asOf}
            isStale={metrics.isStale}
            compact
          />
          <span className="text-[11px] text-content-muted tabular-nums">
            Invested {formatMoneyDisplay(metrics.invested, 2)}
          </span>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="p-4">
          <div className="flex items-center justify-between text-content-muted">
            <p className="text-[11px] font-medium">Invested Value</p>
            <Badge variant="neutral" size="xs">
              Cost
            </Badge>
          </div>
          <p className="mt-1.5 font-display text-xl font-bold text-content-primary text-glow-violet tabular-nums">
            <AnimatedNumber value={metrics.invested} format={(v) => formatMoneyDisplay(v, 2)} />
          </p>
          <p className="mt-1 text-[11px] text-content-muted">Avg cost basis</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-content-muted">
            <p className="text-[11px] font-medium">Cash in Open Orders</p>
            <Badge variant="neutral" size="xs">
              USD
            </Badge>
          </div>
          <p className="mt-1.5 font-display text-xl font-bold text-content-primary text-glow-violet tabular-nums">
            <AnimatedNumber value={metrics.reservedCash} format={(v) => formatMoneyDisplay(v, 2)} />
          </p>
          <p className="mt-1 text-[11px] text-content-muted tabular-nums">
            Free: {formatMoneyDisplay(metrics.availableCash, 2)}
          </p>
        </Card>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between text-content-muted">
          <p className="text-[11px] font-medium">Total Returns &amp; P/L</p>
          <Briefcase className="h-4 w-4 text-content-muted" aria-hidden="true" />
        </div>
        <div className="mt-2">
          <PriceChange value={metrics.pnlValue} percent={metrics.pnlPct} size="lg" />
        </div>
        <p className="mt-1.5 text-[11px] text-content-muted tabular-nums">
          Unrealized {formatMoneyDisplay(metrics.unrealizedPnl, 2)} • Realized{' '}
          {formatMoneyDisplay(metrics.realizedPnl, 2)}
        </p>
      </Card>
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
          <Button variant="primary" size="sm" leftIcon={Compass} onClick={onBrowseMarket}>
            Buy your first stock
          </Button>
        }
      />
    );
  }

  return (
    <div className="liquid-glass overflow-x-auto rounded-card">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] uppercase tracking-wider text-content-secondary">
          <tr>
            <th className="px-4 py-3 font-semibold">Stock</th>
            <th className="px-4 py-3 text-right font-semibold">Shares (Locked)</th>
            <th className="px-4 py-3 text-right font-semibold">Avg Cost</th>
            <th className="px-4 py-3 text-right font-semibold">Last Price</th>
            <th className="px-4 py-3 text-right font-semibold">Invested</th>
            <th className="px-4 py-3 text-right font-semibold">Market Value</th>
            <th className="px-4 py-3 text-right font-semibold">Return</th>
            <th className="hidden sm:table-cell px-4 py-3 text-center font-semibold">Trend</th>
            <th className="hidden xl:table-cell px-4 py-3 font-semibold">Source</th>
            <th className="px-4 py-3 text-right font-semibold">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle text-content-primary">
          {holdings.map((h) => {
            const investedVal = h.totalCost ?? Number(h.quantity || 0) * Number(h.avgCost || 0);
            const trendData = [Number(h.avgCost || h.lastPrice || 0), Number(h.lastPrice || 0)];
            return (
              <tr key={h.symbol} className="hover:bg-[var(--glass-bg-hover)] transition-colors">
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/stocks/${h.symbol}`}
                      className="text-sm font-bold text-content-primary hover:text-brand transition-colors"
                    >
                      {h.symbol}
                    </Link>
                    {h.exchange ? (
                      <Badge variant="neutral" size="xs">
                        {h.exchange}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-content-muted">{h.name || h.sector}</p>
                </td>
                <td className="px-4 py-3.5 text-right text-xs tabular-nums">
                  <span className="font-semibold text-content-primary">
                    {Number(h.quantity).toLocaleString('en-US')}
                  </span>{' '}
                  <span
                    className={
                      Number(h.lockedQuantity) > 0 ? 'text-warn-text' : 'text-content-muted'
                    }
                  >
                    ({h.lockedQuantity})
                  </span>
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-content-secondary">
                  {formatMoneyDisplay(h.avgCost, 2)}
                </td>
                <td className="px-4 py-3.5 text-right font-medium text-content-primary tabular-nums">
                  {formatMoneyDisplay(h.lastPrice, 2)}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-content-secondary">
                  {formatMoneyDisplay(investedVal, 2)}
                </td>
                <td className="px-4 py-3.5 text-right font-bold text-content-primary tabular-nums">
                  {formatMoneyDisplay(h.marketValue, 2)}
                </td>
                <td className="px-4 py-3.5 text-right">
                  <PriceChange value={h.unrealizedPnl} percent={h.unrealizedPnlPct} size="xs" />
                </td>
                <td className="hidden sm:table-cell px-4 py-3.5 text-center">
                  <div className="flex justify-center">
                    <Sparkline data={trendData} width={65} height={18} />
                  </div>
                </td>
                <td className="hidden xl:table-cell px-4 py-3.5">
                  <PriceBadge source={h.priceSource} isStale={h.isStale} compact />
                </td>
                <td className="px-4 py-3.5 text-right">
                  <Link
                    to={`/stocks/${h.symbol}`}
                    className="royal-btn-secondary inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-content-primary"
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
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-content-primary text-glow-violet">
          Your <span className="text-royal-gradient">Portfolio</span>
        </h1>
        <p className="mt-1 text-xs text-content-muted">
          Track your simulated holdings, returns, and asset breakdown.
        </p>
      </div>

      <div className="flex items-center gap-2.5">
        <Link to="/market">
          <Button variant="secondary" size="sm" leftIcon={Compass}>
            Explore Markets
          </Button>
        </Link>
        <Link to="/terminal">
          <Button variant="primary" size="sm">
            Trade Terminal
          </Button>
        </Link>
      </div>
    </div>
  );
}

function PortfolioAllocationCard({ allocation }) {
  const slices = allocation?.slices || [];

  return (
    <Card className="h-full">
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center gap-2">
          <PieChart className="h-4 w-4 text-brand" aria-hidden="true" />
          <CardTitle as="h2" className="text-sm font-semibold text-content-primary">
            Asset Allocation
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="p-5 pt-3">
        <Suspense fallback={<SkeletonRows rows={3} label="Loading allocation chart" />}>
          <AllocationDonut slices={slices} />
        </Suspense>
      </CardContent>
    </Card>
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
    <Card className="h-full flex flex-col justify-between">
      <CardHeader className="py-3.5 px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-brand" aria-hidden="true" />
            <CardTitle as="h2" className="text-sm font-semibold text-content-primary">
              Sector Allocation
            </CardTitle>
          </div>
          <Badge variant="neutral" size="xs">
            {holdings.length} Holdings
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-5 pt-3 space-y-3 flex-1">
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
              <div className="h-2 w-full overflow-hidden rounded-full bg-app-subtle">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[var(--accent-dark)] to-[var(--accent-bright)] shadow-violet transition-all duration-300"
                  style={{ width: `${Math.min(100, sec.pct)}%` }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function PortfolioTransactionsSection({ transactions }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-content-primary">
            Recent Transaction History
          </h2>
        </div>
        <Link to="/history" className="text-xs font-semibold text-brand hover:underline">
          View full history
        </Link>
      </div>
      {transactions.length === 0 ? (
        <EmptyState
          title="No transactions yet"
          description="Your deposits, buys, and sells will appear here."
        />
      ) : (
        <div className="liquid-glass overflow-x-auto rounded-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] uppercase tracking-wider text-content-secondary">
              <tr>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Description</th>
                <th className="px-4 py-3 text-right font-semibold">Amount</th>
                <th className="px-4 py-3 text-right font-semibold">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-content-primary">
              {transactions.map((t) => {
                const isPos = Number(t.amount || 0) > 0;
                return (
                  <tr key={t._id} className="hover:bg-[var(--glass-bg-hover)] transition-colors">
                    <td className="px-4 py-3 text-content-muted whitespace-nowrap tabular-nums">
                      {formatTimestamp(t.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          t.type?.includes('BUY')
                            ? 'loss'
                            : t.type?.includes('SELL') || t.type?.includes('CREDIT')
                              ? 'gain'
                              : 'neutral'
                        }
                        size="xs"
                      >
                        {t.type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-content-secondary max-w-[260px] truncate">
                      {t.description || 'Account ledger entry'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums ${
                        isPos ? 'text-gain-text' : 'text-loss-text'
                      }`}
                    >
                      {formatSignedMoney(t.amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-content-primary tabular-nums">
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
        <h1 className="font-display text-3xl font-bold tracking-tight text-content-primary text-glow-violet">
          Your <span className="text-royal-gradient">Portfolio</span>
        </h1>
        <SkeletonRows rows={6} label="Loading portfolio" />
      </div>
    );
  }

  if (summaryQ.isError || holdingsQ.isError) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-content-primary text-glow-violet">
          Your <span className="text-royal-gradient">Portfolio</span>
        </h1>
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
        <Card className="col-span-12 xl:col-span-8 p-5 flex flex-col justify-between">
          <PortfolioValueChart
            performance={performance}
            fallbackValue={summary?.totalValue}
            range={perfRange}
            onRangeChange={setPerfRange}
            isLoading={performanceQ.isLoading}
          />
        </Card>

        <div className="col-span-12 xl:col-span-4">
          <PortfolioMetricsGrid summary={summary} />
        </div>

        <div className="col-span-12 lg:col-span-7">
          <PortfolioAllocationCard allocation={allocation} />
        </div>

        <div className="col-span-12 lg:col-span-5">
          <PortfolioSectorCard allocation={allocation} holdings={holdings} />
        </div>

        <Card className="col-span-12 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-content-primary">
              Holdings ({holdings.length})
            </h2>
            <PriceBadge
              source={summary?.isStale ? 'STALE' : 'SIMULATED'}
              asOf={summary?.asOf}
              isStale={summary?.isStale}
            />
          </div>
          <HoldingsTable holdings={holdings} onBrowseMarket={() => navigate('/market')} />
        </Card>

        <Card className="col-span-12 p-5">
          <PortfolioTransactionsSection transactions={transactions} />
        </Card>
      </div>
    </div>
  );
}

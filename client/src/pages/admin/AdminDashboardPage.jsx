import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Radio,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useGetAdminStatsQuery, useGetAdminSuspiciousQuery } from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';

function buildStatCards({ users = {}, orders = {}, provider = {} } = {}) {
  const userNums = { total: 0, active: 0, suspended: 0, newLast7d: 0, ...users };
  const orderNums = { executed: 0, open: 0, last24h: 0, ...orders };
  const providerName = provider.name || 'mock';
  const sessionLabel = provider.status?.session || 'SIMULATED';

  return [
    {
      label: 'Users (Total / Active)',
      value: `${userNums.total.toLocaleString('en-US')} / ${userNums.active.toLocaleString('en-US')}`,
      icon: Users,
      trend: `${userNums.suspended} suspended`,
    },
    {
      label: 'New Registrations (7d)',
      value: userNums.newLast7d.toLocaleString('en-US'),
      icon: Clock,
      trend: 'Past 7 days',
    },
    {
      label: 'Orders (Executed / Open)',
      value: `${orderNums.executed.toLocaleString('en-US')} / ${orderNums.open.toLocaleString('en-US')}`,
      icon: Activity,
      trend: `${orderNums.last24h} placed in 24h`,
    },
    {
      label: 'Market Provider',
      value: `${providerName.toUpperCase()} (${sessionLabel})`,
      icon: Radio,
      accent: true,
      trend: 'US Equities Simulator',
    },
  ];
}

function StatsKpiCards({ stats }) {
  const cards = buildStatCards(stats);
  return (
    <section aria-label="Platform statistics" className="col-span-12 bento-grid">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card
            key={card.label}
            className="col-span-12 sm:col-span-6 xl:col-span-3 p-5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-content-secondary">{card.label}</span>
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                  card.accent
                    ? 'border-brand-border bg-brand-surface text-brand'
                    : 'liquid-glass-subtle text-content-muted'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p
              className={`mt-2 text-xl font-bold tabular-nums ${
                card.accent ? 'text-brand' : 'text-content-primary'
              }`}
            >
              {card.value}
            </p>
            <p className="mt-1 text-[11px] text-content-muted font-medium">{card.trend}</p>
          </Card>
        );
      })}
    </section>
  );
}

export default function AdminDashboardPage() {
  const statsQ = useGetAdminStatsQuery();
  const suspQ = useGetAdminSuspiciousQuery();

  function handleRefresh() {
    statsQ.refetch();
    suspQ.refetch();
  }

  if (statsQ.isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-content-primary">Admin Overview</h1>
        <SkeletonRows rows={4} label="Loading admin stats" />
      </div>
    );
  }

  if (statsQ.isError) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-content-primary">Admin Overview</h1>
        <ErrorState message="Could not load platform statistics." onRetry={statsQ.refetch} />
      </div>
    );
  }

  const stats = statsQ.data?.data?.stats;
  const topSymbols = stats?.topSymbols || [];
  const flags = suspQ.data?.data?.flags || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-content-primary">
            Admin Overview
          </h1>
          <p className="mt-1 text-xs text-content-secondary">
            Platform metrics, top traded symbols, and suspicious activity alerts.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={RefreshCw}
          onClick={handleRefresh}
          className="self-start sm:self-auto"
        >
          Refresh
        </Button>
      </div>

      <div className="bento-grid">
        <StatsKpiCards stats={stats} />

        <Card className="col-span-12 lg:col-span-6 p-5">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-subtle">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-brand" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-content-primary">Most Traded Symbols</h2>
            </div>
            <span className="text-[11px] font-medium text-content-muted">By Order Count</span>
          </div>

          {topSymbols.length === 0 ? (
            <EmptyState
              title="No executed trades yet"
              description="Top symbols appear once traders execute paper orders."
            />
          ) : (
            <ul className="divide-y divide-border-subtle text-sm">
              {topSymbols.map((item, idx) => (
                <li
                  key={item.symbol}
                  className="flex items-center justify-between py-3 px-2 rounded-lg hover:bg-[var(--glass-bg-hover)] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full liquid-glass-subtle text-xs font-semibold text-content-muted tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="font-bold text-content-primary">{item.symbol}</span>
                  </div>
                  <span className="text-xs text-content-secondary tabular-nums">
                    <strong className="text-content-primary">{item.orderCount}</strong> orders ·{' '}
                    <strong className="text-content-primary">
                      {Number(item.totalShares || 0).toLocaleString('en-US')}
                    </strong>{' '}
                    shares
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="col-span-12 lg:col-span-6 p-5">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-subtle">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-warn" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-content-primary">
                Risk & Surveillance Alerts ({flags.length})
              </h2>
            </div>
            <Badge variant="warning" size="xs">
              Surveillance
            </Badge>
          </div>

          {flags.length === 0 ? (
            <div className="py-8 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-gain-surface text-gain-text mb-3">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-content-primary">No active alerts</p>
              <p className="text-xs text-content-muted mt-1">
                Recent activity is within configured risk thresholds.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border-subtle text-xs">
              {flags.map((f, idx) => (
                <li
                  key={`${f.rule}-${idx}`}
                  className="py-3 flex items-start gap-3 px-2 rounded-lg hover:bg-[var(--glass-bg-hover)] transition-colors"
                >
                  <AlertTriangle className="h-4 w-4 text-warn shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="font-semibold text-warn-text">{f.rule}</span>
                    <span className="text-content-secondary"> · User {f.userId}</span>
                    {f.symbol ? (
                      <span className="font-semibold text-content-primary"> · {f.symbol}</span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

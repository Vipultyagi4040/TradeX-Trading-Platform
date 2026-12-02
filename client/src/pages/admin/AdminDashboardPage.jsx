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
import {
  GlassButton,
  GlassPanel,
  MetricCard,
  PageHeader,
  StatusBadge,
} from '../../components/ui/index.js';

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
    <section aria-label="Platform statistics" className="col-span-12 bento-grid items-stretch">
      {cards.map((card) => (
        <MetricCard
          key={card.label}
          className="col-span-12 sm:col-span-6 xl:col-span-3"
          tone={card.accent ? 'teal' : 'default'}
          label={card.label}
          icon={card.icon}
          value={card.value}
          subtext={card.trend}
        />
      ))}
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
        <PageHeader
          title="Admin Overview"
          subtitle="Platform metrics, top traded symbols, and suspicious activity alerts."
        />
        <SkeletonRows rows={4} label="Loading admin stats" />
      </div>
    );
  }

  if (statsQ.isError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Admin Overview"
          subtitle="Platform metrics, top traded symbols, and suspicious activity alerts."
        />
        <ErrorState message="Could not load platform statistics." onRetry={statsQ.refetch} />
      </div>
    );
  }

  const stats = statsQ.data?.data?.stats;
  const topSymbols = stats?.topSymbols || [];
  const flags = suspQ.data?.data?.flags || [];

  return (
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Admin Overview"
        subtitle="Platform metrics, top traded symbols, and suspicious activity alerts."
        actions={
          <GlassButton
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={RefreshCw}
            onClick={handleRefresh}
          >
            Refresh
          </GlassButton>
        }
      />

      <div className="bento-grid">
        <StatsKpiCards stats={stats} />

        <GlassPanel
          className="col-span-12 lg:col-span-6"
          title={
            <span className="inline-flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
              <span>Most Traded Symbols</span>
            </span>
          }
          action={
            <span className="text-[11px] font-medium text-content-muted">By Order Count</span>
          }
        >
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
                  className="flex items-center justify-between py-3 px-2 rounded-lg hover:bg-[var(--gd-inner)] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="gd-list-icon !w-6 !h-6 !rounded-full text-xs font-semibold text-content-muted tabular-nums">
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
        </GlassPanel>

        <GlassPanel
          className="col-span-12 lg:col-span-6"
          title={
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[var(--gd-ochre)]" aria-hidden="true" />
              <span>Risk &amp; Surveillance Alerts ({flags.length})</span>
            </span>
          }
          action={
            <StatusBadge tone="ochre" showDot={false}>
              Surveillance
            </StatusBadge>
          }
        >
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
                  className="py-3 flex items-start gap-3 px-2 rounded-lg hover:bg-[var(--gd-inner)] transition-colors"
                >
                  <AlertTriangle
                    className="h-4 w-4 text-[var(--gd-ochre)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-semibold text-[var(--gd-ochre)]">{f.rule}</span>
                    <span className="text-content-secondary"> · User {f.userId}</span>
                    {f.symbol ? (
                      <span className="font-semibold text-content-primary"> · {f.symbol}</span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
      </div>
    </div>
  );
}

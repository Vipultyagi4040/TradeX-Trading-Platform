import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Box,
  BriefcaseBusiness,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Command,
  Download,
  Ellipsis,
  Eye,
  Filter,
  LayoutDashboard,
  ListChecks,
  Moon,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sun,
  TrendingUp,
  Triangle,
  TriangleAlert,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import '@fontsource-variable/manrope';
import './glassy-dashboard.css';

gsap.registerPlugin(useGSAP);

const STUDIO_PHOTO =
  'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=2000&q=80';

const DEFAULT_CREDIT = {
  label: 'Interior photo on Unsplash',
  href: 'https://unsplash.com/s/photos/minimalist-living-room',
};

const PERIODS = ['7 days', '30 days', '90 days'];

const ANALYTICS = {
  '7 days': {
    revenue: 11600,
    orders: 319,
    visitors: 2184,
    refunds: 14,
    automation: 304,
    subscribers: 1847,
    revenueChange: '+4.7%',
    orderChange: '+7.4%',
    visitorChange: '+5.2%',
    refundChange: '−8.0%',
    axis: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'],
    collected: [1.2, 1.5, 1.35, 1.9, 1.59, 1.72, 2.34],
    costs: [0.8, 0.92, 0.72, 0.85, 1.04, 1.01, 0.84],
    desktop: [58, 63, 61, 57, 59, 64, 60],
    devices: [54, 38, 8],
  },
  '30 days': {
    revenue: 47200,
    orders: 1328,
    visitors: 8344,
    refunds: 56,
    automation: 1284,
    subscribers: 1847,
    revenueChange: '+8.3%',
    orderChange: '+12.2%',
    visitorChange: '+9.0%',
    refundChange: '−3.4%',
    axis: ['Oct 19', 'Oct 24', 'Oct 29', 'Nov 3', 'Nov 8', 'Nov 13', 'Nov 17'],
    collected: [5.5, 6.4, 5.2, 7.6, 6.8, 7.1, 8.6],
    costs: [4.3, 4.85, 4.52, 4.2, 5.85, 5.15, 5.5],
    desktop: [66, 57, 64, 58, 60, 55, 61],
    devices: [56, 36, 8],
  },
  '90 days': {
    revenue: 126100,
    orders: 3728,
    visitors: 24132,
    refunds: 162,
    automation: 3562,
    subscribers: 1847,
    revenueChange: '+13.4%',
    orderChange: '+17.5%',
    visitorChange: '+11.6%',
    refundChange: '−5.2%',
    axis: ['Aug 20', 'Sep 4', 'Sep 19', 'Oct 4', 'Oct 19', 'Nov 3', 'Nov 17'],
    collected: [13.7, 16.2, 15.4, 16.8, 18.6, 20.4, 25],
    costs: [10.2, 11.2, 12.1, 11.16, 13.4, 13.1, 14.9],
    desktop: [64, 62, 59, 53, 56, 63, 57],
    devices: [58, 33, 9],
  },
};

const AUTOMATION_ACTIVITY = [
  { label: 'Tue', complete: 108, review: 10 },
  { label: 'Wed', complete: 176, review: 11 },
  { label: 'Thu', complete: 138, review: 14 },
  { label: 'Fri', complete: 213, review: 19 },
  { label: 'Sat', complete: 155, review: 12 },
  { label: 'Sun', complete: 161, review: 15 },
  { label: 'Mon', complete: 238, review: 14 },
];

const WORK_STATUSES = ['Needs review', 'Scheduled', 'Running', 'Exceptions'];

const INITIAL_WORK = [
  {
    id: 'OP-241',
    name: 'Refund approval',
    description: 'A refund exception is ready for the owner to review.',
    tool: 'Stripe',
    owner: 'Finance',
    status: 'Needs review',
    timestamp: '10:42',
  },
  {
    id: 'OP-238',
    name: 'Send cap review',
    description: 'Review the first batch size for the renewal campaign.',
    tool: 'HubSpot',
    owner: 'Marketing',
    status: 'Needs review',
    timestamp: '10:16',
  },
  {
    id: 'OP-235',
    name: 'Inventory check',
    description: 'Review 23 low-stock items for the next supplier order.',
    tool: 'Shopify',
    owner: 'Operations',
    status: 'Scheduled',
    timestamp: '15:00',
  },
  {
    id: 'OP-234',
    name: 'Executive summary',
    description: 'Compile revenue, customer support and campaign performance.',
    tool: 'Reports',
    owner: 'Analytics',
    status: 'Scheduled',
    timestamp: 'Fri 09:00',
  },
  {
    id: 'OP-232',
    name: 'Sync 142 orders',
    description: 'Update CRM and fulfillment records with validated orders.',
    tool: 'Shopify',
    owner: 'Operations',
    status: 'Running',
    timestamp: '09:52',
  },
  {
    id: 'OP-229',
    name: 'Lead enrichment',
    description: 'Match recent support requests to the sales pipeline.',
    tool: 'HubSpot',
    owner: 'Sales',
    status: 'Running',
    timestamp: '09:23',
  },
  {
    id: 'OP-227',
    name: 'Duplicate account',
    description: 'Two CRM entries share a billing address. Updates are on hold.',
    tool: 'Salesforce',
    owner: 'Operations',
    status: 'Exceptions',
    timestamp: '09:06',
  },
  {
    id: 'OP-223',
    name: 'Calendar access',
    description: 'The scheduling connector needs an owner to restore write access.',
    tool: 'Google',
    owner: 'Marketing',
    status: 'Exceptions',
    timestamp: '08:41',
  },
];

const RECENT_ACTIVITY = [
  {
    id: 'ACT-108',
    event: 'Order records validated',
    source: 'Shopify',
    status: 'Complete',
    time: '10:38',
  },
  {
    id: 'ACT-107',
    event: 'Refund sent to review',
    source: 'Stripe',
    status: 'Needs review',
    time: '10:24',
  },
  {
    id: 'ACT-106',
    event: 'Renewal sequence scheduled',
    source: 'HubSpot',
    status: 'Scheduled',
    time: '10:07',
  },
  {
    id: 'ACT-105',
    event: 'Support digest delivered',
    source: 'Reports',
    status: 'Complete',
    time: '09:51',
  },
  {
    id: 'ACT-104',
    event: 'Account match paused',
    source: 'Salesforce',
    status: 'Exceptions',
    time: '09:06',
  },
];

const DEVICE_LABELS = ['Desktop', 'Mobile', 'Tablet'];
const DEVICE_TONES = ['coral', 'ink', 'teal'];

const STATUS_STYLE = {
  'Needs review': { icon: <ListChecks />, tone: 'coral' },
  Scheduled: { icon: <Clock3 />, tone: 'ochre' },
  Running: { icon: <Zap />, tone: 'teal' },
  Exceptions: { icon: <TriangleAlert />, tone: 'ink' },
};

const VIEWS = [
  {
    id: 'command',
    label: 'Command Center',
    short: 'Command',
    icon: LayoutDashboard,
    description: 'Revenue, automations, and what needs your attention.',
    prompt: 'Show me what needs attention.',
  },
  {
    id: 'trends',
    label: 'Trends',
    short: 'Trends',
    icon: TrendingUp,
    description: 'Compare operating costs and revenue over time.',
    prompt: 'How is revenue trending this month?',
  },
  {
    id: 'metrics',
    label: 'Metrics',
    short: 'Metrics',
    icon: BarChart3,
    description: 'Track orders, traffic, and device performance.',
    prompt: 'Show me traffic by device.',
  },
  {
    id: 'operations',
    label: 'Premium Operations',
    short: 'Operations',
    icon: BriefcaseBusiness,
    description: 'Manage approvals, schedules, and exceptions across systems.',
    prompt: 'Which actions are waiting for review?',
  },
];

const ROUTE_ORDER = VIEWS.map((view) => view.id);

const numberFormatter = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
}).format;
const usdCompact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
}).format;

const FORMAT_COUNT = {
  number: (value) => numberFormatter.format(Math.round(value)),
  usd,
  compact: usdCompact,
  percent: (value) => `${value.toFixed(1)}%`,
};

function Counter({ value, format = 'number' }) {
  const formatter = FORMAT_COUNT[format] ?? FORMAT_COUNT.number;
  const text = formatter(value);
  return (
    <>
      <span data-gd-count={value} data-format={format} aria-hidden="true">
        {text}
      </span>
      <span className="gd-sr">{text}</span>
    </>
  );
}

function Legend({ entries }) {
  return (
    <div className="gd-legend">
      {entries.map(({ label, tone }) => (
        <span key={label}>
          <i data-tone={tone} aria-hidden="true" />
          {label}
        </span>
      ))}
    </div>
  );
}

function StackChart({ items, labels, tones, format, title }) {
  const [active, setActive] = useState(null);
  const max = Math.max(1, ...items.map((item) => item.lower + item.upper)) * 1.11;
  const selected = active === null ? undefined : items[active];

  return (
    <figure className="gd-stack" aria-label={title}>
      <div className="gd-stack-meta">
        <Legend entries={labels.map((label, index) => ({ label, tone: tones[index] }))} />
        {selected && (
          <span className="gd-chart-readout">
            {selected.label} · {format(selected.lower + selected.upper)}
          </span>
        )}
      </div>
      <div
        className="gd-stack-plot"
        style={{ '--gd-series-count': items.length }}
        onMouseLeave={() => setActive(null)}
      >
        {items.map((item, index) => (
          <button
            type="button"
            className="gd-stack-column"
            key={item.label}
            aria-label={`${item.label}: ${format(item.lower)} ${labels[0]}, ${format(item.upper)} ${labels[1]}`}
            aria-pressed={active === index}
            onFocus={() => setActive(index)}
            onBlur={() => setActive(null)}
            onMouseEnter={() => setActive(index)}
            onClick={() => setActive(index)}
          >
            <span className="gd-stack-track" aria-hidden="true">
              <span
                className="gd-stack-bar"
                style={{ height: `${((item.lower + item.upper) / max) * 100}%` }}
              >
                <i data-tone={tones[1]} style={{ flexGrow: item.upper }} />
                <i data-tone={tones[0]} style={{ flexGrow: item.lower }} />
              </span>
            </span>
            <span className="gd-stack-label" aria-hidden="true">
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </figure>
  );
}

function curve(points) {
  return points.reduce((path, [x, y], index) => {
    if (index === 0) return `M ${x} ${y}`;
    const [previousX, previousY] = points[index - 1];
    const midpoint = (x + previousX) / 2;
    return `${path} C ${midpoint} ${previousY}, ${midpoint} ${y}, ${x} ${y}`;
  }, '');
}

function RevenueChart({ labels, revenue, costs }) {
  const fillId = `revenue-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [active, setActive] = useState(null);
  const plotHeight = 204;
  const width = 600;
  const max = Math.ceil((Math.max(...revenue, ...costs) * 1.14) / 2.5) * 2.5;
  const toPoints = (values) =>
    values.map((value, index) => [
      (index * width) / Math.max(1, values.length - 1),
      plotHeight - (value / max) * plotHeight,
    ]);

  const revenuePoints = toPoints(revenue);
  const costPoints = toPoints(costs);
  const revenueLine = curve(revenuePoints);
  const last = ((revenuePoints.length - 1) * width) / Math.max(1, revenuePoints.length - 1);
  const point = active === null ? undefined : revenuePoints[active];
  const costPoint = active === null ? undefined : costPoints[active];
  const ticks = [max, max * 0.75, max * 0.5, max * 0.25, 0];

  return (
    <figure className="gd-revenue-chart" aria-label="Revenue and operating costs by date">
      <div className="gd-revenue-main">
        <div className="gd-chart-y" aria-hidden="true">
          {ticks.map((value) => (
            <span key={value}>{value === 0 ? '0' : `$${Number(value.toFixed(1))}k`}</span>
          ))}
        </div>
        <div className="gd-line-plot" onMouseLeave={() => setActive(null)}>
          <svg viewBox={`0 0 ${width} ${plotHeight}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient
                id={fillId}
                x1="0"
                x2="0"
                y1="0"
                y2="1"
                gradientUnits="objectBoundingBox"
              >
                <stop offset="0" stopColor="var(--gd-coral)" stopOpacity=".30" />
                <stop offset="1" stopColor="var(--gd-coral)" stopOpacity=".025" />
              </linearGradient>
            </defs>
            {ticks.map((tick, index) => (
              <line
                className="gd-grid-line"
                key={tick}
                x1="0"
                x2={width}
                y1={(plotHeight * index) / 4}
                y2={(plotHeight * index) / 4}
              />
            ))}
            <g className="gd-line-reveal">
              <path d={`${revenueLine} L ${last} ${plotHeight} H 0 Z`} fill={`url(#${fillId})`} />
              <path className="gd-chart-path" data-tone="coral" d={revenueLine} />
              <path className="gd-chart-path" data-tone="ink" d={curve(costPoints)} />
            </g>
            {point && costPoint && (
              <g>
                <line
                  className="gd-line-cursor"
                  x1={point[0]}
                  x2={point[0]}
                  y1="0"
                  y2={plotHeight}
                />
                <circle cx={point[0]} cy={point[1]} r="4" fill="var(--gd-coral)" />
                <circle cx={costPoint[0]} cy={costPoint[1]} r="4" fill="var(--gd-graph-ink)" />
              </g>
            )}
          </svg>
          <div className="gd-chart-zones">
            {labels.map((label, index) => (
              <button
                type="button"
                key={label}
                aria-label={`${label}, revenue ${usd(revenue[index] * 1000)}, operating costs ${usd(costs[index] * 1000)}`}
                aria-pressed={active === index}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                onMouseEnter={() => setActive(index)}
                onClick={() => setActive(index)}
              />
            ))}
          </div>
          {active !== null && (
            <div
              className="gd-line-tooltip"
              style={{ '--gd-tooltip-x': `${(active / (labels.length - 1)) * 100}%` }}
            >
              <strong>{labels[active]}</strong>
              <span>
                Revenue <b>{usd(revenue[active] * 1000)}</b>
              </span>
              <span>
                Costs <b>{usd(costs[active] * 1000)}</b>
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="gd-chart-axis" aria-hidden="true">
        {labels.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </figure>
  );
}

function DeviceChart({ mix, visitors }) {
  const maskId = `gd-ring-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [active, setActive] = useState(null);

  return (
    <div className="gd-device" aria-label="Visitors by device">
      <div className="gd-device-ring">
        <svg viewBox="0 0 124 124" aria-hidden="true">
          <defs>
            <mask id={maskId}>
              <circle
                className="gd-donut-draw"
                cx="62"
                cy="62"
                r="47"
                fill="none"
                stroke="white"
                strokeWidth="15"
                pathLength="100"
                strokeDasharray="100 0"
                transform="rotate(-90 62 62)"
              />
            </mask>
          </defs>
          <circle cx="62" cy="62" r="47" fill="none" stroke="var(--gd-track)" strokeWidth="14" />
          <g mask={`url(#${maskId})`} transform="rotate(-90 62 62)">
            {mix.map((ratio, index) => (
              <circle
                key={DEVICE_LABELS[index]}
                cx="62"
                cy="62"
                r="47"
                pathLength="100"
                fill="none"
                strokeWidth="14"
                data-tone={DEVICE_TONES[index]}
                className="gd-device-segment"
                data-muted={active !== null && index !== active}
                strokeDasharray={`${Math.max(0, ratio - 1.1)} 100`}
                strokeDashoffset={-mix.slice(0, index).reduce((sum, value) => sum + value, 0)}
              />
            ))}
          </g>
        </svg>
        <div className="gd-device-total">
          <strong>
            {active === null ? (
              <Counter value={visitors} />
            ) : (
              numberFormatter.format(Math.round((visitors * mix[active]) / 100))
            )}
          </strong>
          <span>{active === null ? 'Visitors' : DEVICE_LABELS[active]}</span>
        </div>
      </div>
      <div className="gd-device-list">
        {mix.map((ratio, index) => (
          <button
            type="button"
            key={DEVICE_LABELS[index]}
            aria-pressed={active === index}
            aria-label={`${DEVICE_LABELS[index]}, ${ratio}% of visitors`}
            onClick={() => setActive(active === index ? null : index)}
          >
            <span>
              <i data-tone={DEVICE_TONES[index]} aria-hidden="true" />
              {DEVICE_LABELS[index]}
            </span>
            <span className="gd-mix-track" aria-hidden="true">
              <i
                className="gd-fill"
                data-tone={DEVICE_TONES[index]}
                style={{ width: `${ratio}%` }}
              />
            </span>
            <strong>{ratio}%</strong>
          </button>
        ))}
      </div>
    </div>
  );
}

function Panel({ title, subtitle, action, className = '', children }) {
  return (
    <section className={`gd-panel ${className}`} data-gd-enter>
      <header className="gd-panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Metric({ title, icon, value, format, change, detail, tone }) {
  return (
    <article className="gd-metric" data-tone={tone} data-gd-enter>
      <div className="gd-metric-head">
        <span>{title}</span>
        <span className="gd-metric-icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <strong className="gd-metric-value">
        <Counter value={value} format={format} />
      </strong>
      <div className="gd-metric-caption">
        {change && (
          <span className="gd-delta" data-attention={tone === 'coral'}>
            {change.startsWith('−') ? (
              <ArrowDownRight aria-hidden="true" />
            ) : (
              <ArrowUpRight aria-hidden="true" />
            )}
            {change}
          </span>
        )}
        <span>{detail ?? 'vs prior period'}</span>
      </div>
    </article>
  );
}

function resolveBadgeTone(status) {
  if (status === 'Complete' || status === 'Running') return 'teal';
  if (status === 'Needs review' || status === 'Exceptions') return 'coral';
  return 'ink';
}

function Badge({ status }) {
  return (
    <span className="gd-status" data-state={resolveBadgeTone(status)}>
      <i aria-hidden="true" />
      {status}
    </span>
  );
}

function Activity() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All statuses');
  const normalizedQuery = query.trim().toLowerCase();
  const visibleRows = RECENT_ACTIVITY.filter(
    (item) =>
      [item.event, item.source, item.status].join(' ').toLowerCase().includes(normalizedQuery) &&
      (status === 'All statuses' || item.status === status),
  );

  return (
    <Panel
      title="Recent activity"
      className="gd-activity"
      action={
        <div className="gd-table-tools">
          <label className="gd-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              placeholder="Search activity"
              aria-label="Search activity"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="gd-filter">
            <Filter aria-hidden="true" />
            <select
              aria-label="Filter activity"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              {['All statuses', 'Complete', 'Needs review', 'Scheduled', 'Exceptions'].map(
                (item) => (
                  <option key={item}>{item}</option>
                ),
              )}
            </select>
          </label>
        </div>
      }
    >
      <div className="gd-table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Activity</th>
              <th scope="col">Source</th>
              <th scope="col">Status</th>
              <th scope="col">Time</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((item) => (
              <tr key={item.id}>
                <td>{item.event}</td>
                <td>{item.source}</td>
                <td>
                  <Badge status={item.status} />
                </td>
                <td>{item.time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visibleRows.length === 0 && (
        <p className="gd-empty" role="status">
          No matching activity.
        </p>
      )}
    </Panel>
  );
}

function CommandView({ period, open }) {
  const stats = ANALYTICS[period];
  const streams = [
    { label: 'Subscriptions', ratio: 0.686 },
    { label: 'Services', ratio: 0.208 },
    { label: 'Add-ons', ratio: 0.106 },
  ];
  const sources = streams.map(({ label, ratio }) => ({
    label,
    value: Math.round(stats.revenue * ratio),
  }));

  return (
    <div className="gd-command-grid">
      <Panel
        title="Total revenue"
        className="gd-balance"
        action={<span className="gd-unit">USD</span>}
      >
        <div className="gd-balance-number">
          <Counter value={stats.revenue} format="usd" />
        </div>
        <div className="gd-balance-change">
          <span className="gd-delta">
            <ArrowUpRight aria-hidden="true" />
            {stats.revenueChange}
          </span>
          <span>vs prior period</span>
        </div>
        <div className="gd-balance-actions">
          <button type="button" className="gd-primary" onClick={() => open('trends')}>
            View trends <ArrowUpRight aria-hidden="true" />
          </button>
          <button type="button" className="gd-secondary" onClick={() => open('metrics')}>
            View metrics <ArrowRight aria-hidden="true" />
          </button>
        </div>
        <div className="gd-streams" aria-label="Revenue sources">
          {sources.map((item) => (
            <div key={item.label}>
              <span>{item.label}</span>
              <strong>{usd(item.value)}</strong>
            </div>
          ))}
        </div>
      </Panel>
      <div className="gd-summary">
        <Metric
          title="Automations run"
          icon={<Zap />}
          value={stats.automation}
          change="+9.6%"
          tone="teal"
        />
        <Metric
          title="Subscribers"
          icon={<Users />}
          value={stats.subscribers}
          change="+124"
          detail="this month"
        />
        <Metric
          title="Churn rate"
          icon={<ArrowDownRight />}
          value={4.2}
          format="percent"
          change="+0.6%"
          tone="coral"
        />
        <Metric title="Open tickets" icon={<ListChecks />} value={12} detail="9 resolved today" />
      </div>
      <Panel
        title="Automation activity"
        subtitle="Completed and sent to review · last 7 days"
        className="gd-command-chart"
      >
        <StackChart
          items={AUTOMATION_ACTIVITY.map((item) => ({
            label: item.label,
            lower: item.complete,
            upper: item.review,
          }))}
          labels={['Complete', 'Review']}
          tones={['ink', 'teal']}
          format={numberFormatter.format}
          title="Automation runs by day"
        />
      </Panel>
      <div className="gd-command-side">
        <Panel title="Automation capacity" className="gd-capacity">
          <div
            className="gd-capacity-track"
            role="meter"
            aria-label="Monthly automation capacity"
            aria-valuenow={1284}
            aria-valuemin={0}
            aria-valuemax={2200}
          >
            <span className="gd-fill" style={{ width: `${(1284 / 2200) * 100}%` }} />
          </div>
          <div className="gd-capacity-label">
            <span>
              <strong>1,284</strong> used
            </span>
            <span>2,200 monthly runs</span>
          </div>
        </Panel>
        <Panel title="Approvals" subtitle="Decisions that need an owner" className="gd-approvals">
          <div className="gd-approval-content">
            <span className="gd-list-icon">
              <ShieldCheck aria-hidden="true" />
            </span>
            <div>
              <strong>Owner review</strong>
              <small>Refunds and renewal campaigns</small>
            </div>
            <button
              type="button"
              className="gd-icon-button"
              aria-label="Open Premium Operations"
              onClick={() => open('operations')}
            >
              <ArrowUpRight aria-hidden="true" />
            </button>
          </div>
        </Panel>
      </div>
      <Activity />
    </div>
  );
}

function AnalyticsMetrics({ period, trend }) {
  const stats = ANALYTICS[period];
  const costTotal = Math.round(stats.costs.reduce((total, cost) => total + cost, 0) * 1000);
  const margin = ((stats.revenue - costTotal) / stats.revenue) * 100;

  return (
    <div className="gd-metric-grid">
      <Metric
        title="Revenue"
        icon={<CircleDollarSign />}
        value={stats.revenue}
        format="compact"
        change={stats.revenueChange}
        tone="teal"
      />
      {trend ? (
        <>
          <Metric
            title="Operating costs"
            icon={<ArrowDownRight />}
            value={costTotal}
            format="compact"
            detail="in this period"
          />
          <Metric
            title="Net revenue"
            icon={<Box />}
            value={stats.revenue - costTotal}
            format="compact"
            detail="after operating costs"
          />
          <Metric
            title="Operating margin"
            icon={<CircleDollarSign />}
            value={margin}
            format="percent"
            detail="of revenue"
          />
        </>
      ) : (
        <>
          <Metric
            title="Orders"
            icon={<ShoppingBag />}
            value={stats.orders}
            change={stats.orderChange}
          />
          <Metric
            title="Visitors"
            icon={<Eye />}
            value={stats.visitors}
            change={stats.visitorChange}
          />
          <Metric
            title="Refunds"
            icon={<ArrowDownRight />}
            value={stats.refunds}
            change={stats.refundChange}
          />
        </>
      )}
    </div>
  );
}

function AnalyticsView({ period, type, download }) {
  const stats = ANALYTICS[period];
  const trend = type === 'trends';

  return (
    <div className="gd-analytics">
      <AnalyticsMetrics period={period} trend={trend} />
      <div className="gd-analytics-grid">
        <Panel
          title={trend ? 'Revenue vs operating costs' : 'Revenue by device'}
          subtitle={
            trend
              ? 'Compare revenue and costs across the selected period'
              : 'Desktop and mobile revenue across the selected period'
          }
          action={
            trend && (
              <Legend
                entries={[
                  { label: 'Revenue', tone: 'coral' },
                  { label: 'Costs', tone: 'ink' },
                ]}
              />
            )
          }
        >
          {trend ? (
            <RevenueChart labels={stats.axis} revenue={stats.collected} costs={stats.costs} />
          ) : (
            <StackChart
              title="Revenue by device and date"
              labels={['Desktop', 'Mobile']}
              tones={['ink', 'coral']}
              format={usd}
              items={stats.axis.map((label, index) => {
                const sum = stats.collected[index] * 1000;
                const lower = Math.round((sum * stats.desktop[index]) / 100);
                return { label, lower, upper: sum - lower };
              })}
            />
          )}
        </Panel>
        <Panel title="Traffic by device" className="gd-device-panel">
          <DeviceChart mix={stats.devices} visitors={stats.visitors} />
        </Panel>
      </div>
      {trend ? (
        <Panel title="Reporting snapshot" className="gd-statement">
          <div className="gd-approval-content">
            <span className="gd-list-icon">
              <Clock3 aria-hidden="true" />
            </span>
            <div>
              <strong>Revenue and operating costs</strong>
              <small>
                {period} · {stats.axis[0]} to {stats.axis.at(-1)}
              </small>
            </div>
            <button
              type="button"
              className="gd-icon-button"
              aria-label="Download revenue and expense CSV"
              onClick={download}
            >
              <Download aria-hidden="true" />
            </button>
          </div>
        </Panel>
      ) : (
        <Activity />
      )}
    </div>
  );
}

function OperationsView({ work, inspect }) {
  const [filter, setFilter] = useState('All lanes');
  const review = work.filter((item) => item.status === 'Needs review').length;
  const tools = new Set(work.map((item) => item.tool)).size;
  const lanes = filter === 'All lanes' ? WORK_STATUSES : [filter];

  return (
    <div className="gd-analytics">
      <div className="gd-metric-grid">
        <Metric
          title="Revenue at work"
          icon={<CircleDollarSign />}
          value={126100}
          format="compact"
          detail="last 90 days"
          tone="teal"
        />
        <Metric
          title="Active work items"
          icon={<Zap />}
          value={work.length}
          detail="in the operations queue"
        />
        <Metric
          title="Needs approval"
          icon={<ListChecks />}
          value={review}
          detail="waiting for an owner"
        />
        <Metric
          title="Connected systems"
          icon={<ShieldCheck />}
          value={tools}
          detail="represented in the queue"
        />
      </div>
      <Panel
        title="Active work board"
        subtitle="Track queued actions, approvals, and connector exceptions."
        className="gd-board"
        action={
          <label className="gd-filter">
            <Filter aria-hidden="true" />
            <select
              aria-label="Filter operations lanes"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              {['All lanes', ...WORK_STATUSES].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
        }
      >
        <div className="gd-lanes" data-filtered={filter !== 'All lanes'}>
          {lanes.map((lane) => {
            const items = work.filter((item) => item.status === lane);
            return (
              <section className="gd-lane" key={lane} aria-label={lane}>
                <header>
                  <i data-tone={STATUS_STYLE[lane].tone} aria-hidden="true">
                    {STATUS_STYLE[lane].icon}
                  </i>
                  <h3>{lane}</h3>
                  <span>{items.length}</span>
                </header>
                {items.map((item) => (
                  <button
                    className="gd-work-item"
                    type="button"
                    onClick={() => inspect(item)}
                    key={item.id}
                  >
                    <span className="gd-work-titlerow">
                      <strong>{item.name}</strong>
                      <Ellipsis aria-hidden="true" />
                    </span>
                    <span className="gd-work-detail">{item.description}</span>
                    <span className="gd-work-meta">
                      <span>{item.tool}</span>
                      <span>{item.timestamp}</span>
                    </span>
                  </button>
                ))}
                {items.length === 0 && <p className="gd-empty">Queue clear.</p>}
              </section>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}

function useNavigationReducedMotion(motionEnabled) {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    media.addEventListener?.('change', update);
    update();
    return () => media.removeEventListener?.('change', update);
  }, []);

  return reduced || !motionEnabled;
}

function routeFromHash() {
  if (typeof window === 'undefined') return 'command';
  const id = window.location.hash.slice(1);
  return ROUTE_ORDER.find((view) => view === id) ?? 'command';
}

function saveCsv(filename, rows) {
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function Dock({ active, side = false, select }) {
  const navRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    const container = navRef.current;
    const indicator = markerRef.current;
    if (!container || !indicator) return undefined;

    const adjust = () => {
      const current = container.querySelector('[aria-current="page"]');
      if (!current) return;
      indicator.style.width = `${current.offsetWidth}px`;
      indicator.style.height = `${current.offsetHeight}px`;
      indicator.style.transform = `translate(${current.offsetLeft}px, ${current.offsetTop}px)`;
      indicator.dataset.ready = 'true';
    };

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(adjust) : undefined;
    if (observer) {
      observer.observe(container);
      container.querySelectorAll('a').forEach((link) => observer.observe(link));
    }
    adjust();
    return () => observer?.disconnect();
  }, [active]);

  const onSelect = (event, id) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    select(id);
  };

  return (
    <nav
      ref={navRef}
      className={side ? 'gd-dock gd-dock-side' : 'gd-dock gd-dock-bottom'}
      aria-label={side ? 'Workspace shortcuts' : 'Workspace views'}
    >
      <span ref={markerRef} className="gd-dock-indicator" aria-hidden="true" />
      {VIEWS.map(({ id, label, short, icon: Icon }) => (
        <a
          href={`#${id}`}
          key={id}
          aria-label={label}
          aria-current={active === id ? 'page' : undefined}
          onClick={(event) => onSelect(event, id)}
        >
          <Icon aria-hidden="true" />
          <span className="gd-dock-text" aria-hidden="true">
            {label}
          </span>
          <span className="gd-dock-short" aria-hidden="true">
            {short}
          </span>
          {side && (
            <span className="gd-dock-tip" aria-hidden="true">
              {label}
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}

function Dialog({ title, children, close }) {
  const ref = useRef(null);
  const label = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    dialog.querySelector('input')?.focus();

    const onBackdropClick = (event) => {
      if (event.target !== dialog) return;
      if (typeof dialog.close === 'function') dialog.close();
      else close();
    };
    dialog.addEventListener('click', onBackdropClick);
    return () => dialog.removeEventListener('click', onBackdropClick);
  }, [close]);

  const handleCloseClick = () => {
    if (typeof ref.current?.close === 'function') ref.current.close();
    else close();
  };

  return (
    <dialog className="gd-dialog" ref={ref} aria-labelledby={label} onClose={close}>
      <section className="gd-dialog-inner">
        <header>
          <h2 id={label}>{title}</h2>
          <button
            type="button"
            className="gd-icon-button"
            aria-label="Close dialog"
            onClick={handleCloseClick}
          >
            <X aria-hidden="true" />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}

function QuickActions({ workspaceName, select, close }) {
  const [query, setQuery] = useState('');
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const results = VIEWS.filter((view) =>
    terms.every((term) =>
      `${view.label} ${view.description} ${view.prompt}`.toLowerCase().includes(term),
    ),
  );

  return (
    <Dialog title={`Search ${workspaceName}`} close={close}>
      <label className="gd-search gd-command-input">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label="Find a dashboard view"
          placeholder="Find a view or report"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="gd-quick-list">
        {results.map(({ label, id, description, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              close();
              select(id);
            }}
          >
            <Icon aria-hidden="true" />
            <div>
              <strong>{label}</strong>
              <small>{description}</small>
            </div>
            <ChevronRight aria-hidden="true" />
          </button>
        ))}
        {results.length === 0 && (
          <p className="gd-empty" role="status">
            No matching views.
          </p>
        )}
      </div>
    </Dialog>
  );
}

function GlassyHeader({
  workspaceName,
  currentPrompt,
  viewKey,
  theme,
  onToggleTheme,
  onOpenSearch,
  onOpenNotifications,
  hasUnreadNotices,
}) {
  return (
    <header className="gd-top">
      <div className="gd-brand">
        <span className="gd-logo" aria-hidden="true">
          <Triangle aria-hidden="true" />
        </span>
        <div>
          <strong>{workspaceName}</strong>
          <small>Workspace</small>
        </div>
      </div>
      <button
        type="button"
        className="gd-ask"
        aria-label={`Search ${workspaceName} views`}
        onClick={onOpenSearch}
      >
        <span className="gd-orb" aria-hidden="true" />
        <span className="gd-prompt" key={viewKey}>
          {currentPrompt}
        </span>
        <Search aria-hidden="true" className="gd-ask-search" />
      </button>
      <div className="gd-top-actions">
        <button
          title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          type="button"
          className="gd-icon-button"
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          onClick={onToggleTheme}
        >
          {theme === 'light' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="gd-icon-button gd-notices"
          aria-label="Notifications"
          onClick={onOpenNotifications}
        >
          <Bell aria-hidden="true" />
          {hasUnreadNotices && <i aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}

function GlassyModals({
  modal,
  workspaceName,
  work,
  reviewCount,
  selectView,
  inspect,
  close,
  onMarkReviewed,
}) {
  const workItem =
    typeof modal === 'object' && modal ? work.find((item) => item.id === modal.itemId) : undefined;

  if (modal === 'search') {
    return <QuickActions workspaceName={workspaceName} select={selectView} close={close} />;
  }

  if (modal === 'notifications') {
    return (
      <Dialog title="Notifications" close={close}>
        <div className="gd-quick-list">
          {work
            .filter((item) => item.status === 'Needs review')
            .map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  selectView('operations');
                  inspect(item);
                }}
              >
                <Bell aria-hidden="true" />
                <div>
                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </div>
                <ArrowRight aria-hidden="true" />
              </button>
            ))}
          {reviewCount === 0 && <p className="gd-empty">You’re all caught up.</p>}
        </div>
      </Dialog>
    );
  }

  if (!workItem) return null;

  return (
    <Dialog key={workItem.id} title={workItem.name} close={close}>
      <Badge status={workItem.status} />
      <p className="gd-work-dialog-description">{workItem.description}</p>
      <dl className="gd-work-facts">
        <div>
          <dt>System</dt>
          <dd>{workItem.tool}</dd>
        </div>
        <div>
          <dt>Owner</dt>
          <dd>{workItem.owner}</dd>
        </div>
        <div>
          <dt>Reference</dt>
          <dd>{workItem.id}</dd>
        </div>
      </dl>
      {workItem.status === 'Needs review' && (
        <button
          type="button"
          className="gd-primary gd-work-review-btn"
          onClick={() => onMarkReviewed(workItem.id)}
        >
          Mark reviewed <Command aria-hidden="true" />
        </button>
      )}
    </Dialog>
  );
}

function runEnterAnimation(layer, reduced) {
  if (!layer) return;
  const counts = layer.querySelectorAll('[data-gd-count]');
  gsap.set(layer, { clearProps: 'opacity,filter' });

  if (reduced) {
    counts.forEach((el) => {
      const formatter = FORMAT_COUNT[el.dataset.format] ?? FORMAT_COUNT.number;
      el.textContent = formatter(Number(el.dataset.gdCount));
    });
    return;
  }

  const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
  timeline.fromTo(
    layer,
    { opacity: 0.55, filter: 'blur(5px)' },
    { opacity: 1, filter: 'blur(0px)', clearProps: 'opacity,filter', duration: 0.32 },
    0,
  );
  timeline.from(
    '[data-gd-enter]',
    { y: 18, opacity: 0, stagger: 0.045, duration: 0.5, clearProps: 'transform,opacity' },
    0.035,
  );

  const bars = layer.querySelectorAll('.gd-stack-bar');
  const line = layer.querySelector('.gd-line-reveal');
  const ring = layer.querySelector('.gd-donut-draw');
  const meters = layer.querySelectorAll('.gd-fill');

  if (bars.length) {
    timeline.from(
      bars,
      { scaleY: 0, stagger: 0.034, duration: 0.46, clearProps: 'transform' },
      0.17,
    );
  }
  if (line) {
    timeline.fromTo(
      line,
      { clipPath: 'inset(0 100% 0 0)' },
      { clipPath: 'inset(0 0% 0 0)', duration: 0.74, clearProps: 'clipPath' },
      0.14,
    );
  }
  if (ring) {
    timeline.fromTo(
      ring,
      { attr: { 'stroke-dasharray': '0 100' } },
      { attr: { 'stroke-dasharray': '100 0' }, duration: 0.76 },
      0.16,
    );
  }
  if (meters.length) {
    timeline.from(
      meters,
      { scaleX: 0, duration: 0.58, stagger: 0.045, clearProps: 'transform' },
      0.18,
    );
  }

  counts.forEach((el, index) => {
    const value = Number(el.dataset.gdCount);
    const formatter = FORMAT_COUNT[el.dataset.format] ?? FORMAT_COUNT.number;
    const counter = { value: 0 };
    timeline.to(
      counter,
      {
        value,
        duration: 0.75,
        onUpdate: () => {
          el.textContent = formatter(counter.value);
        },
      },
      0.09 + index * 0.02,
    );
  });
}

function resolveBackgroundCredit(backgroundCredit, backgroundImage) {
  if (backgroundCredit !== undefined) return backgroundCredit;
  return backgroundImage === STUDIO_PHOTO ? DEFAULT_CREDIT : undefined;
}

function downloadTrendsCsv(period) {
  const stats = ANALYTICS[period];
  saveCsv(`atlas-trends-${period.replace(' ', '-')}.csv`, [
    ['Period ending', 'Revenue (USD)', 'Operating costs (USD)'],
    ...stats.axis.map((label, index) => [
      label,
      Math.round(stats.collected[index] * 1000),
      Math.round(stats.costs[index] * 1000),
    ]),
  ]);
}

function downloadOperationsCsv(work) {
  saveCsv('atlas-operations.csv', [
    ['ID', 'Workflow', 'System', 'Owner', 'Status', 'Time'],
    ...work.map((item) => [item.id, item.name, item.tool, item.owner, item.status, item.timestamp]),
  ]);
}

function GlassyStage({
  current,
  view,
  active,
  period,
  onSelectPeriod,
  work,
  onSelectView,
  onInspectWork,
  onExportTrends,
  onExportOperations,
  scrollAreaRef,
  contentRef,
}) {
  return (
    <div className="gd-stage-wrap">
      <Dock active={active} side select={onSelectView} />
      <main className="gd-stage">
        <div className="gd-stage-scroll" ref={scrollAreaRef}>
          <header className="gd-view-head">
            <div>
              <h1>{current.label}</h1>
              <p>{current.description}</p>
            </div>
            <div className="gd-view-actions">
              {view !== 'operations' && (
                <div className="gd-period" role="group" aria-label="Reporting period">
                  {PERIODS.map((item) => (
                    <button
                      type="button"
                      key={item}
                      aria-pressed={item === period}
                      onClick={() => onSelectPeriod(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}
              {(view === 'operations' || view === 'trends') && (
                <button
                  type="button"
                  className="gd-primary gd-export"
                  onClick={view === 'operations' ? onExportOperations : onExportTrends}
                >
                  <ArrowDownToLine aria-hidden="true" />
                  Export CSV
                </button>
              )}
            </div>
          </header>
          <div className="gd-content" ref={contentRef} key={view} data-view={view}>
            {view === 'command' && <CommandView period={period} open={onSelectView} />}
            {(view === 'trends' || view === 'metrics') && (
              <AnalyticsView period={period} type={view} download={onExportTrends} />
            )}
            {view === 'operations' && <OperationsView work={work} inspect={onInspectWork} />}
          </div>
        </div>
      </main>
      <Dock active={active} select={onSelectView} />
    </div>
  );
}

function useGlassyNavigation({
  rootRef,
  scrollAreaRef,
  contentRef,
  view,
  setView,
  setActive,
  reduced,
}) {
  const pendingRef = useRef(view);
  const exitRef = useRef(null);
  const { contextSafe } = useGSAP({ scope: rootRef });

  const changeView = contextSafe((next) => {
    if (pendingRef.current === next) return;
    pendingRef.current = next;
    setActive(next);
    exitRef.current?.kill();

    if (reduced || !contentRef.current) {
      setView(next);
      return;
    }

    if (next === view) {
      exitRef.current = gsap.to(contentRef.current, {
        opacity: 1,
        filter: 'blur(0px)',
        duration: 0.18,
        clearProps: 'opacity,filter',
      });
      return;
    }

    exitRef.current = gsap.to(contentRef.current, {
      opacity: 0,
      filter: 'blur(8px)',
      duration: 0.14,
      ease: 'power1.in',
      onComplete: () => setView(next),
    });
  });

  useEffect(() => {
    const restore = () => changeView(routeFromHash());
    window.addEventListener('popstate', restore);
    window.addEventListener('hashchange', restore);
    return () => {
      window.removeEventListener('popstate', restore);
      window.removeEventListener('hashchange', restore);
    };
  }, [changeView]);

  useEffect(() => {
    scrollAreaRef.current?.scrollTo?.({ top: 0 });
    const rect = rootRef.current?.getBoundingClientRect?.();
    if (rect && rect.top < -20) {
      rootRef.current.scrollIntoView?.({ block: 'start' });
    }
  }, [rootRef, scrollAreaRef, view]);

  return (next) => {
    if (window.location.hash !== `#${next}`) {
      window.history.pushState(null, '', `#${next}`);
    }
    changeView(next);
  };
}

/**
 * Spatial frosted-glass analytics workspace with four views, sample metrics, and CSV export.
 */
export function GlassyDashboard({
  backgroundImage = STUDIO_PHOTO,
  backgroundCredit,
  workspaceName = 'ATLAS',
  panelFrost = 12,
  initialTheme = 'light',
} = {}) {
  const resolvedCredit = resolveBackgroundCredit(backgroundCredit, backgroundImage);
  const [view, setView] = useState(routeFromHash);
  const [active, setActive] = useState(view);
  const [period, setPeriod] = useState('30 days');
  const [theme, setTheme] = useState(initialTheme);
  const [modal, setModal] = useState(null);
  const [work, setWork] = useState(INITIAL_WORK);
  const [readNotices, setReadNotices] = useState(false);

  const rootRef = useRef(null);
  const bgImgRef = useRef(null);
  const scrollAreaRef = useRef(null);
  const contentRef = useRef(null);
  const reduced = useNavigationReducedMotion(true);

  useEffect(() => {
    setTheme(initialTheme);
  }, [initialTheme]);

  useEffect(() => {
    bgImgRef.current?.setAttribute('fetchpriority', 'high');
  }, []);

  const selectView = useGlassyNavigation({
    rootRef,
    scrollAreaRef,
    contentRef,
    view,
    setView,
    setActive,
    reduced,
  });

  useGSAP(
    () => {
      runEnterAnimation(contentRef.current, reduced);
    },
    { scope: contentRef, dependencies: [view, period, reduced], revertOnUpdate: true },
  );

  const current = VIEWS.find((item) => item.id === view) ?? VIEWS[0];
  const reviewCount = work.filter((item) => item.status === 'Needs review').length;

  return (
    <div
      className="gd-app"
      data-theme={theme}
      ref={rootRef}
      style={{ '--gd-panel-frost': `${Math.max(0, Math.min(36, panelFrost))}px` }}
    >
      <img
        ref={bgImgRef}
        className="gd-background"
        src={backgroundImage}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
      />
      <div className="gd-surround">
        <GlassyHeader
          workspaceName={workspaceName}
          currentPrompt={current.prompt}
          viewKey={view}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          onOpenSearch={() => setModal('search')}
          onOpenNotifications={() => {
            setReadNotices(true);
            setModal('notifications');
          }}
          hasUnreadNotices={!readNotices && reviewCount > 0}
        />

        <GlassyStage
          current={current}
          view={view}
          active={active}
          period={period}
          onSelectPeriod={setPeriod}
          work={work}
          onSelectView={selectView}
          onInspectWork={(item) => setModal({ itemId: item.id })}
          onExportTrends={() => downloadTrendsCsv(period)}
          onExportOperations={() => downloadOperationsCsv(work)}
          scrollAreaRef={scrollAreaRef}
          contentRef={contentRef}
        />

        <footer className="gd-footer">
          <span>Sample workspace</span>
          {resolvedCredit && (
            <a href={resolvedCredit.href} target="_blank" rel="noreferrer">
              {resolvedCredit.label}
              <ArrowUpRight aria-hidden="true" />
            </a>
          )}
        </footer>
      </div>

      <GlassyModals
        modal={modal}
        workspaceName={workspaceName}
        work={work}
        reviewCount={reviewCount}
        selectView={selectView}
        inspect={(item) => setModal({ itemId: item.id })}
        close={() => setModal(null)}
        onMarkReviewed={(itemId) => {
          setWork((items) =>
            items.map((item) => (item.id === itemId ? { ...item, status: 'Scheduled' } : item)),
          );
          setModal(null);
        }}
      />
    </div>
  );
}

export default GlassyDashboard;

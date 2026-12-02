import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  DollarSign,
  Layers,
  ShieldCheck,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
import { GlassyAuthShell } from '../../components/layout/GlassyShell.jsx';
import { GlassPanel, MetricCard, StatusBadge } from '../../components/ui/index.js';

const SIMULATED_TICKERS = [
  { symbol: 'AAPL', price: '192.50', change: '+1.32%', up: true },
  { symbol: 'MSFT', price: '418.20', change: '+0.77%', up: true },
  { symbol: 'NVDA', price: '132.60', change: '+2.48%', up: true },
  { symbol: 'GOOGL', price: '175.40', change: '-0.45%', up: false },
  { symbol: 'JPM', price: '224.80', change: '+1.26%', up: true },
];

const HERO_METRICS = [
  {
    label: 'Starting Cash',
    value: '$100,000',
    detail: 'Virtual USD paper ledger',
    icon: DollarSign,
    tone: 'teal',
  },
  {
    label: 'Market Quotes',
    value: 'Simulated',
    detail: 'Honest feed timestamps',
    icon: Activity,
  },
  {
    label: 'Order Types',
    value: 'MKT · LMT',
    detail: 'Day and GTC time-in-force',
    icon: Layers,
  },
  {
    label: 'Commission',
    value: '$0.00',
    detail: 'Educational simulation',
    icon: ShieldCheck,
  },
];

export default function LandingPage() {
  return (
    <GlassyAuthShell
      subtitle="Paper Trading Platform"
      topBanner={<DisclaimerBanner />}
      headerActions={
        <div className="flex items-center gap-2">
          <Link to="/login" className="gd-secondary">
            Sign in
          </Link>
          <Link to="/register" className="gd-primary hidden sm:inline-flex">
            Create free account
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        <section
          aria-label="Simulated US equity sample prices"
          className="gd-panel-subtle overflow-x-auto px-4 py-2.5"
        >
          <div className="flex min-w-max items-center gap-6 whitespace-nowrap text-xs tabular-nums">
            <StatusBadge status="SIMULATED" tone="ochre">
              Sample Simulated Prices (USD)
            </StatusBadge>
            {SIMULATED_TICKERS.map((ticker) => (
              <Link
                key={ticker.symbol}
                to="/login"
                className="flex items-center gap-2 hover:opacity-80"
              >
                <span className="font-extrabold text-content-primary">{ticker.symbol}</span>
                <span className="text-content-secondary">${ticker.price}</span>
                <span
                  className={`text-[11px] font-bold ${
                    ticker.up ? 'text-gain-text' : 'text-loss-text'
                  }`}
                >
                  <span className={ticker.up ? 'text-gain' : 'text-loss'} aria-hidden="true">
                    {ticker.up ? '▲' : '▼'}
                  </span>{' '}
                  {ticker.change}
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-label="Hero overview" className="grid gap-4 lg:grid-cols-12">
          <GlassPanel className="flex flex-col justify-between p-6 sm:p-9 lg:col-span-7">
            <div>
              <StatusBadge status="ACTIVE">
                US Equities Simulator · $100,000 Virtual Cash
              </StatusBadge>
              <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-content-primary sm:text-5xl sm:leading-tight">
                TradeX — Paper trading built for everyday practice.
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-content-secondary sm:text-base">
                Practice buying and selling US stocks with virtual cash, interactive candlestick
                charts, market and limit orders, and a full transaction ledger.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/register" className="gd-primary">
                <span>Open paper account</span>
                <ArrowRight aria-hidden="true" />
              </Link>
              <Link to="/login" className="gd-secondary">
                <Terminal aria-hidden="true" />
                <span>Sign in</span>
              </Link>
            </div>
          </GlassPanel>

          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            {HERO_METRICS.map((item) => (
              <MetricCard
                key={item.label}
                label={item.label}
                value={item.value}
                detail={item.detail}
                icon={item.icon}
                tone={item.tone}
              />
            ))}
          </div>
        </section>

        <section aria-label="Platform features" className="grid gap-4 md:grid-cols-3">
          <GlassPanel title="Market & Limit Orders" subtitle="Execution workflows">
            <div className="flex items-start gap-3">
              <span className="gd-list-icon text-brand" aria-hidden="true">
                <Activity />
              </span>
              <p className="text-xs leading-relaxed text-content-secondary">
                Practice Day and GTC limit orders with clear cash reservations, share locks, and
                fill history.
              </p>
            </div>
          </GlassPanel>

          <GlassPanel title="Portfolio & P/L Tracking" subtitle="Cost basis & allocation">
            <div className="flex items-start gap-3">
              <span className="gd-list-icon text-gain-text" aria-hidden="true">
                <TrendingUp />
              </span>
              <p className="text-xs leading-relaxed text-content-secondary">
                Track average cost basis, unrealized and realized P/L, sector weights, and cash
                ledger balances in USD.
              </p>
            </div>
          </GlassPanel>

          <GlassPanel title="Honest Feed Labels" subtitle="Transparent simulation">
            <div className="flex items-start gap-3">
              <span className="gd-list-icon text-warn-text" aria-hidden="true">
                <ShieldCheck />
              </span>
              <p className="text-xs leading-relaxed text-content-secondary">
                Every quote displays whether prices are simulated or delayed along with an as-of
                timestamp.
              </p>
            </div>
          </GlassPanel>
        </section>

        <GlassPanel
          aria-label="Paper trading account overview"
          className="p-6 sm:p-8"
          title="Zero Risk Simulation"
          subtitle="Learn order workflows without risking real money"
          action={
            <Link to="/register" className="gd-primary">
              Get Started
              <ArrowRight aria-hidden="true" />
            </Link>
          }
        >
          <p className="max-w-2xl text-xs leading-relaxed text-content-secondary">
            Start with $100,000 in virtual USD cash, manage active device sessions, and export your
            ledger and executed trades to CSV anytime.
          </p>
        </GlassPanel>
      </div>
    </GlassyAuthShell>
  );
}

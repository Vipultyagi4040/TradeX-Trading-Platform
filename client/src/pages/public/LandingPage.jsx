import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, Moon, ShieldCheck, Sun, Terminal, TrendingUp } from 'lucide-react';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
import {
  applyThemeToDom,
  resolveInitialTheme,
  saveThemePreference,
  subscribeToSystemThemeChange,
} from '../../lib/theme.js';

const SIMULATED_TICKERS = [
  { symbol: 'AAPL', price: '192.50', change: '+1.32%', up: true },
  { symbol: 'MSFT', price: '418.20', change: '+0.77%', up: true },
  { symbol: 'NVDA', price: '132.60', change: '+2.48%', up: true },
  { symbol: 'GOOGL', price: '175.40', change: '-0.45%', up: false },
  { symbol: 'JPM', price: '224.80', change: '+1.26%', up: true },
];

const HERO_BENTO_METRICS = [
  { label: 'Starting Cash', value: '$100,000', tone: 'text-gain-text' },
  { label: 'Market Quotes', value: 'Simulated USD', tone: 'text-brand' },
  { label: 'Order Types', value: 'Market & Limit', tone: 'text-content-primary' },
  { label: 'Commission', value: '$0.00', tone: 'text-gain-text' },
];

export default function LandingPage() {
  const [theme, setTheme] = useState(() => resolveInitialTheme());

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => subscribeToSystemThemeChange((next) => setTheme(next)), []);

  function togglePublicTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    saveThemePreference(next);
  }

  return (
    <div className="min-h-screen liquid-canvas text-content-primary">
      <DisclaimerBanner />

      <header className="liquid-glass-chrome sticky top-0 z-20 border-b border-border-subtle">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-border bg-brand-surface text-brand">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-xl font-bold tracking-tight text-content-primary">
              Trade<span className="text-brand">X</span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={togglePublicTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl liquid-glass-subtle text-content-primary hover:border-brand-border transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-warn-text" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-brand" aria-hidden="true" />
              )}
            </button>
            <Link
              to="/login"
              className="rounded-xl liquid-glass-subtle px-4 py-2 text-xs font-semibold text-content-primary hover:border-border-strong transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="rounded-xl glass-sheen bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-90 transition-opacity"
            >
              Create free account
            </Link>
          </div>
        </div>
      </header>

      <section
        aria-label="Simulated US equity sample prices"
        className="liquid-glass-chrome border-b border-border-subtle py-2 overflow-x-auto"
      >
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 text-xs tabular-nums whitespace-nowrap min-w-max">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-content-muted uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-sim-text" aria-hidden="true" />
            Sample Simulated Prices (USD):
          </span>
          {SIMULATED_TICKERS.map((t) => (
            <Link key={t.symbol} to="/login" className="flex items-center gap-2 hover:opacity-80">
              <span className="font-bold text-content-primary">{t.symbol}</span>
              <span className="text-content-secondary">${t.price}</span>
              <span
                className={`text-[11px] font-semibold ${t.up ? 'text-gain-text' : 'text-loss-text'}`}
              >
                <span className={t.up ? 'text-gain' : 'text-loss'} aria-hidden="true">
                  {t.up ? '▲' : '▼'}
                </span>{' '}
                {t.change}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16 sm:px-6 space-y-6">
        <section aria-label="Hero overview" className="bento-grid items-stretch">
          <div className="col-span-12 lg:col-span-7 rounded-xl liquid-glass-hero p-7 sm:p-10 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-border bg-brand-surface px-3.5 py-1 text-xs font-semibold text-brand">
                <span>US Equities Simulator • $100,000 Virtual Cash</span>
              </div>

              <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-content-primary sm:text-5xl sm:leading-tight">
                TradeX — Paper trading built for everyday practice.
              </h1>

              <p className="mt-4 text-sm sm:text-base text-content-secondary leading-relaxed">
                Practice buying and selling US stocks with virtual cash, interactive candlestick
                charts, market and limit orders, and a full transaction ledger.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl glass-sheen bg-brand px-6 py-3 text-sm font-semibold text-white shadow-sm hover:opacity-90 transition-opacity"
              >
                <span>Open paper account</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl liquid-glass-subtle px-6 py-3 text-sm font-semibold text-content-primary hover:border-brand-border transition-colors"
              >
                <Terminal className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Sign in</span>
              </Link>
            </div>
          </div>

          <div className="col-span-12 lg:col-span-5 grid grid-cols-2 gap-4 sm:gap-5">
            {HERO_BENTO_METRICS.map((item) => (
              <div
                key={item.label}
                className="rounded-xl liquid-glass p-5 flex flex-col justify-between"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                  {item.label}
                </span>
                <span className={`mt-4 text-2xl sm:text-2xl font-bold tabular-nums ${item.tone}`}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Platform features" className="bento-grid">
          <article className="col-span-12 md:col-span-4 rounded-xl liquid-glass p-6">
            <Activity className="h-6 w-6 text-brand" aria-hidden="true" />
            <h2 className="mt-4 text-base font-bold text-content-primary">Market & Limit Orders</h2>
            <p className="mt-2 text-sm text-content-secondary leading-relaxed">
              Practice Day and GTC limit orders with clear cash reservations, share locks, and fill
              history.
            </p>
          </article>

          <article className="col-span-12 md:col-span-4 rounded-xl liquid-glass p-6">
            <TrendingUp className="h-6 w-6 text-gain" aria-hidden="true" />
            <h2 className="mt-4 text-base font-bold text-content-primary">
              Portfolio & P/L Tracking
            </h2>
            <p className="mt-2 text-sm text-content-secondary leading-relaxed">
              Track average cost basis, unrealized and realized P/L, sector weights, and cash ledger
              balances in USD.
            </p>
          </article>

          <article className="col-span-12 md:col-span-4 rounded-xl liquid-glass p-6">
            <ShieldCheck className="h-6 w-6 text-warn" aria-hidden="true" />
            <h2 className="mt-4 text-base font-bold text-content-primary">Honest Feed Labels</h2>
            <p className="mt-2 text-sm text-content-secondary leading-relaxed">
              Every quote displays whether prices are simulated or delayed along with an as-of
              timestamp.
            </p>
          </article>
        </section>

        <section
          aria-label="Paper trading account overview"
          className="rounded-xl liquid-glass p-6 sm:p-8"
        >
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-brand">
                Zero Risk Simulation
              </span>
              <h2 className="mt-1 text-xl font-bold text-content-primary">
                Learn order workflows without risking real money
              </h2>
              <p className="mt-1 text-xs text-content-secondary max-w-xl">
                Start with $100,000 in virtual USD cash, manage active device sessions, and export
                your ledger and executed trades to CSV anytime.
              </p>
            </div>
            <Link
              to="/register"
              className="rounded-xl glass-sheen bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-90 transition-opacity"
            >
              Get Started
            </Link>
          </div>
        </section>
      </main>

      <footer className="liquid-glass-chrome border-t border-border-subtle py-8 text-xs text-content-muted">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-content-primary">TradeX</span>
            <span>— Educational US Paper Trading Simulator</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-content-primary">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-content-primary">
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

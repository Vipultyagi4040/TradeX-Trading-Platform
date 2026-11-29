import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, Lock, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { useGetPortfolioSummaryQuery } from '../../app/api.js';
import { ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { extractErrorMessage, formatMoneyDisplay } from '../../lib/formatters.js';

export default function FundsPage() {
  const { data, isLoading, error, refetch } = useGetPortfolioSummaryQuery();
  const summary = data?.data?.summary;

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-content-primary text-glow-violet">
            Funds &amp; <span className="text-royal-gradient">Margin</span>
          </h1>
          <p className="mt-1 text-xs text-content-muted">
            Virtual paper buying power, cash locked in open limit orders, and ledger overview.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={refetch}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Link to="/portfolio">
            <Button variant="primary" size="sm">
              View Portfolio
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </div>

      {isLoading ? <SkeletonRows rows={3} label="Loading funds summary" /> : null}

      {error ? (
        <ErrorState
          title="Unable to load margin summary"
          message={extractErrorMessage(error)}
          onRetry={refetch}
        />
      ) : null}

      {!isLoading && !error && summary ? (
        <div className="bento-grid items-stretch">
          <Card variant="hero" className="col-span-12 sm:col-span-6 lg:col-span-4 p-5 sm:p-6">
            <div className="flex items-center justify-between text-content-muted">
              <span className="text-[11px] font-semibold uppercase tracking-wider">
                Available Buying Power
              </span>
              <Wallet className="h-4 w-4 text-brand" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-content-primary text-glow-violet tabular-nums">
              <AnimatedNumber
                value={summary.availableCash}
                format={(v) => formatMoneyDisplay(v, 2)}
              />
            </p>
            <p className="mt-1 text-xs text-content-muted">Ready for equities &amp; limit orders</p>
          </Card>

          <Card className="col-span-12 sm:col-span-6 lg:col-span-4 p-5 sm:p-6">
            <div className="flex items-center justify-between text-content-muted">
              <span className="text-[11px] font-semibold uppercase tracking-wider">
                Reserved in Open Orders
              </span>
              <Lock className="h-4 w-4 text-warn-text" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-content-primary text-glow-violet tabular-nums">
              <AnimatedNumber
                value={summary.reservedCash ?? '0.00'}
                format={(v) => formatMoneyDisplay(v, 2)}
              />
            </p>
            <p className="mt-1 text-xs text-content-muted">
              <Link to="/orders" className="text-brand hover:underline">
                Manage open limit orders
              </Link>
            </p>
          </Card>

          <Card className="col-span-12 lg:col-span-4 p-5 sm:p-6">
            <div className="flex items-center justify-between text-content-muted">
              <span className="text-[11px] font-semibold uppercase tracking-wider">
                Total Account Equity
              </span>
              <Banknote className="h-4 w-4 text-gain-text" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-content-primary text-glow-violet tabular-nums">
              <AnimatedNumber value={summary.totalValue} format={(v) => formatMoneyDisplay(v, 2)} />
            </p>
            <Badge variant="sim" size="xs" className="mt-2">
              Simulated Paper Capital
            </Badge>
          </Card>
        </div>
      ) : null}

      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-border bg-brand-surface text-brand">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-content-primary">
              Paper Margin Safeguard
            </h2>
            <p className="mt-1 text-xs text-content-secondary">
              All cash balances and settlement transactions are simulated for strategy practice and
              logged inside your account ledger.
            </p>
          </div>
        </div>
        <Link to="/history">
          <Button variant="secondary" size="sm">
            Inspect Transaction Ledger
          </Button>
        </Link>
      </Card>
    </div>
  );
}

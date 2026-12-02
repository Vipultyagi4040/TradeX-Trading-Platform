import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, Lock, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { useGetPortfolioSummaryQuery } from '../../app/api.js';
import { ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import {
  AnimatedNumber,
  GlassButton,
  GlassPanel,
  MetricCard,
  PageHeader,
  StatusBadge,
} from '../../components/ui/index.js';
import { extractErrorMessage, formatMoneyDisplay } from '../../lib/formatters.js';

export default function FundsPage() {
  const { data, isLoading, error, refetch } = useGetPortfolioSummaryQuery();
  const summary = data?.data?.summary;

  return (
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Funds & Margin"
        subtitle="Virtual paper buying power, cash locked in open limit orders, and ledger overview."
        actions={
          <>
            <GlassButton
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={RefreshCw}
              onClick={refetch}
            >
              Refresh
            </GlassButton>
            <Link to="/portfolio">
              <GlassButton variant="primary" size="sm" rightIcon={ArrowRight}>
                View Portfolio
              </GlassButton>
            </Link>
          </>
        }
      />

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
          <MetricCard
            tone="teal"
            className="col-span-12 sm:col-span-6 lg:col-span-4"
            label="Available Buying Power"
            icon={Wallet}
            value={
              <AnimatedNumber
                value={summary.availableCash}
                format={(v) => formatMoneyDisplay(v, 2)}
              />
            }
            subtext="Ready for equities & limit orders"
          />

          <MetricCard
            className="col-span-12 sm:col-span-6 lg:col-span-4"
            label="Reserved in Open Orders"
            icon={Lock}
            value={
              <AnimatedNumber
                value={summary.reservedCash ?? '0.00'}
                format={(v) => formatMoneyDisplay(v, 2)}
              />
            }
            footer={
              <Link
                to="/orders"
                className="text-xs font-semibold text-[var(--gd-teal)] hover:underline"
              >
                Manage open limit orders
              </Link>
            }
          />

          <MetricCard
            className="col-span-12 lg:col-span-4"
            label="Total Account Equity"
            icon={Banknote}
            value={
              <AnimatedNumber value={summary.totalValue} format={(v) => formatMoneyDisplay(v, 2)} />
            }
            footer={
              <StatusBadge tone="ink" showDot={false}>
                Simulated Paper Capital
              </StatusBadge>
            }
          />
        </div>
      ) : null}

      <GlassPanel className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="gd-list-icon !h-10 !w-10 text-[var(--gd-teal)]">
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
          <GlassButton variant="secondary" size="sm">
            Inspect Transaction Ledger
          </GlassButton>
        </Link>
      </GlassPanel>
    </div>
  );
}

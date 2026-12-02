import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Check, Copy, Gift, Share2, Users } from 'lucide-react';
import { GlassButton, GlassPanel, PageHeader, StatusBadge } from '../../components/ui/index.js';

export default function ReferralPage() {
  const user = useSelector((state) => state.auth?.user);
  const [copied, setCopied] = useState(false);

  const codeSuffix = String(user?._id || 'TRADEX01')
    .slice(-6)
    .toUpperCase();
  const referralCode = `TRDX-${codeSuffix}`;
  const origin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const inviteUrl = `${origin}/register?ref=${referralCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
    }
  };

  return (
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Trader Referrals"
        subtitle="Invite friends to practice stock trading cleanly on TradeX."
        badge={
          <StatusBadge tone="ink" showDot={false}>
            Paper Trading Program
          </StatusBadge>
        }
      />

      <GlassPanel variant="hero" className="space-y-4">
        <div className="flex items-center gap-2 text-[var(--gd-teal)] text-xs font-semibold uppercase tracking-wider">
          <Share2 className="h-4 w-4" aria-hidden="true" />
          <span>Your Invite Link</span>
        </div>

        <p className="text-sm text-content-secondary max-w-xl">
          Share your invite code below so teammates and fellow students can start with a full
          simulated paper portfolio.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <div className="gd-panel-subtle px-4 py-2.5 text-sm font-mono text-content-primary">
            {inviteUrl}
          </div>
          <GlassButton
            type="button"
            variant="primary"
            size="md"
            leftIcon={copied ? Check : Copy}
            onClick={handleCopy}
          >
            {copied ? 'Copied Invite Link' : 'Copy Link'}
          </GlassButton>
        </div>
      </GlassPanel>

      <div className="grid gap-4 sm:grid-cols-2">
        <GlassPanel className="flex items-start gap-3">
          <div className="gd-list-icon !h-9 !w-9 text-[var(--gd-teal)]">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-content-primary">
              Collaborate on Setups
            </h2>
            <p className="mt-1 text-xs text-content-secondary">
              Compare simulated portfolio returns and watchlist notes across cohorts without
              exposing real funds.
            </p>
          </div>
        </GlassPanel>

        <GlassPanel className="flex items-start gap-3">
          <div className="gd-list-icon !h-9 !w-9 text-[var(--gd-teal)]">
            <Gift className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-content-primary">
              Educational Access
            </h2>
            <p className="mt-1 text-xs text-content-secondary">
              Every invited account receives instant access to NSE/BSE &amp; US simulated paper
              trading tools.
            </p>
          </div>
        </GlassPanel>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Check, Copy, Gift, Share2, Users } from 'lucide-react';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-content-primary text-glow-violet">
            Trader <span className="text-royal-gradient">Referrals</span>
          </h1>
          <p className="mt-1 text-xs text-content-muted">
            Invite friends to practice stock trading cleanly on TradeX.
          </p>
        </div>
        <Badge variant="brand" size="sm">
          Paper Trading Program
        </Badge>
      </div>

      <Card variant="hero" className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-brand text-xs font-semibold uppercase tracking-wider">
          <Share2 className="h-4 w-4" aria-hidden="true" />
          <span>Your Invite Link</span>
        </div>

        <p className="text-sm text-content-secondary max-w-xl">
          Share your invite code below so teammates and fellow students can start with a full
          simulated paper portfolio.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl liquid-glass-subtle px-4 py-2.5 text-sm font-mono text-content-primary border border-border-subtle">
            {inviteUrl}
          </div>
          <Button type="button" variant="primary" size="md" onClick={handleCopy}>
            {copied ? (
              <>
                <Check className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Copied Invite Link
              </>
            ) : (
              <>
                <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Copy Link
              </>
            )}
          </Button>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-surface text-brand">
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
        </Card>

        <Card className="p-5 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-surface text-brand">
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
        </Card>
      </div>
    </div>
  );
}

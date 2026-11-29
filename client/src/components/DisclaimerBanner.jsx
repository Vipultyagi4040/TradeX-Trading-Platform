import { AlertTriangle } from 'lucide-react';

export function DisclaimerBanner() {
  return (
    <div
      role="region"
      aria-label="Paper trading disclaimer"
      className="royal-paper-banner flex flex-wrap items-center justify-center gap-2 px-4 py-1.5 text-center text-xs font-medium"
    >
      <AlertTriangle className="royal-paper-banner-icon h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        Paper trading — simulated data only. No real money, no exchange execution, and simulated
        market fills are educational only.
      </span>
    </div>
  );
}

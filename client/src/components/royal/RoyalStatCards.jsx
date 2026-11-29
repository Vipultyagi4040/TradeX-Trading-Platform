import { formatMoneyDisplay, formatPercent } from '../../lib/formatters.js';

function getSignedClass(valueStr) {
  const num = Number(valueStr);
  if (!Number.isFinite(num) || num >= 0) return 'rv-up';
  return 'rv-dn';
}

function StatCardSkeleton({ label }) {
  return (
    <div className="rv-card" role="status" aria-label={`Loading ${label}`}>
      <span className="rv-card-label">{label}</span>
      <div
        style={{
          marginTop: '10px',
          height: '32px',
          width: '62%',
          borderRadius: '8px',
          background: 'rgba(200, 139, 255, 0.14)',
        }}
      />
    </div>
  );
}

function StatCardError({ label, onRetry }) {
  return (
    <div className="rv-card" role="alert">
      <span className="rv-card-label">{label}</span>
      <div
        style={{
          marginTop: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span style={{ fontSize: '13px', color: '#f03b2a' }}>Failed to load data</span>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            style={{
              background: 'rgba(147, 18, 255, 0.25)',
              color: '#f7f7f8',
              border: '1px solid rgba(147, 18, 255, 0.4)',
              borderRadius: '6px',
              padding: '4px 10px',
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function RoyalStatCards({
  portfolioValue,
  dayChangePct,
  activePositions,
  positionsChangePct,
  isLoading,
  isError,
  isPreview,
  onRetry,
}) {
  if (isLoading) {
    return (
      <div className="rv-stats rv-a" style={{ '--d': '1.45s' }}>
        <StatCardSkeleton label="Portfolio value (equities + cash)" />
        <StatCardSkeleton label="Active positions" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rv-stats rv-a" style={{ '--d': '1.45s' }}>
        <StatCardError label="Portfolio value (equities + cash)" onRetry={onRetry} />
        <StatCardError label="Active positions" onRetry={onRetry} />
      </div>
    );
  }

  return (
    <div className="rv-stats rv-a" style={{ '--d': '1.45s' }}>
      <div className="rv-card">
        <span className="rv-card-label">
          Portfolio value {isPreview ? '(sample equity book)' : '(total account value)'}
        </span>
        <div className="rv-num">
          <span>{formatMoneyDisplay(portfolioValue, 2)}</span>
          <em className={getSignedClass(dayChangePct)}>{formatPercent(dayChangePct)}</em>
        </div>
      </div>

      <div className="rv-card">
        <span className="rv-card-label">Active positions (equities &amp; F&amp;O)</span>
        <div className="rv-num">
          <span>{activePositions}</span>
          <em className={getSignedClass(positionsChangePct)}>
            {formatPercent(positionsChangePct)}
          </em>
        </div>
      </div>
    </div>
  );
}

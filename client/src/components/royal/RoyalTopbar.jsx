import { Link } from 'react-router-dom';
import { Bell, Mail, Radio } from 'lucide-react';

function getInitials(name) {
  if (!name) return 'TX';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function RoyalTopbar({ user, isAuthenticated, marketSession }) {
  const displayName = isAuthenticated ? user?.displayName || 'Trader' : 'Demo Trader';
  const accountLabel = isAuthenticated
    ? user?.username ||
      `TRDX-${String(user?._id || 'NSE')
        .slice(-4)
        .toUpperCase()}`
    : 'NSE · BSE Paper Preview';

  return (
    <div className="rv-top rv-a" style={{ '--d': '1.35s' }}>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
        <Radio
          size={14}
          style={{ color: isAuthenticated ? '#45b558' : '#c88bff' }}
          aria-hidden="true"
        />
        <span style={{ color: '#c9c3d1' }}>
          {isAuthenticated
            ? `Live Session · ${marketSession || 'OPEN'}`
            : 'Preview Mode · Sign in for your live portfolio'}
        </span>
      </div>

      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '14px' }}>
        <Link
          to="/orders"
          aria-label="Open order blotter"
          style={{ color: 'inherit', display: 'inline-flex' }}
        >
          <Mail size={16} aria-hidden="true" />
        </Link>
        <Link
          to="/watchlist"
          aria-label="View watchlist alerts"
          style={{ color: 'inherit', display: 'inline-flex' }}
        >
          <Bell size={16} aria-hidden="true" />
        </Link>
        <div className="rv-av" aria-hidden="true">
          {getInitials(displayName)}
        </div>
        {isAuthenticated ? (
          <span>
            <b>{displayName}</b> {accountLabel}
          </span>
        ) : (
          <Link to="/login" style={{ color: '#f7f7f8', textDecoration: 'none' }}>
            <b>{displayName}</b> <span style={{ color: 'var(--rv-mu)' }}>{accountLabel}</span>
          </Link>
        )}
      </div>
    </div>
  );
}

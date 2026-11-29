import { Link } from 'react-router-dom';
import { Briefcase, LayoutGrid, Power, Search, Settings, Share2, Wallet } from 'lucide-react';

const TOP_LINKS = [
  { label: 'Search', to: '/market', icon: Search },
  { label: 'Dashboard', to: '/dashboard', icon: LayoutGrid, active: true },
  { label: 'Positions', to: '/positions', icon: Briefcase },
];

const SECONDARY_LINKS = [
  { label: 'Funds', to: '/funds', icon: Wallet },
  { label: 'Referral', to: '/referral', icon: Share2 },
  { label: 'Settings', to: '/profile', icon: Settings },
];

export function RoyalSidebar({ isAuthenticated, onDisconnect }) {
  return (
    <aside className="rv-side rv-a" aria-label="Workspace navigation" style={{ '--d': '1.3s' }}>
      <div className="rv-br">
        <span>TradeX</span>
        <Link
          to="/profile"
          aria-label="Workspace settings"
          style={{ color: 'var(--rv-mu)', display: 'inline-flex', alignItems: 'center' }}
        >
          <Settings size={15} aria-hidden="true" />
        </Link>
      </div>

      {TOP_LINKS.map((item) => {
        const Icon = item.icon;
        return (
          <Link key={item.label} to={item.to} className={`rv-side-link ${item.active ? 'on' : ''}`}>
            <Icon size={15} aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}

      {isAuthenticated ? (
        <button type="button" className="rv-side-btn" onClick={onDisconnect}>
          <Power size={15} aria-hidden="true" />
          <span>Disconnect</span>
        </button>
      ) : (
        <Link to="/login" className="rv-side-link">
          <Power size={15} aria-hidden="true" />
          <span>Sign In</span>
        </Link>
      )}

      <hr />

      {SECONDARY_LINKS.map((item) => {
        const Icon = item.icon;
        return (
          <Link key={item.label} to={item.to} className="rv-side-link">
            <Icon size={15} aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}

      <div className="rv-promo">
        <b>TradeX Pro</b>
        <p>Priority NSE/BSE equities routing and advanced F&amp;O margin analytics.</p>
        <Link className="rv-pill v" to={isAuthenticated ? '/funds' : '/register'}>
          Upgrade
        </Link>
      </div>
    </aside>
  );
}

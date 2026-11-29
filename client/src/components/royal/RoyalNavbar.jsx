import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';

function TradeXPrismLogo() {
  return (
    <svg width="26" height="28" viewBox="0 0 26 28" fill="none" aria-hidden="true">
      <rect
        x="2"
        y="13"
        width="4"
        height="11"
        rx="2"
        fill="#9312ff"
        stroke="#c88bff"
        strokeWidth="1"
      />
      <rect
        x="10"
        y="7"
        width="4"
        height="17"
        rx="2"
        fill="#9312ff"
        stroke="#c88bff"
        strokeWidth="1"
      />
      <rect
        x="18"
        y="3"
        width="4"
        height="21"
        rx="2"
        fill="#a020ff"
        stroke="#c88bff"
        strokeWidth="1"
      />
      <path d="M3 10L11 4L21 2" stroke="#c88bff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const NAV_LINKS = [
  { label: 'Home', href: '#top', active: true },
  { label: 'Features', href: '#features' },
  { label: 'TradeX Advantage', href: '#advantage' },
  { label: 'Referral', to: '/referral' },
  { label: 'FAQ', href: '#faq' },
];

function DesktopMenu({ onAnchorClick }) {
  return (
    <div className="rv-menu">
      {NAV_LINKS.map((item) =>
        item.to ? (
          <Link key={item.label} to={item.to}>
            {item.label}
          </Link>
        ) : (
          <a
            key={item.label}
            href={item.href}
            className={item.active ? 'on' : undefined}
            onClick={(e) => onAnchorClick(e, item.href)}
          >
            {item.label}
          </a>
        ),
      )}
    </div>
  );
}

function MobileMenuDrawer({ isOpen, onClose, onAnchorClick }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation menu"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: 'rgba(6, 4, 12, 0.96)',
        backdropFilter: 'blur(16px)',
        padding: '24px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="rv-logo">
          <TradeXPrismLogo />
          TradeX
        </span>
        <button
          type="button"
          className="rv-burger"
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          aria-label="Close navigation menu"
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label="Mobile navigation"
        style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}
      >
        {NAV_LINKS.map((item) =>
          item.to ? (
            <Link
              key={item.label}
              to={item.to}
              onClick={onClose}
              style={{
                padding: '14px 16px',
                borderRadius: '12px',
                color: '#f7f7f8',
                textDecoration: 'none',
                background: 'rgba(147, 18, 255, 0.14)',
                border: '1px solid rgba(147, 18, 255, 0.25)',
                fontSize: '16px',
              }}
            >
              {item.label}
            </Link>
          ) : (
            <a
              key={item.label}
              href={item.href}
              onClick={(e) => {
                onClose();
                onAnchorClick(e, item.href);
              }}
              style={{
                padding: '14px 16px',
                borderRadius: '12px',
                color: '#f7f7f8',
                textDecoration: 'none',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                fontSize: '16px',
              }}
            >
              {item.label}
            </a>
          ),
        )}
      </nav>

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <Link to="/login" onClick={onClose} className="rv-pill d" style={{ width: '100%' }}>
          Sign In
        </Link>
        <Link to="/register" onClick={onClose} className="rv-pill v" style={{ width: '100%' }}>
          Get Started
        </Link>
      </div>
    </div>
  );
}

export function RoyalNavbar({ ctaTo = '/register' }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleAnchorClick = (e, href) => {
    if (!href || !href.startsWith('#')) return;
    const id = href.slice(1);
    const el = document.getElementById(id);
    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      <nav className="rv-nav rv-a" aria-label="Main Navigation" style={{ '--d': '0.1s' }}>
        <Link to="/royal" className="rv-logo">
          <TradeXPrismLogo />
          <span>TradeX</span>
        </Link>

        <DesktopMenu onAnchorClick={handleAnchorClick} />

        <Link className="rv-pill v" to={ctaTo}>
          Get Started
        </Link>

        <button
          type="button"
          className="rv-burger"
          aria-label="Open navigation menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <Menu size={18} aria-hidden="true" />
        </button>
      </nav>

      <MobileMenuDrawer
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        onAnchorClick={handleAnchorClick}
      />
    </>
  );
}

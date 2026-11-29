import { Link } from 'react-router-dom';
import { Activity, ShieldCheck, Zap } from 'lucide-react';

const FEATURE_ITEMS = [
  {
    icon: Zap,
    title: 'NSE/BSE & US Equities Order Flow',
    description:
      'Submit market and limit buy/sell tickets with server-verified buying power and instant simulated order matching.',
  },
  {
    icon: Activity,
    title: 'Real-Time Watchlists & Charting',
    description:
      'Follow index bellwethers, sector movers, and intraday swings without noisy clutter across desktop and mobile.',
  },
  {
    icon: ShieldCheck,
    title: 'F&O Ready Risk & Margin Ledger',
    description:
      'Track reserved cash in open orders, realized/unrealized P&L, and immutable transaction history before committing live capital.',
  },
];

const ADVANTAGE_POINTS = [
  { label: 'Starting Virtual Capital', value: '$100,000' },
  { label: 'Brokerage Simulation Fee', value: '$0.00' },
  { label: 'Order Integrity Check', value: 'Idempotent' },
];

const FAQ_ITEMS = [
  {
    q: 'Are market quotes and fills simulated?',
    a: 'Yes. TradeX is a risk-free paper trading platform using simulated market pricing and virtual cash with zero real-money risk.',
  },
  {
    q: 'How does the live dashboard fetch my numbers?',
    a: 'When signed in, every portfolio total, holding count, P&L curve, and trade count loads directly from your authenticated Express and MongoDB backend.',
  },
  {
    q: 'Can I manage positions and security settings separately?',
    a: 'Yes. Use Positions to review holdings and allocation, Funds & Margin for available cash, and Settings for passwords and active sessions.',
  },
];

export function RoyalFeatureSections() {
  return (
    <div className="rv-below">
      <section
        id="features"
        aria-labelledby="royal-features-heading"
        style={{ marginBottom: '48px' }}
      >
        <div className="rv-section-card">
          <p
            style={{
              fontSize: '12px',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#c88bff',
              fontWeight: 600,
            }}
          >
            Platform Capabilities
          </p>
          <h2
            id="royal-features-heading"
            style={{
              marginTop: '8px',
              fontSize: '28px',
              fontWeight: 700,
              color: '#f7f7f8',
              fontFamily: '"Space Grotesk", Inter, sans-serif',
            }}
          >
            Precision execution across equities and derivatives workflows
          </h2>

          <div
            style={{
              marginTop: '24px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '16px',
            }}
          >
            {FEATURE_ITEMS.map((feat) => {
              const Icon = feat.icon;
              return (
                <article key={feat.title} className="rv-card" style={{ padding: '20px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: 'rgba(147, 18, 255, 0.2)',
                      border: '1px solid rgba(200, 139, 255, 0.35)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#c88bff',
                    }}
                  >
                    <Icon size={18} aria-hidden="true" />
                  </div>
                  <h3
                    style={{
                      marginTop: '14px',
                      fontSize: '16px',
                      fontWeight: 600,
                      color: '#f7f7f8',
                    }}
                  >
                    {feat.title}
                  </h3>
                  <p
                    style={{
                      marginTop: '8px',
                      fontSize: '14px',
                      lineHeight: 1.55,
                      color: '#b9b6b8',
                    }}
                  >
                    {feat.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="advantage"
        aria-labelledby="royal-advantage-heading"
        style={{ marginBottom: '48px' }}
      >
        <div
          className="rv-section-card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '24px',
          }}
        >
          <div style={{ maxWidth: '520px' }}>
            <h2
              id="royal-advantage-heading"
              style={{
                fontSize: '24px',
                fontWeight: 700,
                color: '#f7f7f8',
                fontFamily: '"Space Grotesk", Inter, sans-serif',
              }}
            >
              The TradeX Advantage
            </h2>
            <p style={{ marginTop: '8px', fontSize: '14px', lineHeight: 1.6, color: '#b9b6b8' }}>
              Practice position sizing across cash equities and NSE/BSE-inspired swing setups with
              institutional charting ergonomics and strict audit logging.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
            {ADVANTAGE_POINTS.map((item) => (
              <div key={item.label} className="rv-card" style={{ minWidth: '165px' }}>
                <span className="rv-card-label">{item.label}</span>
                <p
                  style={{ marginTop: '6px', fontSize: '22px', fontWeight: 700, color: '#f7f7f8' }}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <Link to="/register" className="rv-pill v">
            Open Paper Account
          </Link>
        </div>
      </section>

      <section id="faq" aria-labelledby="royal-faq-heading">
        <div className="rv-section-card">
          <h2
            id="royal-faq-heading"
            style={{
              fontSize: '24px',
              fontWeight: 700,
              color: '#f7f7f8',
              fontFamily: '"Space Grotesk", Inter, sans-serif',
            }}
          >
            Frequently Asked Questions
          </h2>
          <div style={{ marginTop: '16px', display: 'grid', gap: '12px' }}>
            {FAQ_ITEMS.map((item) => (
              <details key={item.q} className="rv-card" style={{ cursor: 'pointer' }}>
                <summary
                  style={{
                    fontSize: '15px',
                    fontWeight: 600,
                    color: '#f7f7f8',
                    listStylePosition: 'inside',
                  }}
                >
                  {item.q}
                </summary>
                <p
                  style={{
                    marginTop: '10px',
                    fontSize: '14px',
                    lineHeight: 1.55,
                    color: '#b9b6b8',
                  }}
                >
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

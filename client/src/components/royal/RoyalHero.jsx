import { Link } from 'react-router-dom';

export function RoyalHero({ getStartedTo = '/register', onLearnMore }) {
  const handleLearnMoreClick = (e) => {
    if (onLearnMore) {
      onLearnMore(e);
      return;
    }
    const target = document.getElementById('features');
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section className="rv-hero" aria-labelledby="royal-hero-heading">
      <h1 id="royal-hero-heading">
        <span className="rv-wl">
          <i style={{ '--d': '0.35s' }}>
            <b className="rv-brand-grad">TradeX</b> Trade Smarter,
          </i>
        </span>
        <br />
        <span className="rv-wl">
          <i style={{ '--d': '0.5s' }}>Faster, Safer.</i>
        </span>
      </h1>

      <p className="rv-lede rv-a" style={{ '--d': '0.8s' }}>
        The unified stock &amp; F&amp;O workspace built for active equity traders. Track NSE &amp;
        BSE benchmark momentum, test market or limit strategies, and monitor live P&amp;L cleanly.
      </p>

      <div className="rv-btns rv-a" style={{ '--d': '0.95s' }}>
        <Link className="rv-pill v" to={getStartedTo}>
          Get Started
        </Link>
        <a className="rv-pill d" href="#features" onClick={handleLearnMoreClick}>
          Learn More
        </a>
      </div>
    </section>
  );
}

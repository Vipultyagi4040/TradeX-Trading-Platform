import { useEffect, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';

const HERO_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260210_031346_d87182fb-b0af-4273-84d1-c6fd17d6bf0f.mp4';

const NAV_LINKS = [
  { id: 'home', label: 'Home', href: '#home' },
  { id: 'services', label: 'Services', href: '#services', hasDropdown: true },
  { id: 'reviews', label: 'Reviews', href: '#reviews' },
  { id: 'contact', label: 'Contact us', href: '#contact' },
];

const SERVICE_ITEMS = [
  { id: 'hotels', label: 'Luxury Hotels & Resorts' },
  { id: 'concierge', label: 'Instant Booking Concierge' },
  { id: 'corporate', label: 'Group & Corporate Stays' },
];

function FutureLogoMark() {
  return (
    <a href="#home" aria-label="Future Home" className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        width="30"
        height="24"
        viewBox="0 0 28 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M1.04356 6.35771L13.6437 0.666504L26.2438 6.35771L21.9 10.7L13.6437 6.95L5.387 10.7L1.04356 6.35771Z"
          fill="#ffffff"
        />
        <path
          d="M6.2 14.2L13.6437 10.8L21.087 14.2L13.6437 22.8L6.2 14.2Z"
          fill="#ffffff"
          fillOpacity="0.9"
        />
      </svg>
    </a>
  );
}

function DesktopNavLinks({ servicesOpen, onToggleServices, onCloseServices }) {
  return (
    <nav aria-label="Primary hero navigation" className="hidden lg:flex items-center gap-7">
      {NAV_LINKS.map((item) =>
        item.hasDropdown ? (
          <div key={item.id} className="relative">
            <button
              type="button"
              aria-expanded={servicesOpen}
              aria-haspopup="menu"
              onClick={onToggleServices}
              className="inline-flex items-center gap-1 font-manrope text-[14px] font-medium text-white transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded"
            >
              <span>{item.label}</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${servicesOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {servicesOpen ? (
              <div
                role="menu"
                className="absolute left-0 mt-3 w-56 rounded-[10px] border border-[rgba(164,132,215,0.5)] bg-[#1f1933]/95 p-1.5 backdrop-blur-md shadow-xl"
              >
                {SERVICE_ITEMS.map((svc) => (
                  <a
                    key={svc.id}
                    role="menuitem"
                    href={`#${svc.id}`}
                    onClick={onCloseServices}
                    className="block rounded-[8px] px-3 py-2 font-manrope text-[13px] font-medium text-white/90 hover:bg-[#7b39fc]/30 hover:text-white transition-colors"
                  >
                    {svc.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <a
            key={item.id}
            href={item.href}
            className="font-manrope text-[14px] font-medium text-white transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded"
          >
            {item.label}
          </a>
        ),
      )}
    </nav>
  );
}

function DesktopNavActions({ onSignIn, onGetStarted }) {
  return (
    <div className="hidden lg:flex items-center gap-3 shrink-0">
      <button
        type="button"
        onClick={onSignIn}
        className="rounded-[8px] border border-[#d4d4d4] bg-white px-4 py-2 font-manrope text-[14px] font-semibold text-[#171717] transition-colors hover:bg-[#f5f5f5]"
      >
        Sign In
      </button>
      <button
        type="button"
        onClick={onGetStarted}
        className="rounded-[8px] bg-[#7b39fc] px-4 py-2 font-manrope text-[14px] font-semibold text-[#fafafa] shadow-md transition-colors hover:bg-[#8c52ff]"
      >
        Get Started
      </button>
    </div>
  );
}

function MobileMenuOverlay({ isOpen, onClose, onSignIn, onGetStarted }) {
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
      id="hero-mobile-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation menu"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0a090e] p-6 lg:hidden"
    >
      <div className="flex items-center justify-between">
        <FutureLogoMark />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="rounded-[8px] p-2 text-white hover:bg-white/10 transition-colors"
        >
          <X className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Mobile hero navigation" className="flex flex-col gap-5">
        {NAV_LINKS.map((item) => (
          <a
            key={item.id}
            href={item.href}
            onClick={onClose}
            className="flex items-center justify-between border-b border-white/10 pb-3 font-manrope text-lg font-medium text-white transition-opacity hover:opacity-80"
          >
            <span>{item.label}</span>
            {item.hasDropdown ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : null}
          </a>
        ))}
      </nav>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => {
            onClose();
            onSignIn?.();
          }}
          className="w-full rounded-[8px] border border-[#d4d4d4] bg-white py-3 font-manrope text-[14px] font-semibold text-[#171717]"
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onGetStarted?.();
          }}
          className="w-full rounded-[8px] bg-[#7b39fc] py-3 font-manrope text-[14px] font-semibold text-[#fafafa] shadow-md"
        >
          Get Started
        </button>
      </div>
    </div>
  );
}

function HeroNavbar({
  servicesOpen,
  mobileMenuOpen,
  onToggleServices,
  onCloseServices,
  onOpenMobileMenu,
  onSignIn,
  onGetStarted,
}) {
  return (
    <header className="relative z-20 flex w-full items-center justify-between bg-transparent px-6 py-[16px] lg:px-[120px]">
      <div className="flex items-center gap-12">
        <FutureLogoMark />
        <DesktopNavLinks
          servicesOpen={servicesOpen}
          onToggleServices={onToggleServices}
          onCloseServices={onCloseServices}
        />
      </div>

      <DesktopNavActions onSignIn={onSignIn} onGetStarted={onGetStarted} />

      <button
        type="button"
        onClick={onOpenMobileMenu}
        aria-label="Open navigation menu"
        aria-expanded={mobileMenuOpen}
        aria-controls={mobileMenuOpen ? 'hero-mobile-menu' : undefined}
        className="rounded-[8px] p-1.5 text-white hover:bg-white/10 transition-colors lg:hidden"
      >
        <Menu className="h-6 w-6 text-white" aria-hidden="true" />
      </button>
    </header>
  );
}

function HeroContent({ onBookDemo, onGetStartedNow }) {
  return (
    <main className="relative z-10 mt-32 flex flex-col items-center px-6 pb-20 text-center">
      <div className="inline-flex h-[38px] items-center gap-2.5 rounded-[10px] border border-[rgba(164,132,215,0.5)] bg-[rgba(85,80,110,0.4)] px-2 pr-3.5 backdrop-blur-md">
        <span className="rounded-[6px] bg-[#7b39fc] px-2 py-0.5 font-cabin text-[12px] font-medium leading-none text-white">
          New
        </span>
        <span className="font-cabin text-[14px] font-medium text-white">
          Say Hello to Datacore v3.2
        </span>
      </div>

      <h1 className="mt-6 max-w-5xl font-instrument-serif text-5xl font-normal leading-[1.1] tracking-tight text-white md:text-7xl lg:text-[96px]">
        Book your perfect stay instantly <em className="mx-1.5 font-normal italic">and</em>{' '}
        hassle-free
      </h1>

      <p className="mt-6 max-w-[662px] font-inter text-[18px] font-normal leading-relaxed text-white/70">
        Discover handpicked hotels, resorts, and stays across your favorite destinations. Enjoy
        exclusive deals, fast booking, and 24/7 support.
      </p>

      <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={onBookDemo}
          className="rounded-[10px] bg-[#7b39fc] px-6 py-3.5 font-cabin text-[16px] font-medium text-white transition-colors hover:bg-[#8d54ff]"
        >
          Book a Free Demo
        </button>
        <button
          type="button"
          onClick={onGetStartedNow}
          className="rounded-[10px] bg-[#2b2344] px-6 py-3.5 font-cabin text-[16px] font-medium text-[#f6f7f9] transition-colors hover:bg-[#3a305b]"
        >
          Get Started Now
        </button>
      </div>
    </main>
  );
}

/**
 * Full-screen responsive video hero section with overlay navbar, mobile drawer,
 * glassmorphic announcement pill, Instrument Serif headline, and primary/secondary CTAs.
 */
export function HeroSection({ onSignIn, onGetStarted, onBookDemo, onGetStartedNow }) {
  const [servicesOpen, setServicesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <section
      id="home"
      className="relative min-h-screen w-full overflow-hidden bg-[#120d1f] text-white"
    >
      <video
        autoPlay
        loop
        muted
        playsInline
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full min-h-screen object-cover"
      >
        <source src={HERO_VIDEO_URL} type="video/mp4" />
      </video>

      <HeroNavbar
        servicesOpen={servicesOpen}
        mobileMenuOpen={mobileMenuOpen}
        onToggleServices={() => setServicesOpen((prev) => !prev)}
        onCloseServices={() => setServicesOpen(false)}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onSignIn={onSignIn}
        onGetStarted={onGetStarted}
      />

      <HeroContent onBookDemo={onBookDemo} onGetStartedNow={onGetStartedNow} />

      <MobileMenuOverlay
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onSignIn={onSignIn}
        onGetStarted={onGetStarted}
      />
    </section>
  );
}

export default HeroSection;

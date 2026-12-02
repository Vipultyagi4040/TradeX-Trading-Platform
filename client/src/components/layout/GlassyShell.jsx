import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Bell,
  Briefcase,
  ChevronDown,
  ClipboardList,
  Gift,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Search,
  ShieldAlert,
  Sliders,
  Star,
  Sun,
  TrendingUp,
  Triangle,
  Users,
  Wallet,
} from 'lucide-react';
import { formatMoneyDisplay, formatTimestamp } from '../../lib/formatters.js';
import {
  applyThemeToDom,
  resolveInitialTheme,
  saveThemePreference,
  subscribeToSystemThemeChange,
} from '../../lib/theme.js';
import { Modal } from '../ui/Modal.jsx';

export const DEFAULT_GLASSY_BACKDROP =
  'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=2000&q=80';

export const USER_DOCK_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { to: '/market', label: 'Markets', short: 'Markets', icon: TrendingUp },
  { to: '/terminal', label: 'Terminal', short: 'Trade', icon: Activity },
  { to: '/portfolio', label: 'Portfolio', short: 'Portfolio', icon: Briefcase },
  { to: '/watchlist', label: 'Watchlist', short: 'Watch', icon: Star },
  { to: '/orders', label: 'Orders', short: 'Orders', icon: ClipboardList },
  { to: '/history', label: 'History', short: 'History', icon: History },
  { to: '/funds', label: 'Funds', short: 'Funds', icon: Wallet },
  { to: '/profile', label: 'Settings', short: 'Settings', icon: Sliders },
];

export const MOBILE_DOCK_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { to: '/market', label: 'Markets', short: 'Markets', icon: TrendingUp },
  { to: '/terminal', label: 'Terminal', short: 'Trade', icon: Activity },
  { to: '/portfolio', label: 'Portfolio', short: 'Portfolio', icon: Briefcase },
  { to: '/orders', label: 'Orders', short: 'Orders', icon: ClipboardList },
];

export const ADMIN_DOCK_ITEMS = [
  { to: '/admin', label: 'Admin Overview', short: 'Admin', icon: BarChart3, end: true },
  { to: '/admin/users', label: 'Users', short: 'Users', icon: Users },
  { to: '/admin/stocks', label: 'Stocks', short: 'Stocks', icon: TrendingUp },
  { to: '/admin/orders', label: 'Orders', short: 'Orders', icon: ClipboardList },
  { to: '/admin/audit', label: 'Audit Logs', short: 'Audit', icon: ShieldAlert },
  { to: '/dashboard', label: 'Trading App', short: 'TradeX', icon: LayoutDashboard },
];

const MOBILE_ADMIN_ITEMS = ADMIN_DOCK_ITEMS.slice(0, 5);

const SECTION_PROMPTS = [
  { prefix: '/dashboard', prompt: 'Overview of equity, watchlist, and live movers.' },
  { prefix: '/market', prompt: 'Explore simulated US equities and market movers.' },
  { prefix: '/terminal', prompt: 'Execute market and limit orders on TradeX.' },
  { prefix: '/stocks', prompt: 'Inspect intraday candles and quote depth.' },
  { prefix: '/portfolio', prompt: 'Review open positions, allocation, and cost basis.' },
  { prefix: '/positions', prompt: 'Review open positions, allocation, and cost basis.' },
  { prefix: '/watchlist', prompt: 'Track priority tickers and quick alerts.' },
  { prefix: '/orders', prompt: 'Manage open limit orders and recent fills.' },
  { prefix: '/history', prompt: 'Audit cash deposits, trades, and ledger entries.' },
  { prefix: '/funds', prompt: 'Add virtual cash or inspect buying power.' },
  { prefix: '/referral', prompt: 'Share invite links and track bonus credits.' },
  { prefix: '/profile', prompt: 'Configure theme, alerts, and account security.' },
  { prefix: '/admin', prompt: 'Monitor platform users, halts, and audit events.' },
];

function resolveSectionPrompt(pathname) {
  const match = SECTION_PROMPTS.find((entry) => pathname.startsWith(entry.prefix));
  return match ? match.prompt : 'Search symbols or jump to any section...';
}

/**
 * Full-screen architectural studio background photo with warm sepia glass tint and optional reading scrim.
 */
export function GlassyBackdrop({ backgroundImage = DEFAULT_GLASSY_BACKDROP, dimmed = false }) {
  const imgRef = useRef(null);

  useEffect(() => {
    imgRef.current?.setAttribute('fetchpriority', 'high');
  }, []);

  return (
    <div data-testid="glassy-backdrop" data-dimmed={dimmed ? 'true' : 'false'}>
      <img
        ref={imgRef}
        className="gd-background"
        src={backgroundImage}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
      />
      <div className="gd-backdrop-tint" aria-hidden="true" />
      {dimmed ? (
        <div className="gd-backdrop-scrim" data-testid="glassy-bg-scrim" aria-hidden="true" />
      ) : null}
    </div>
  );
}

function FloatingDock({ items, side = false, pathname }) {
  const navRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    const container = navRef.current;
    const indicator = markerRef.current;
    if (!container || !indicator) return undefined;

    const syncIndicator = () => {
      const current = container.querySelector('[aria-current="page"]');
      if (!current) {
        indicator.dataset.ready = 'false';
        return;
      }
      indicator.style.width = `${current.offsetWidth}px`;
      indicator.style.height = `${current.offsetHeight}px`;
      indicator.style.transform = `translate(${current.offsetLeft}px, ${current.offsetTop}px)`;
      indicator.dataset.ready = 'true';
    };

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncIndicator) : undefined;
    if (observer) {
      observer.observe(container);
      container.querySelectorAll('a').forEach((link) => observer.observe(link));
    }
    syncIndicator();
    return () => observer?.disconnect();
  }, [pathname, items]);

  return (
    <nav
      ref={navRef}
      className={side ? 'gd-dock gd-dock-side' : 'gd-dock gd-dock-bottom'}
      aria-label={side ? 'Workspace navigation' : 'Mobile navigation'}
    >
      <span ref={markerRef} className="gd-dock-indicator" aria-hidden="true" />
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink key={item.to} to={item.to} end={Boolean(item.end)} aria-label={item.label}>
            <Icon aria-hidden="true" />
            <span className="gd-dock-text" aria-hidden="true">
              {item.label}
            </span>
            <span className="gd-dock-short" aria-hidden="true">
              {item.short}
            </span>
            {side ? (
              <span className="gd-dock-tip" aria-hidden="true">
                {item.label}
              </span>
            ) : null}
          </NavLink>
        );
      })}
    </nav>
  );
}

function WorkspaceMarketPill({ marketStatus }) {
  if (!marketStatus) return null;
  const { isOpen, label, source, asOf } = marketStatus;
  const dotClass =
    isOpen === null ? 'bg-content-muted' : isOpen ? 'bg-gain animate-pulse' : 'bg-warn';
  const asOfLabel = asOf ? formatTimestamp(asOf) : '';
  const titleText = [label, source ? `Source: ${source}` : null, asOfLabel]
    .filter((v) => v && v !== '—')
    .join(' · ');

  return (
    <div
      title={titleText}
      className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-[var(--gd-line)] bg-[var(--gd-inner)] px-3 py-1.5 text-[11px] font-semibold text-content-primary"
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

function MenuDropdownPanel({ user, onCloseMenu, onLogout }) {
  return (
    <div
      role="menu"
      className="gd-panel absolute right-0 z-50 mt-2 w-56 bg-[var(--gd-surface)] p-2 text-xs text-content-primary shadow-xl"
    >
      <div className="gd-panel-subtle mb-2 px-3 py-2.5">
        <p className="truncate font-bold text-content-primary">
          {user?.displayName || user?.name || 'Trader'}
        </p>
        <p className="truncate text-[11px] text-content-muted">@{user?.username || 'user'}</p>
        <span className="mt-1.5 inline-block rounded-full bg-[var(--gd-raised)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-brand">
          {user?.role || 'USER'}
        </span>
      </div>

      <div className="space-y-1">
        <Link
          role="menuitem"
          to="/watchlist"
          onClick={onCloseMenu}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-content-secondary hover:bg-[var(--gd-inner)] hover:text-content-primary md:hidden"
        >
          <Star className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Watchlist</span>
        </Link>
        <Link
          role="menuitem"
          to="/history"
          onClick={onCloseMenu}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-content-secondary hover:bg-[var(--gd-inner)] hover:text-content-primary md:hidden"
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          <span>History</span>
        </Link>
        <Link
          role="menuitem"
          to="/funds"
          onClick={onCloseMenu}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-content-secondary hover:bg-[var(--gd-inner)] hover:text-content-primary"
        >
          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Deposit &amp; Funds</span>
        </Link>
        <Link
          role="menuitem"
          to="/referral"
          onClick={onCloseMenu}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-content-secondary hover:bg-[var(--gd-inner)] hover:text-content-primary"
        >
          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Referrals</span>
        </Link>
        <Link
          role="menuitem"
          to="/profile"
          onClick={onCloseMenu}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-content-secondary hover:bg-[var(--gd-inner)] hover:text-content-primary"
        >
          <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Account Settings</span>
        </Link>
        {user?.role === 'ADMIN' ? (
          <Link
            role="menuitem"
            to="/admin"
            onClick={onCloseMenu}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-brand hover:bg-[var(--gd-inner)]"
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Admin Console</span>
          </Link>
        ) : null}
        <button
          role="menuitem"
          type="button"
          onClick={() => {
            onCloseMenu();
            onLogout?.();
          }}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 font-semibold text-loss-text hover:bg-loss-surface"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}

function ShellUserMenu({ user, userInitials, isOpen, setIsOpen, onLogout, menuRef }) {
  const displayLabel = user?.displayName || user?.username || 'Trader';
  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label="Account menu"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex h-10 items-center gap-2 rounded-full border border-[var(--gd-line)] bg-[var(--gd-inner)] px-1.5 pr-2.5 text-xs font-semibold text-content-primary transition-colors hover:bg-[var(--gd-raised)]"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--gd-pick)] text-[11px] font-extrabold text-[var(--gd-pick-ink)]">
          {userInitials}
        </span>
        <span className="hidden sm:inline max-w-[96px] truncate">{displayLabel}</span>
        <ChevronDown className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
      </button>

      {isOpen ? (
        <MenuDropdownPanel user={user} onCloseMenu={() => setIsOpen(false)} onLogout={onLogout} />
      ) : null}
    </div>
  );
}

function GlassyTopBar({
  workspaceName,
  subtitle,
  promptText,
  onOpenSearch,
  marketStatus,
  cashState,
  theme,
  onToggleTheme,
  hasUnreadNotices,
  onOpenNotifications,
  user,
  userInitials,
  userDropdownOpen,
  setUserDropdownOpen,
  onLogout,
  userMenuRef,
}) {
  return (
    <header className="gd-top">
      <div className="gd-brand">
        <Link to="/dashboard" className="flex min-w-0 items-center gap-2.5">
          <span className="gd-logo" aria-hidden="true">
            <Triangle aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <strong className="truncate">{workspaceName}</strong>
            <small className="truncate">{subtitle}</small>
          </span>
        </Link>
      </div>

      <button
        type="button"
        className="gd-ask"
        aria-label="Search symbols or jump to page"
        onClick={onOpenSearch}
      >
        <span className="gd-orb" aria-hidden="true" />
        <span className="gd-prompt">{promptText}</span>
        <Search className="gd-ask-search" aria-hidden="true" />
      </button>

      <div className="gd-top-actions">
        <WorkspaceMarketPill marketStatus={marketStatus} />

        {cashState ? (
          <Link
            to="/portfolio"
            title="Available virtual buying power"
            className="hidden md:inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--gd-line)] bg-[var(--gd-inner)] px-3 text-xs font-bold text-content-primary transition-colors hover:bg-[var(--gd-raised)]"
          >
            <Wallet className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            {cashState.isLoading ? (
              <span
                className="h-3.5 w-14 animate-pulse rounded bg-[var(--gd-track)]"
                aria-label="Loading cash"
              />
            ) : (
              <span className="tabular-nums">
                {cashState.amount !== null ? formatMoneyDisplay(cashState.amount, 2) : '—'}
              </span>
            )}
          </Link>
        ) : null}

        <button
          type="button"
          className="gd-icon-button"
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </button>

        <button
          type="button"
          className="gd-icon-button gd-notices"
          aria-label="Notifications"
          onClick={onOpenNotifications}
        >
          <Bell aria-hidden="true" />
          {hasUnreadNotices ? <i aria-hidden="true" /> : null}
        </button>

        {user ? (
          <ShellUserMenu
            user={user}
            userInitials={userInitials}
            isOpen={userDropdownOpen}
            setIsOpen={setUserDropdownOpen}
            onLogout={onLogout}
            menuRef={userMenuRef}
          />
        ) : null}
      </div>
    </header>
  );
}

function NotificationsModal({ isOpen, onClose, marketStatus, realtimeStatus, isOnline, userRole }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Workspace Notices"
      description="Live market simulation and session updates"
      maxWidth="max-w-md"
    >
      <div className="space-y-3 text-xs">
        <div className="gd-panel-subtle p-3.5">
          <p className="font-bold text-content-primary">
            Market Status: {marketStatus?.label || 'Paper Simulation'}
          </p>
          <p className="mt-1 text-content-secondary">
            Quotes and order executions run in virtual USD paper-trading mode.
          </p>
        </div>
        <div className="gd-panel-subtle p-3.5">
          <p className="font-bold text-content-primary">
            Realtime Feed:{' '}
            {!isOnline ? 'Offline' : realtimeStatus === 'connected' ? 'Connected' : realtimeStatus}
          </p>
          <p className="mt-1 text-content-secondary">
            Use Ctrl+K (or the top search bar) to jump to any symbol or workspace page.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link to="/watchlist" onClick={onClose} className="gd-secondary">
            Watchlist
          </Link>
          <Link to="/orders" onClick={onClose} className="gd-secondary">
            Open Orders
          </Link>
          {userRole === 'ADMIN' ? (
            <Link to="/admin" onClick={onClose} className="gd-primary">
              Admin Console
            </Link>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

function resolveShellMeta({ pathname, subtitle, userRole, readNotices, isOnline, realtimeStatus }) {
  const isAdminPath = pathname.startsWith('/admin');
  const sideNavItems = isAdminPath ? ADMIN_DOCK_ITEMS : USER_DOCK_ITEMS;
  const bottomNavItems = isAdminPath ? MOBILE_ADMIN_ITEMS : MOBILE_DOCK_ITEMS;
  const resolvedSubtitle = subtitle || (userRole === 'ADMIN' ? 'Admin Desk' : 'Paper Workspace');
  const hasUnread = !readNotices || !isOnline || realtimeStatus === 'disconnected';
  return { sideNavItems, bottomNavItems, resolvedSubtitle, hasUnread };
}

/**
 * Shared spatial frosted-glass shell with studio photo backdrop, floating top bar, and NavLink docks.
 */
export function GlassyShell({
  children,
  workspaceName = 'TRADEX',
  subtitle,
  theme = 'dark',
  onToggleTheme,
  onOpenSearch,
  marketStatus,
  cashState,
  user,
  userInitials = 'TR',
  userDropdownOpen = false,
  setUserDropdownOpen,
  onLogout,
  userMenuRef,
  realtimeStatus = 'connected',
  isOnline = true,
  dimmed = false,
  backgroundImage = DEFAULT_GLASSY_BACKDROP,
  topBanner,
  panelFrost = 14,
}) {
  const { pathname } = useLocation();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readNotices, setReadNotices] = useState(false);

  const meta = resolveShellMeta({
    pathname,
    subtitle,
    userRole: user?.role,
    readNotices,
    isOnline,
    realtimeStatus,
  });

  return (
    <div
      data-testid="glassy-shell"
      data-theme={theme}
      className="gd-app"
      style={{ '--gd-panel-frost': `${panelFrost}px` }}
    >
      <GlassyBackdrop backgroundImage={backgroundImage} dimmed={dimmed} />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-[var(--gd-primary)] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-[var(--gd-primary-ink)] shadow-lg"
      >
        Skip to content
      </a>

      {topBanner}

      <div className="gd-surround">
        <GlassyTopBar
          workspaceName={workspaceName}
          subtitle={meta.resolvedSubtitle}
          promptText={resolveSectionPrompt(pathname)}
          onOpenSearch={onOpenSearch}
          marketStatus={marketStatus}
          cashState={cashState}
          theme={theme}
          onToggleTheme={onToggleTheme}
          hasUnreadNotices={meta.hasUnread}
          onOpenNotifications={() => {
            setReadNotices(true);
            setNotificationsOpen(true);
          }}
          user={user}
          userInitials={userInitials}
          userDropdownOpen={userDropdownOpen}
          setUserDropdownOpen={setUserDropdownOpen}
          onLogout={onLogout}
          userMenuRef={userMenuRef}
        />

        <div className="gd-stage-wrap">
          <FloatingDock items={meta.sideNavItems} side pathname={pathname} />

          <main id="main-content" className="gd-stage">
            <div className="gd-stage-scroll">{children ?? <Outlet />}</div>
          </main>

          <FloatingDock items={meta.bottomNavItems} pathname={pathname} />
        </div>

        <footer className="gd-footer">
          <span>TradeX Paper Trading Simulator · Educational Use Only</span>
          <a
            href="https://unsplash.com/s/photos/minimalist-living-room"
            target="_blank"
            rel="noreferrer"
          >
            Backdrop photo on Unsplash
            <ArrowUpRight aria-hidden="true" />
          </a>
        </footer>
      </div>

      <NotificationsModal
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        marketStatus={marketStatus}
        realtimeStatus={realtimeStatus}
        isOnline={isOnline}
        userRole={user?.role}
      />
    </div>
  );
}

function useStandaloneTheme(controlledTheme, onControlledToggle) {
  const [localTheme, setLocalTheme] = useState(() => resolveInitialTheme());
  const isControlled = controlledTheme !== undefined;
  const activeTheme = isControlled ? controlledTheme : localTheme;

  useEffect(() => {
    if (!isControlled) applyThemeToDom(localTheme);
  }, [isControlled, localTheme]);

  useEffect(() => {
    if (isControlled) return undefined;
    return subscribeToSystemThemeChange((next) => setLocalTheme(next));
  }, [isControlled]);

  const handleToggle = () => {
    if (onControlledToggle) {
      onControlledToggle();
      return;
    }
    const next = activeTheme === 'dark' ? 'light' : 'dark';
    setLocalTheme(next);
    saveThemePreference(next);
  };

  return { activeTheme, handleToggle };
}

/**
 * Public / auth frosted-glass container using the same backdrop & studio surface without navigation docks.
 */
export function GlassyAuthShell({
  children,
  theme,
  onToggleTheme,
  headerActions,
  topBanner,
  subtitle = 'US Paper Simulator',
  panelFrost = 14,
}) {
  const { activeTheme, handleToggle } = useStandaloneTheme(theme, onToggleTheme);

  return (
    <div
      data-testid="glassy-auth-shell"
      data-theme={activeTheme}
      className="gd-app"
      style={{ '--gd-panel-frost': `${panelFrost}px` }}
    >
      <GlassyBackdrop />
      {topBanner}

      <div className="gd-surround">
        <header className="gd-top">
          <div className="gd-brand">
            <Link to="/" className="flex min-w-0 items-center gap-2.5">
              <span className="gd-logo" aria-hidden="true">
                <Triangle aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <strong className="truncate">TRADEX</strong>
                <small className="truncate">{subtitle}</small>
              </span>
            </Link>
          </div>

          <div className="hidden sm:flex items-center justify-center text-xs font-semibold text-content-muted">
            Simulated US Equities · Virtual USD
          </div>

          <div className="gd-top-actions">
            <button
              type="button"
              className="gd-icon-button"
              aria-label={`Switch to ${activeTheme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${activeTheme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={handleToggle}
            >
              {activeTheme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
            {headerActions}
          </div>
        </header>

        <div className="gd-stage-wrap">
          <main id="main-content" className="gd-stage">
            <div className="gd-stage-scroll !min-h-0">{children}</div>
          </main>
        </div>

        <footer className="gd-footer">
          <span>TradeX Paper Trading Simulator · Educational Use Only</span>
          <a
            href="https://unsplash.com/s/photos/minimalist-living-room"
            target="_blank"
            rel="noreferrer"
          >
            Backdrop photo on Unsplash
            <ArrowUpRight aria-hidden="true" />
          </a>
        </footer>
      </div>
    </div>
  );
}

export default GlassyShell;

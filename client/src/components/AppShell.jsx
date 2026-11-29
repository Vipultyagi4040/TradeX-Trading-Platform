import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  ChevronDown,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldAlert,
  Sliders,
  Star,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import {
  getBoundApiClient,
  useGetMarketStatusQuery,
  useGetPortfolioSummaryQuery,
  useUpdateMeMutation,
} from '../app/api.js';
import { clearCredentials, setUser } from '../features/auth/authSlice.js';
import { selectRealtimeStatus } from '../features/realtime/realtimeSlice.js';
import { addToast } from '../features/ui/toastSlice.js';
import { formatMoneyDisplay, formatTimestamp } from '../lib/formatters.js';
import { extractMarketStatus } from '../lib/marketStatus.js';
import { useRealtimeConnection } from '../lib/socketClient.js';
import {
  applyThemeToDom,
  getStoredTheme,
  resolveInitialTheme,
  saveThemePreference,
  subscribeToSystemThemeChange,
  THEME_CHANGE_EVENT,
} from '../lib/theme.js';
import { AppSpaceBackground } from './AppSpaceBackground.jsx';
import { DisclaimerBanner } from './DisclaimerBanner.jsx';
import { CommandPalette } from './ui/CommandPalette.jsx';
import { Modal } from './ui/Modal.jsx';

const USER_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/market', label: 'Markets', icon: TrendingUp },
  { to: '/terminal', label: 'Terminal', icon: Activity },
  { to: '/portfolio', label: 'Portfolio', icon: Briefcase },
  { to: '/watchlist', label: 'Watchlist', icon: Star },
  { to: '/orders', label: 'Orders', icon: ClipboardList },
  { to: '/history', label: 'History', icon: History },
  { to: '/profile', label: 'Settings', icon: Sliders },
];

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: BarChart3 },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/stocks', label: 'Stocks', icon: TrendingUp },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/audit', label: 'Audit Logs', icon: ShieldAlert },
];

function NavLinkRow({ item, collapsed, onNavigate }) {
  const Icon = item.icon;
  return (
    <li>
      <NavLink
        to={item.to}
        end={item.to === '/admin'}
        onClick={onNavigate}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          `skeuo-nav-item group flex items-center rounded-xl text-xs ${
            collapsed ? 'justify-center p-1.5' : 'justify-between gap-2.5 px-2.5 py-2'
          } ${
            isActive
              ? 'skeuo-nav-item-active font-semibold'
              : 'font-medium text-content-secondary hover:text-content-primary'
          }`
        }
      >
        {({ isActive }) => (
          <>
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className={`skeuo-nav-socket flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  isActive
                    ? 'skeuo-nav-socket-active'
                    : 'text-content-muted group-hover:text-content-primary'
                }`}
                aria-hidden="true"
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </span>
            {!collapsed && isActive ? (
              <span className="skeuo-nav-led shrink-0" aria-hidden="true" />
            ) : null}
          </>
        )}
      </NavLink>
    </li>
  );
}

function NavItemList({ items, collapsed = false, onNavigate }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <NavLinkRow key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
      ))}
    </ul>
  );
}

function ConnectionStatusBanner({ realtimeStatus, isOnline }) {
  if (isOnline && (realtimeStatus === 'connected' || realtimeStatus === 'idle')) {
    return null;
  }

  const label = !isOnline
    ? 'Offline — network connection unavailable. Live quotes and order pushes are paused.'
    : realtimeStatus === 'disconnected'
      ? 'Real-time feed disconnected. Showing latest fetched market snapshots.'
      : 'Reconnecting to live market stream...';

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 border-b border-warn-border bg-warn-surface px-4 py-1.5 text-xs font-medium text-warn-text"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

function LogoutConfirmModal({ isOpen, isBusy, user, userInitials, onCancel, onConfirm }) {
  const displayName = user?.displayName || user?.name || 'Trader';
  const username = user?.username || 'user';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title="Sign out of TradeX?"
      description="Close this authenticated session"
      maxWidth="max-w-sm"
      preventClose={isBusy}
    >
      <div className="space-y-4">
        <div className="liquid-glass-subtle flex items-center gap-3 rounded-xl p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-border bg-brand-surface text-xs font-bold text-brand">
            {userInitials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-content-primary">{displayName}</p>
            <p className="truncate text-[11px] text-content-muted">@{username}</p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-content-secondary">
          Any open limit orders will remain active on the simulator. Your session cookie and
          in-memory access token will be cleared.
        </p>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="royal-btn-secondary px-4 py-2.5 text-xs font-semibold text-content-primary disabled:opacity-50"
          >
            Stay signed in
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className="royal-btn-danger-pill inline-flex items-center justify-center gap-1.5 bg-loss px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isBusy ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

function UserMenuDropdown({ user, userInitials, isOpen, setIsOpen, onLogout, userMenuRef }) {
  return (
    <div className="relative" ref={userMenuRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-xl liquid-glass-subtle p-1 pr-2.5 text-xs text-content-primary hover:border-border-strong transition-colors"
      >
        <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-surface text-[11px] font-bold text-brand">
          {userInitials}
        </div>
        <span className="hidden sm:inline font-medium text-content-primary truncate max-w-[100px]">
          {user?.displayName || user?.username || 'Trader'}
        </span>
        <ChevronDown className="h-3 w-3 text-content-muted" aria-hidden="true" />
      </button>

      {isOpen ? (
        <div
          role="menu"
          className="liquid-glass-hero absolute right-0 mt-2 w-56 rounded-xl p-2 text-xs text-content-primary shadow-xl z-50"
        >
          <div className="liquid-glass-subtle rounded-xl px-3 py-2.5 mb-2">
            <p className="font-semibold text-content-primary truncate">
              {user?.displayName || user?.name || 'Trader'}
            </p>
            <p className="text-[11px] text-content-muted truncate">@{user?.username || 'user'}</p>
            <span className="mt-1.5 inline-block rounded-md border border-brand-border bg-brand-surface px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand">
              {user?.role || 'USER'}
            </span>
          </div>

          <div className="space-y-1">
            <Link
              role="menuitem"
              to="/profile"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-content-secondary hover:bg-[var(--glass-bg-hover)] hover:text-content-primary transition-colors"
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Account Settings</span>
            </Link>

            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setIsOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-loss-text hover:bg-loss-surface transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MarketStatusPill({ marketStatus }) {
  const { isOpen, label, source, asOf, canTradeAfterHours } = marketStatus;
  const dotClass =
    isOpen === null ? 'bg-content-muted' : isOpen ? 'bg-gain animate-pulse' : 'bg-warn';
  const pillStyle =
    isOpen === null
      ? 'liquid-glass-subtle text-content-secondary'
      : isOpen
        ? 'border-gain-border bg-gain-surface backdrop-blur-md text-gain-text'
        : 'liquid-glass-subtle text-content-secondary';
  const formattedTime = asOf ? formatTimestamp(asOf) : '';
  const closedNote = canTradeAfterHours
    ? 'Market session closed — Paper Trading Simulation Mode enabled (SIMULATED fills)'
    : 'Market session closed — limit orders accepted';
  const titleText = [
    isOpen === null
      ? 'Checking market session status'
      : isOpen
        ? 'Market session open (simulated)'
        : closedNote,
    source ? `Source: ${source}` : null,
    formattedTime && formattedTime !== '—' ? `As of ${formattedTime}` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div
      title={titleText}
      className={`hidden md:flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${pillStyle}`}
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
      {isOpen === false && canTradeAfterHours ? (
        <span className="rounded bg-sim-surface px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sim-text">
          SIM
        </span>
      ) : null}
    </div>
  );
}

function TopbarTools({
  marketStatus,
  cashState,
  theme,
  onToggleTheme,
  user,
  userInitials,
  userDropdownOpen,
  setUserDropdownOpen,
  onLogout,
  userMenuRef,
}) {
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <MarketStatusPill marketStatus={marketStatus} />

      <Link
        to="/portfolio"
        title="Available virtual buying power"
        className="flex items-center gap-1.5 rounded-full liquid-glass-subtle px-3.5 py-1.5 text-xs transition-colors hover:border-brand-border"
      >
        <Wallet className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
        <span className="hidden sm:inline text-content-muted text-[11px]">Cash:</span>
        {cashState.isLoading ? (
          <span
            className="h-3.5 w-16 animate-pulse rounded bg-app-subtle"
            aria-label="Loading cash"
          />
        ) : (
          <span className="font-display font-bold text-content-primary tabular-nums">
            {cashState.amount !== null ? formatMoneyDisplay(cashState.amount, 2) : 'Unavailable'}
          </span>
        )}
      </Link>

      <button
        type="button"
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        onClick={onToggleTheme}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full liquid-glass-subtle text-content-primary hover:border-brand-border transition-colors"
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4 text-warn-text" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-brand" aria-hidden="true" />
        )}
      </button>

      <UserMenuDropdown
        user={user}
        userInitials={userInitials}
        isOpen={userDropdownOpen}
        setIsOpen={setUserDropdownOpen}
        onLogout={onLogout}
        userMenuRef={userMenuRef}
      />
    </div>
  );
}

function MobileBottomNav({ mobileMenuOpen, onOpenMenu }) {
  return (
    <nav
      aria-label="Quick mobile bar"
      className="liquid-glass-chrome fixed bottom-2 left-3 right-3 z-30 flex justify-around rounded-xl border border-border-strong py-2 text-[11px] text-content-muted shadow-xl lg:hidden"
    >
      <NavLink
        to="/dashboard"
        className={({ isActive }) =>
          `flex flex-col items-center gap-1 px-3 py-1 transition-colors ${
            isActive ? 'text-brand font-semibold' : 'hover:text-content-primary'
          }`
        }
      >
        <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
        <span>Home</span>
      </NavLink>
      <NavLink
        to="/market"
        className={({ isActive }) =>
          `flex flex-col items-center gap-1 px-3 py-1 transition-colors ${
            isActive ? 'text-brand font-semibold' : 'hover:text-content-primary'
          }`
        }
      >
        <TrendingUp className="h-4 w-4" aria-hidden="true" />
        <span>Markets</span>
      </NavLink>
      <NavLink
        to="/terminal"
        className={({ isActive }) =>
          `flex flex-col items-center gap-1 px-3 py-1 transition-colors ${
            isActive ? 'text-brand font-semibold' : 'hover:text-content-primary'
          }`
        }
      >
        <Activity className="h-4 w-4" aria-hidden="true" />
        <span>Trade</span>
      </NavLink>
      <NavLink
        to="/portfolio"
        className={({ isActive }) =>
          `flex flex-col items-center gap-1 px-3 py-1 transition-colors ${
            isActive ? 'text-brand font-semibold' : 'hover:text-content-primary'
          }`
        }
      >
        <Briefcase className="h-4 w-4" aria-hidden="true" />
        <span>Portfolio</span>
      </NavLink>
      <button
        type="button"
        aria-expanded={mobileMenuOpen}
        aria-controls="mobile-navigation-drawer"
        onClick={onOpenMenu}
        className="flex flex-col items-center gap-1 px-3 py-1 hover:text-content-primary"
      >
        <Menu className="h-4 w-4" aria-hidden="true" />
        <span>Menu</span>
      </button>
    </nav>
  );
}

function SidebarBrand({ sidebarCollapsed, user }) {
  if (sidebarCollapsed) {
    return (
      <Link to="/dashboard" className="font-display mx-auto text-base font-extrabold text-brand">
        TX
      </Link>
    );
  }
  return (
    <Link to="/dashboard" className="flex items-center gap-2">
      <span className="font-display text-lg font-extrabold tracking-tight text-content-primary">
        Trade<span className="text-brand">X</span>
      </span>
      <span className="rounded-full liquid-glass-subtle px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
        {user?.role || 'SIM'}
      </span>
    </Link>
  );
}

function SidebarFooter({ sidebarCollapsed, user, userInitials, onLogout }) {
  if (sidebarCollapsed) {
    return (
      <div className="border-t border-border-subtle p-2.5">
        <button
          type="button"
          onClick={onLogout}
          title="Sign out"
          aria-label="Sign out"
          className="flex w-full justify-center rounded-xl liquid-glass-subtle p-2.5 text-loss-text hover:bg-loss-surface transition-colors"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const name = user?.displayName || user?.name || 'Trader';
  const uname = user?.username || 'user';

  return (
    <div className="border-t border-border-subtle p-2.5">
      <div className="liquid-glass-subtle flex items-center justify-between rounded-xl p-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-surface text-xs font-bold text-brand">
            {userInitials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-content-primary">{name}</p>
            <p className="truncate text-[11px] text-content-muted">@{uname}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Sign out"
          aria-label="Sign out"
          className="rounded-xl p-2 text-loss-text hover:bg-loss-surface transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function DesktopSidebar({ sidebarCollapsed, toggleSidebar, user, userInitials, onLogout }) {
  return (
    <aside
      className={`liquid-glass-chrome hidden flex-col border-r border-border-subtle text-content-primary transition-all duration-200 lg:flex ${
        sidebarCollapsed ? 'w-16' : 'w-60'
      }`}
    >
      <div className="flex h-14 items-center justify-between border-b border-border-subtle px-3.5">
        <SidebarBrand sidebarCollapsed={sidebarCollapsed} user={user} />
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="rounded-lg p-1.5 text-content-muted hover:bg-[var(--glass-bg-hover)] hover:text-content-primary transition-colors"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-6 overflow-y-auto px-2.5 py-3">
        <div>
          {!sidebarCollapsed ? (
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
              Trading
            </p>
          ) : null}
          <NavItemList items={USER_NAV} collapsed={sidebarCollapsed} />
        </div>

        {user?.role === 'ADMIN' ? (
          <div>
            {!sidebarCollapsed ? (
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                Administration
              </p>
            ) : null}
            <NavItemList items={ADMIN_NAV} collapsed={sidebarCollapsed} />
          </div>
        ) : null}
      </nav>

      <SidebarFooter
        sidebarCollapsed={sidebarCollapsed}
        user={user}
        userInitials={userInitials}
        onLogout={onLogout}
      />
    </aside>
  );
}

function AppShellHeader({
  mobileMenuOpen,
  setMobileMenuOpen,
  setCommandPaletteOpen,
  marketStatus,
  cashState,
  theme,
  onToggleTheme,
  user,
  userInitials,
  userDropdownOpen,
  setUserDropdownOpen,
  onLogout,
  userMenuRef,
}) {
  return (
    <header className="liquid-glass-chrome sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border-subtle px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation-drawer"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="rounded-lg p-1.5 text-content-secondary hover:bg-[var(--glass-bg-hover)] hover:text-content-primary lg:hidden"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>

        <Link
          to="/dashboard"
          className="font-display text-base font-extrabold text-content-primary lg:hidden"
        >
          Trade<span className="text-brand">X</span>
        </Link>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden sm:flex items-center gap-2.5 rounded-full liquid-glass-subtle px-3.5 py-1.5 text-xs text-content-muted transition-colors hover:border-border-strong hover:text-content-primary"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Search symbols or jump to page...</span>
          <kbd className="ml-2 rounded liquid-glass-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold text-content-secondary">
            Ctrl K
          </kbd>
        </button>
      </div>

      <TopbarTools
        marketStatus={marketStatus}
        cashState={cashState}
        theme={theme}
        onToggleTheme={onToggleTheme}
        user={user}
        userInitials={userInitials}
        userDropdownOpen={userDropdownOpen}
        setUserDropdownOpen={setUserDropdownOpen}
        onLogout={onLogout}
        userMenuRef={userMenuRef}
      />
    </header>
  );
}

function MobileMenuDrawer({ mobileMenuOpen, setMobileMenuOpen, setCommandPaletteOpen, user }) {
  if (!mobileMenuOpen) return null;
  return (
    <nav
      id="mobile-navigation-drawer"
      aria-label="Mobile navigation"
      className="liquid-glass-chrome border-b border-border-subtle p-4 shadow-lg lg:hidden"
    >
      <div className="mb-4">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setCommandPaletteOpen(true);
          }}
          className="flex w-full items-center gap-2.5 rounded-xl liquid-glass-subtle px-3 py-2 text-xs text-content-muted"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>Search symbols or pages...</span>
        </button>
      </div>

      <div>
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
          Trading
        </p>
        <NavItemList items={USER_NAV} onNavigate={() => setMobileMenuOpen(false)} />
      </div>

      {user?.role === 'ADMIN' ? (
        <div className="mt-4 border-t border-border-subtle pt-3">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
            Administration
          </p>
          <NavItemList items={ADMIN_NAV} onNavigate={() => setMobileMenuOpen(false)} />
        </div>
      ) : null}
    </nav>
  );
}

function getInitialOnline() {
  return typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true;
}

function getStoredSidebar() {
  try {
    return localStorage.getItem('tradex:sidebar_collapsed') === 'true';
  } catch {
    return false;
  }
}

function isTestEnv() {
  return typeof globalThis.process !== 'undefined' && globalThis.process.env?.NODE_ENV === 'test';
}

function extractCashState(portfolioData, isLoading) {
  const d = portfolioData?.data;
  if (d?.summary?.availableCash !== undefined) {
    return { isLoading: false, amount: d.summary.availableCash };
  }
  if (d?.cashBalance !== undefined) {
    return { isLoading: false, amount: d.cashBalance };
  }
  if (isLoading) return { isLoading: true, amount: null };
  return { isLoading: false, amount: null };
}

function getUserInitials(user) {
  const name = user?.displayName || user?.name || user?.username || 'Trader';
  return (
    name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'TR'
  );
}

function useWindowShortcut(setOpen, onEscapeMenus) {
  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        onEscapeMenus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setOpen, onEscapeMenus]);
}

function useClickOutside(ref, isOpen, onClose) {
  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        onClose();
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClick);
    }
    return () => document.removeEventListener('mousedown', handleClick);
  }, [ref, isOpen, onClose]);
}

const DATA_HEAVY_PREFIXES = [
  '/terminal',
  '/orders',
  '/history',
  '/portfolio',
  '/positions',
  '/stocks',
];

export function AppShell() {
  const store = useStore();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isDataHeavyRoute = DATA_HEAVY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const user = useSelector((state) => state.auth.user);
  const accessToken = useSelector((state) => state.auth.accessToken);
  const realtimeStatus = useSelector(selectRealtimeStatus);

  const [isOnline, setIsOnline] = useState(getInitialOnline);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const userMenuRef = useRef(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(getStoredSidebar);
  const [theme, setTheme] = useState(() => resolveInitialTheme(user?.preferences?.theme));
  const [updateMe] = useUpdateMeMutation();

  const isTest = isTestEnv();
  const { data: marketStatusData } = useGetMarketStatusQuery(undefined, {
    pollingInterval: isTest ? 0 : 30000,
    skip: isTest,
  });
  const { data: portfolioSummaryData, isLoading: portfolioLoading } = useGetPortfolioSummaryQuery(
    undefined,
    {
      pollingInterval: isTest ? 0 : 15000,
      skip: !accessToken || isTest,
    },
  );

  const marketStatus = extractMarketStatus(marketStatusData);
  const cashState = extractCashState(portfolioSummaryData, portfolioLoading);

  useRealtimeConnection(store, accessToken);
  useWindowShortcut(setCommandPaletteOpen, () => {
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
  });
  useClickOutside(userMenuRef, userDropdownOpen, () => setUserDropdownOpen(false));

  useEffect(() => {
    if (!getStoredTheme() && user?.preferences?.theme) {
      setTheme(user.preferences.theme);
    }
  }, [user?.preferences?.theme]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    const unsubSystem = subscribeToSystemThemeChange((nextTheme) => setTheme(nextTheme));
    const onThemeSync = (e) => {
      const next = e?.detail?.theme;
      if (next === 'dark' || next === 'light') {
        setTheme(next);
      }
    };
    window.addEventListener(THEME_CHANGE_EVENT, onThemeSync);
    return () => {
      unsubSystem();
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeSync);
    };
  }, []);

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tradex:sidebar_collapsed', String(next));
      } catch {
        // Ignore localStorage error
      }
      return next;
    });
  }

  async function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    saveThemePreference(nextTheme);
    if (!user) return;
    dispatch(setUser({ ...user, preferences: { ...user.preferences, theme: nextTheme } }));
    try {
      await updateMe({ preferences: { theme: nextTheme } }).unwrap();
    } catch {
      // Non-blocking
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await getBoundApiClient().post('/auth/logout');
    } catch {
      // Clear session regardless
    } finally {
      setIsLoggingOut(false);
      setLogoutConfirmOpen(false);
      dispatch(clearCredentials());
      dispatch(
        addToast({ type: 'info', title: 'Signed out', message: 'Your session was closed.' }),
      );
      navigate('/login');
    }
  }

  const requestLogout = () => setLogoutConfirmOpen(true);
  const userInitials = getUserInitials(user);

  return (
    <div className="relative flex min-h-screen flex-col bg-app-bg text-content-primary transition-colors">
      <AppSpaceBackground dimmed={isDataHeavyRoute} enabled={theme === 'dark'} />

      <div className="relative z-10 flex min-h-screen flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-3 focus:py-2 focus:text-white shadow-lg"
        >
          Skip to content
        </a>

        <DisclaimerBanner />
        <ConnectionStatusBanner realtimeStatus={realtimeStatus} isOnline={isOnline} />

        <div className="flex flex-1">
          <DesktopSidebar
            sidebarCollapsed={sidebarCollapsed}
            toggleSidebar={toggleSidebar}
            user={user}
            userInitials={userInitials}
            onLogout={requestLogout}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <AppShellHeader
              mobileMenuOpen={mobileMenuOpen}
              setMobileMenuOpen={setMobileMenuOpen}
              setCommandPaletteOpen={setCommandPaletteOpen}
              marketStatus={marketStatus}
              cashState={cashState}
              theme={theme}
              onToggleTheme={toggleTheme}
              user={user}
              userInitials={userInitials}
              userDropdownOpen={userDropdownOpen}
              setUserDropdownOpen={setUserDropdownOpen}
              onLogout={requestLogout}
              userMenuRef={userMenuRef}
            />

            <MobileMenuDrawer
              mobileMenuOpen={mobileMenuOpen}
              setMobileMenuOpen={setMobileMenuOpen}
              setCommandPaletteOpen={setCommandPaletteOpen}
              user={user}
            />

            <main id="main-content" className="flex-1 p-4 pb-24 sm:p-6 lg:pb-8">
              <Outlet />
            </main>

            <MobileBottomNav
              mobileMenuOpen={mobileMenuOpen}
              onOpenMenu={() => setMobileMenuOpen((prev) => !prev)}
            />
          </div>
        </div>
      </div>

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        isAdmin={user?.role === 'ADMIN'}
      />
      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        isBusy={isLoggingOut}
        user={user}
        userInitials={userInitials}
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={handleLogout}
      />
    </div>
  );
}

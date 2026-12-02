import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, WifiOff } from 'lucide-react';
import {
  getBoundApiClient,
  useGetMarketStatusQuery,
  useGetPortfolioSummaryQuery,
  useUpdateMeMutation,
} from '../app/api.js';
import { clearCredentials, setUser } from '../features/auth/authSlice.js';
import { selectRealtimeStatus } from '../features/realtime/realtimeSlice.js';
import { addToast } from '../features/ui/toastSlice.js';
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
import { DisclaimerBanner } from './DisclaimerBanner.jsx';
import { GlassyShell } from './layout/GlassyShell.jsx';
import { CommandPalette } from './ui/CommandPalette.jsx';
import { GlassButton } from './ui/GlassButton.jsx';
import { Modal } from './ui/Modal.jsx';

const DATA_HEAVY_PREFIXES = [
  '/terminal',
  '/orders',
  '/history',
  '/portfolio',
  '/positions',
  '/stocks',
];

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
        <div className="gd-panel-subtle flex items-center gap-3 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--gd-pick)] text-xs font-extrabold text-[var(--gd-pick-ink)]">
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
          <GlassButton variant="secondary" disabled={isBusy} onClick={onCancel}>
            Stay signed in
          </GlassButton>
          <GlassButton variant="sell" disabled={isBusy} onClick={onConfirm} leftIcon={LogOut}>
            {isBusy ? 'Signing out...' : 'Sign out'}
          </GlassButton>
        </div>
      </div>
    </Modal>
  );
}

function getInitialOnline() {
  return typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true;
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

export function AppShell({ children }) {
  const store = useStore();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isDataHeavyRoute = DATA_HEAVY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const user = useSelector((state) => state.auth.user);
  const accessToken = useSelector((state) => state.auth.accessToken);
  const realtimeStatus = useSelector(selectRealtimeStatus);

  const [isOnline, setIsOnline] = useState(getInitialOnline);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const userMenuRef = useRef(null);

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
  useWindowShortcut(setCommandPaletteOpen, () => setUserDropdownOpen(false));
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

  const userInitials = getUserInitials(user);

  return (
    <>
      <GlassyShell
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenSearch={() => setCommandPaletteOpen(true)}
        marketStatus={marketStatus}
        cashState={cashState}
        user={user}
        userInitials={userInitials}
        userDropdownOpen={userDropdownOpen}
        setUserDropdownOpen={setUserDropdownOpen}
        onLogout={() => setLogoutConfirmOpen(true)}
        userMenuRef={userMenuRef}
        realtimeStatus={realtimeStatus}
        isOnline={isOnline}
        dimmed={isDataHeavyRoute}
        topBanner={
          <>
            <DisclaimerBanner />
            <ConnectionStatusBanner realtimeStatus={realtimeStatus} isOnline={isOnline} />
          </>
        }
      >
        {children ?? <Outlet />}
      </GlassyShell>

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
    </>
  );
}

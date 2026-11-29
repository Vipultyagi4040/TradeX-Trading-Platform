import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Bell,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Moon,
  Save,
  Shield,
  Sliders,
  Sun,
  User,
} from 'lucide-react';
import {
  useChangePasswordMutation,
  useGetMarketStatusQuery,
  useGetSessionsQuery,
  useLogoutAllMutation,
  useRevokeSessionMutation,
  useUpdateMeMutation,
} from '../../app/api.js';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { clearCredentials, setUser } from '../../features/auth/authSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractErrorMessage, formatTimestamp } from '../../lib/formatters.js';
import { extractMarketStatus } from '../../lib/marketStatus.js';
import {
  getStoredTheme,
  resolveInitialTheme,
  saveThemePreference,
  THEME_CHANGE_EVENT,
} from '../../lib/theme.js';

function applyDomTheme(nextTheme) {
  saveThemePreference(nextTheme);
}

function ProfileDetailsCard({ user, displayName, setDisplayName, onSave, isUpdating }) {
  return (
    <Card variant="hero" className="col-span-12 lg:col-span-7 p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
          <User className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-content-primary">Profile</h2>
        </div>

        <form onSubmit={onSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-display-name"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Display Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-control liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label
                htmlFor="profile-username"
                className="mb-1.5 block text-xs font-medium text-content-muted"
              >
                Username
              </label>
              <input
                id="profile-username"
                type="text"
                disabled
                value={`@${user?.username || 'user'}`}
                className="w-full rounded-control liquid-glass-subtle px-3.5 py-2 text-sm text-content-muted opacity-75 cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="mb-1.5 block text-xs font-medium text-content-muted"
            >
              Email Address
            </label>
            <input
              id="profile-email"
              type="text"
              disabled
              value={user?.email || ''}
              className="w-full rounded-control liquid-glass-subtle px-3.5 py-2 text-sm text-content-muted opacity-75 cursor-not-allowed"
            />
          </div>

          <div className="pt-2">
            <Button type="submit" variant="primary" size="sm" loading={isUpdating} leftIcon={Save}>
              Save profile
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}

function PreferencesCard({
  theme,
  onThemeChange,
  defaultOrderType,
  setDefaultOrderType,
  afterHoursSimulation,
  setAfterHoursSimulation,
  platformSimEnabled,
  notifications,
  setNotifications,
  onSavePreferences,
  isUpdating,
}) {
  return (
    <Card className="col-span-12 lg:col-span-5 p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
          <Sliders className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-content-primary">Preferences</h2>
        </div>

        <form onSubmit={onSavePreferences} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-content-secondary">
                Appearance
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onThemeChange('dark')}
                  aria-pressed={theme === 'dark'}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold border transition-all ${
                    theme === 'dark'
                      ? 'royal-btn-primary bg-brand text-white border-brand-border'
                      : 'royal-btn-secondary text-content-secondary hover:text-content-primary'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dark</span>
                </button>
                <button
                  type="button"
                  onClick={() => onThemeChange('light')}
                  aria-pressed={theme === 'light'}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold border transition-all ${
                    theme === 'light'
                      ? 'royal-btn-primary bg-brand text-white border-brand-border'
                      : 'royal-btn-secondary text-content-secondary hover:text-content-primary'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Light</span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="pref-default-order-type"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Default Order Type
              </label>
              <select
                id="pref-default-order-type"
                value={defaultOrderType}
                onChange={(e) => setDefaultOrderType(e.target.value)}
                className="w-full rounded-control liquid-glass-subtle px-3 py-2 text-xs font-medium text-content-primary focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none"
              >
                <option value="MARKET">Market Order</option>
                <option value="LIMIT">Limit Order</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl liquid-glass-subtle p-3 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="pref-after-hours-sim"
                className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-content-primary"
              >
                <input
                  id="pref-after-hours-sim"
                  type="checkbox"
                  checked={Boolean(afterHoursSimulation)}
                  onChange={(e) => setAfterHoursSimulation(e.target.checked)}
                  className="rounded border-border-strong text-brand focus:ring-brand"
                />
                <span>Paper Trading Simulation Mode</span>
              </label>
              <Badge variant={platformSimEnabled ? 'purple' : 'neutral'} size="xs">
                {platformSimEnabled ? 'SIMULATED' : 'MARKET HOURS'}
              </Badge>
            </div>
            <p className="pl-6 text-[11px] text-content-muted">
              {platformSimEnabled
                ? 'Allow simulated buy/sell orders using mock market prices when the US exchange is closed.'
                : 'Platform-wide simulation mode is currently disabled; regular US market hours apply.'}
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-content-secondary">
              <Bell className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              <span>Notifications</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3 text-xs">
              {[
                { key: 'orderFills', label: 'Order fills' },
                { key: 'priceAlerts', label: 'Price alerts' },
                { key: 'sessionUpdates', label: 'Market status' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 rounded-xl liquid-glass-subtle px-3 py-2 cursor-pointer text-content-secondary hover:text-content-primary"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(notifications[item.key])}
                    onChange={(e) =>
                      setNotifications((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="rounded border-border-strong text-brand focus:ring-brand"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="pt-1">
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              loading={isUpdating}
              leftIcon={Save}
            >
              Save preferences
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}

function readInitialPreferences(user) {
  const prefs = user?.preferences || {};
  const notif = prefs.notifications || {};
  return {
    displayName: user?.displayName || '',
    theme: resolveInitialTheme(prefs.theme),
    defaultOrderType: prefs.defaultOrderType || 'MARKET',
    afterHoursSimulation: prefs.afterHoursSimulation !== false,
    notifications: {
      orderFills: notif.orderFills ?? true,
      priceAlerts: notif.priceAlerts ?? true,
      sessionUpdates: notif.sessionUpdates ?? false,
    },
  };
}

function ChangePasswordCard({
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  onSubmit,
  isChangingPw,
}) {
  return (
    <Card className="col-span-12 lg:col-span-5 p-6">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
        <KeyRound className="h-4 w-4 text-brand" aria-hidden="true" />
        <h2 className="font-display text-sm font-bold text-content-primary">Change Password</h2>
      </div>

      <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-3 sm:items-end">
        <div>
          <label
            htmlFor="pw-current"
            className="mb-1.5 block text-xs font-medium text-content-secondary"
          >
            Current Password
          </label>
          <input
            id="pw-current"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="••••••••••••"
            required
            className="w-full rounded-control liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label
            htmlFor="pw-new"
            className="mb-1.5 block text-xs font-medium text-content-secondary"
          >
            New Password (12+ chars)
          </label>
          <input
            id="pw-new"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 12 characters"
            required
            className="w-full rounded-control liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary focus:border-brand focus:ring-2 focus:ring-brand/35 focus:outline-none transition-colors"
          />
        </div>

        <div>
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            loading={isChangingPw}
            leftIcon={Lock}
            className="w-full sm:w-auto"
          >
            Update password
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ActiveSessionsCard({ sessions, revokingId, onLogoutAll, onRevokeSession }) {
  return (
    <Card className="col-span-12 lg:col-span-7 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-content-primary">Active Sessions</h2>
        </div>
        <Button type="button" variant="danger" size="sm" leftIcon={LogOut} onClick={onLogoutAll}>
          Sign out all devices
        </Button>
      </div>

      {sessions.length === 0 ? (
        <p className="text-xs text-content-muted py-3">No other active sessions found.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          {sessions.map((s) => {
            const sessionId = s.id || s.familyId;
            const isRevoking = Boolean(sessionId && revokingId === sessionId);
            return (
              <li
                key={sessionId || s.createdAt}
                className="bento-subtile flex items-center justify-between gap-3 p-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg liquid-glass-subtle text-content-muted">
                    <Laptop className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-semibold text-content-primary">
                        {s.userAgent || 'Browser Session'}
                      </p>
                      {s.isCurrent ? (
                        <Badge variant="brand" size="xs" className="shrink-0">
                          Current
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-content-muted tabular-nums">
                      Signed in {formatTimestamp(s.createdAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!sessionId || isRevoking}
                  onClick={() => onRevokeSession(sessionId)}
                  className="royal-btn-secondary shrink-0 px-3 py-1 text-content-secondary hover:text-content-primary disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
                >
                  {isRevoking ? 'Revoking...' : 'Revoke'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export default function ProfilePage() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const initial = readInitialPreferences(user);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [theme, setTheme] = useState(initial.theme);
  const [defaultOrderType, setDefaultOrderType] = useState(initial.defaultOrderType);
  const [afterHoursSimulation, setAfterHoursSimulation] = useState(initial.afterHoursSimulation);
  const [notifications, setNotifications] = useState(initial.notifications);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [revokingId, setRevokingId] = useState(null);

  const [updateMe, { isLoading: isUpdating }] = useUpdateMeMutation();
  const [changePassword, { isLoading: isChangingPw }] = useChangePasswordMutation();
  const [logoutAll] = useLogoutAllMutation();
  const sessionsQ = useGetSessionsQuery();
  const marketStatusQ = useGetMarketStatusQuery();
  const [revokeSession] = useRevokeSessionMutation();

  const sessions = sessionsQ.data?.data?.sessions || [];
  const marketStatus = extractMarketStatus(marketStatusQ.data);

  useEffect(() => {
    if (!getStoredTheme() && user?.preferences?.theme) {
      setTheme(user.preferences.theme);
    }
    if (user?.preferences?.afterHoursSimulation !== undefined) {
      setAfterHoursSimulation(Boolean(user.preferences.afterHoursSimulation));
    }
  }, [user?.preferences?.theme, user?.preferences?.afterHoursSimulation]);

  useEffect(() => {
    const onThemeSync = (e) => {
      const next = e?.detail?.theme;
      if (next === 'dark' || next === 'light') {
        setTheme(next);
      }
    };
    window.addEventListener(THEME_CHANGE_EVENT, onThemeSync);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, onThemeSync);
  }, []);

  async function handleProfileSave(e) {
    e.preventDefault();
    try {
      const res = await updateMe({ displayName }).unwrap();
      if (res?.data?.user) dispatch(setUser(res.data.user));
      dispatch(addToast({ type: 'success', title: 'Profile updated', message: 'Changes saved.' }));
    } catch (err) {
      dispatch(
        addToast({ type: 'error', title: 'Save failed', message: extractErrorMessage(err) }),
      );
    }
  }

  function handleThemeChange(nextTheme) {
    setTheme(nextTheme);
    applyDomTheme(nextTheme);
    if (user) {
      dispatch(setUser({ ...user, preferences: { ...user.preferences, theme: nextTheme } }));
    }
  }

  async function handlePreferencesSave(e) {
    e.preventDefault();
    try {
      const res = await updateMe({
        preferences: { theme, defaultOrderType, afterHoursSimulation, notifications },
      }).unwrap();
      if (res?.data?.user) dispatch(setUser(res.data.user));
      applyDomTheme(theme);
      dispatch(
        addToast({
          type: 'success',
          title: 'Preferences saved',
          message: 'Your theme and trading preferences are updated.',
        }),
      );
    } catch (err) {
      dispatch(
        addToast({ type: 'error', title: 'Save failed', message: extractErrorMessage(err) }),
      );
    }
  }

  async function handlePasswordSave(e) {
    e.preventDefault();
    try {
      await changePassword({ currentPassword, newPassword }).unwrap();
      setCurrentPassword('');
      setNewPassword('');
      dispatch(
        addToast({
          type: 'success',
          title: 'Password updated',
          message: 'Other active sessions have been signed out.',
        }),
      );
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Error', message: extractErrorMessage(err) }));
    }
  }

  async function handleRevokeSession(sessionId) {
    if (!sessionId || revokingId === sessionId) return;
    setRevokingId(sessionId);
    try {
      await revokeSession(sessionId).unwrap();
      dispatch(addToast({ type: 'info', title: 'Session revoked', message: 'Device signed out.' }));
    } catch (err) {
      dispatch(
        addToast({ type: 'error', title: 'Revoke failed', message: extractErrorMessage(err) }),
      );
    } finally {
      setRevokingId(null);
    }
  }

  async function handleLogoutAll() {
    try {
      await logoutAll().unwrap();
    } finally {
      dispatch(clearCredentials());
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-page-enter">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-content-primary text-glow-violet">
          Account <span className="text-royal-gradient">Settings</span>
        </h1>
        <p className="mt-1 text-xs text-content-muted">
          Manage your profile, preferences, password, and active device sessions.
        </p>
      </div>

      <div className="bento-grid">
        <ProfileDetailsCard
          user={user}
          displayName={displayName}
          setDisplayName={setDisplayName}
          onSave={handleProfileSave}
          isUpdating={isUpdating}
        />

        <PreferencesCard
          theme={theme}
          onThemeChange={handleThemeChange}
          defaultOrderType={defaultOrderType}
          setDefaultOrderType={setDefaultOrderType}
          afterHoursSimulation={afterHoursSimulation}
          setAfterHoursSimulation={setAfterHoursSimulation}
          platformSimEnabled={marketStatus.canTradeAfterHours}
          notifications={notifications}
          setNotifications={setNotifications}
          onSavePreferences={handlePreferencesSave}
          isUpdating={isUpdating}
        />

        <ChangePasswordCard
          currentPassword={currentPassword}
          setCurrentPassword={setCurrentPassword}
          newPassword={newPassword}
          setNewPassword={setNewPassword}
          onSubmit={handlePasswordSave}
          isChangingPw={isChangingPw}
        />

        <ActiveSessionsCard
          sessions={sessions}
          revokingId={revokingId}
          onLogoutAll={handleLogoutAll}
          onRevokeSession={handleRevokeSession}
        />
      </div>
    </div>
  );
}

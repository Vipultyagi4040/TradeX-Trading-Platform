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
import {
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
  PageHeader,
  StatusBadge,
} from '../../components/ui/index.js';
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
    <GlassPanel variant="hero" className="col-span-12 lg:col-span-7 flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
          <User className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-content-primary">Profile</h2>
        </div>

        <form onSubmit={onSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <GlassInput
              id="profile-display-name"
              label="Display Name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <GlassInput
              id="profile-username"
              label="Username"
              type="text"
              disabled
              value={`@${user?.username || 'user'}`}
              inputClassName="text-content-muted opacity-75 cursor-not-allowed"
            />
          </div>

          <GlassInput
            id="profile-email"
            label="Email Address"
            type="text"
            disabled
            value={user?.email || ''}
            inputClassName="text-content-muted opacity-75 cursor-not-allowed"
          />

          <div className="pt-2">
            <GlassButton
              type="submit"
              variant="primary"
              size="sm"
              loading={isUpdating}
              leftIcon={Save}
            >
              Save profile
            </GlassButton>
          </div>
        </form>
      </div>
    </GlassPanel>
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
    <GlassPanel className="col-span-12 lg:col-span-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
          <Sliders className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-content-primary">Preferences</h2>
        </div>

        <form onSubmit={onSavePreferences} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-content-secondary">
                Appearance
              </span>
              <div className="gd-period grid grid-cols-2 w-full">
                <button
                  type="button"
                  onClick={() => onThemeChange('dark')}
                  aria-pressed={theme === 'dark'}
                  className="inline-flex items-center justify-center gap-1.5 !min-w-0 !min-h-[34px]"
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dark</span>
                </button>
                <button
                  type="button"
                  onClick={() => onThemeChange('light')}
                  aria-pressed={theme === 'light'}
                  className="inline-flex items-center justify-center gap-1.5 !min-w-0 !min-h-[34px]"
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Light</span>
                </button>
              </div>
            </div>

            <GlassSelect
              id="pref-default-order-type"
              label="Default Order Type"
              value={defaultOrderType}
              onChange={(e) => setDefaultOrderType(e.target.value)}
              selectClassName="text-xs font-medium"
            >
              <option value="MARKET">Market Order</option>
              <option value="LIMIT">Limit Order</option>
            </GlassSelect>
          </div>

          <div className="gd-panel-subtle p-3 space-y-1">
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
                  className="rounded border-[var(--gd-rim)] accent-[var(--gd-teal)]"
                />
                <span>Paper Trading Simulation Mode</span>
              </label>
              <StatusBadge tone={platformSimEnabled ? 'ink' : 'ochre'} showDot={false}>
                {platformSimEnabled ? 'SIMULATED' : 'MARKET HOURS'}
              </StatusBadge>
            </div>
            <p className="pl-6 text-[11px] text-content-muted">
              {platformSimEnabled
                ? 'Allow simulated buy/sell orders using mock market prices when the US exchange is closed.'
                : 'Platform-wide simulation mode is currently disabled; regular US market hours apply.'}
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-content-secondary">
              <Bell className="h-3.5 w-3.5 text-[var(--gd-teal)]" aria-hidden="true" />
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
                  className="gd-panel-subtle flex items-center gap-2 px-3 py-2 cursor-pointer text-content-secondary hover:text-content-primary"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(notifications[item.key])}
                    onChange={(e) =>
                      setNotifications((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="rounded border-[var(--gd-rim)] accent-[var(--gd-teal)]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="pt-1">
            <GlassButton
              type="submit"
              variant="secondary"
              size="sm"
              loading={isUpdating}
              leftIcon={Save}
            >
              Save preferences
            </GlassButton>
          </div>
        </form>
      </div>
    </GlassPanel>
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
    <GlassPanel className="col-span-12 lg:col-span-5">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
        <KeyRound className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
        <h2 className="font-display text-sm font-bold text-content-primary">Change Password</h2>
      </div>

      <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-3 sm:items-end">
        <GlassInput
          id="pw-current"
          label="Current Password"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="••••••••••••"
          required
        />

        <GlassInput
          id="pw-new"
          label="New Password (12+ chars)"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Minimum 12 characters"
          required
        />

        <div>
          <GlassButton
            type="submit"
            variant="secondary"
            size="sm"
            loading={isChangingPw}
            leftIcon={Lock}
            className="w-full sm:w-auto"
          >
            Update password
          </GlassButton>
        </div>
      </form>
    </GlassPanel>
  );
}

function ActiveSessionsCard({ sessions, revokingId, onLogoutAll, onRevokeSession }) {
  return (
    <GlassPanel className="col-span-12 lg:col-span-7">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-content-primary">Active Sessions</h2>
        </div>
        <GlassButton
          type="button"
          variant="danger"
          size="sm"
          leftIcon={LogOut}
          onClick={onLogoutAll}
        >
          Sign out all devices
        </GlassButton>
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
                className="gd-panel-subtle flex items-center justify-between gap-3 p-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="gd-list-icon text-content-muted">
                    <Laptop className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-semibold text-content-primary">
                        {s.userAgent || 'Browser Session'}
                      </p>
                      {s.isCurrent ? (
                        <StatusBadge tone="teal" showDot={false} className="shrink-0">
                          Current
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-content-muted tabular-nums">
                      Signed in {formatTimestamp(s.createdAt)}
                    </p>
                  </div>
                </div>
                <GlassButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  disabled={!sessionId || isRevoking}
                  onClick={() => onRevokeSession(sessionId)}
                  className="shrink-0"
                >
                  {isRevoking ? 'Revoking...' : 'Revoke'}
                </GlassButton>
              </li>
            );
          })}
        </ul>
      )}
    </GlassPanel>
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
      <PageHeader
        title="Account Settings"
        subtitle="Manage your profile, preferences, password, and active device sessions."
      />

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

import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { FileText, Filter, Lock, Save } from 'lucide-react';
import {
  useGetAdminAuditLogsQuery,
  useGetAdminSettingsQuery,
  useUpdateAdminSettingsMutation,
} from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractErrorMessage, formatTimestamp } from '../../lib/formatters.js';

function getAuditBadgeVariant(action = '') {
  if (action.includes('DENIED') || action.includes('LOCKED') || action.includes('SUSPENDED')) {
    return 'loss';
  }
  if (action.includes('SUSPICIOUS') || action.includes('STOCK')) {
    return 'warning';
  }
  return 'brand';
}

export default function AdminAuditPage() {
  const dispatch = useDispatch();
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);

  const [startingCash, setStartingCash] = useState('100000.00');
  const [commission, setCommission] = useState('0.00');
  const [marketHoursOverride, setMarketHoursOverride] = useState('default');
  const [orderMaxGtcDays, setOrderMaxGtcDays] = useState(30);
  const [staleQuoteSeconds, setStaleQuoteSeconds] = useState(60);
  const [suspiciousNotionalThreshold, setSuspiciousNotionalThreshold] = useState('50000.00');
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [paperTradingSimulationMode, setPaperTradingSimulationMode] = useState(false);
  const [password, setPassword] = useState('');

  const logsQ = useGetAdminAuditLogsQuery({
    ...(actionFilter ? { action: actionFilter } : {}),
    page,
    limit: 50,
  });
  const settingsQ = useGetAdminSettingsQuery();
  const [updateSettings, { isLoading: isSaving }] = useUpdateAdminSettingsMutation();

  const logs = logsQ.data?.data?.auditLogs || [];
  const meta = logsQ.data?.meta;
  const settings = settingsQ.data?.data?.settings;

  useEffect(() => {
    if (!settings) return;
    if (settings.startingCash !== undefined) setStartingCash(String(settings.startingCash));
    if (settings.commission !== undefined) setCommission(String(settings.commission));
    if (settings.marketHoursOverride) setMarketHoursOverride(String(settings.marketHoursOverride));
    if (settings.orderMaxGtcDays !== undefined)
      setOrderMaxGtcDays(Number(settings.orderMaxGtcDays));
    if (settings.staleQuoteSeconds !== undefined) {
      setStaleQuoteSeconds(Number(settings.staleQuoteSeconds));
    }
    if (settings.suspiciousNotionalThreshold !== undefined) {
      setSuspiciousNotionalThreshold(String(settings.suspiciousNotionalThreshold));
    }
    setRegistrationEnabled(Boolean(settings.registrationEnabled ?? true));
    setPaperTradingSimulationMode(Boolean(settings.paperTradingSimulationMode ?? false));
  }, [settings]);

  async function handleSaveSettings(e) {
    e.preventDefault();
    try {
      await updateSettings({
        startingCash,
        commission,
        marketHoursOverride,
        paperTradingSimulationMode,
        orderMaxGtcDays: Number(orderMaxGtcDays),
        staleQuoteSeconds: Number(staleQuoteSeconds),
        suspiciousNotionalThreshold,
        registrationEnabled,
        password,
      }).unwrap();
      setPassword('');
      dispatch(
        addToast({ type: 'success', title: 'Settings saved', message: 'Changes audit-logged.' }),
      );
    } catch (err) {
      dispatch(
        addToast({ type: 'error', title: 'Update rejected', message: extractErrorMessage(err) }),
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-content-primary">
          Audit Logs & Settings
        </h1>
        <p className="mt-1 text-xs text-content-secondary">
          Configure simulator parameters and inspect immutable admin and security logs.
        </p>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
          <Lock className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-content-primary">
            Platform Settings (Admin password required)
          </h2>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="adm-set-starting-cash"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Starting Virtual Cash (USD)
              </label>
              <input
                id="adm-set-starting-cash"
                type="text"
                value={startingCash}
                onChange={(e) => setStartingCash(e.target.value)}
                className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary tabular-nums focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="adm-set-comm"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Commission per Order (USD)
              </label>
              <input
                id="adm-set-comm"
                type="text"
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
                className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary tabular-nums focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="adm-set-market-hours"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Market Hours Mode
              </label>
              <select
                id="adm-set-market-hours"
                value={marketHoursOverride}
                onChange={(e) => setMarketHoursOverride(e.target.value)}
                className="w-full rounded-xl liquid-glass-subtle px-3 py-2 text-sm text-content-primary focus:border-brand focus:outline-none"
              >
                <option value="default">Default (Mon–Fri NY Hours)</option>
                <option value="always_open">Always Open (24/7 Practice)</option>
                <option value="always_closed">Always Closed</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="adm-set-gtc-days"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Max GTC Order Days
              </label>
              <input
                id="adm-set-gtc-days"
                type="number"
                min="1"
                max="365"
                value={orderMaxGtcDays}
                onChange={(e) => setOrderMaxGtcDays(e.target.value)}
                className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary tabular-nums focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="adm-set-stale-sec"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Stale Quote Threshold (sec)
              </label>
              <input
                id="adm-set-stale-sec"
                type="number"
                min="5"
                max="3600"
                value={staleQuoteSeconds}
                onChange={(e) => setStaleQuoteSeconds(e.target.value)}
                className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary tabular-nums focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="adm-set-suspicious"
                className="mb-1.5 block text-xs font-medium text-content-secondary"
              >
                Suspicious Notional Alert (USD)
              </label>
              <input
                id="adm-set-suspicious"
                type="text"
                value={suspiciousNotionalThreshold}
                onChange={(e) => setSuspiciousNotionalThreshold(e.target.value)}
                className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary tabular-nums focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border-subtle pt-4">
            <div className="flex flex-wrap items-center gap-5">
              <label
                htmlFor="adm-set-reg"
                className="flex items-center gap-2.5 cursor-pointer py-2"
              >
                <input
                  id="adm-set-reg"
                  type="checkbox"
                  checked={registrationEnabled}
                  onChange={(e) => setRegistrationEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-border-strong bg-app-elevated text-brand focus:ring-brand"
                />
                <span className="text-xs font-semibold text-content-primary">
                  Allow New User Registrations
                </span>
              </label>

              <label
                htmlFor="adm-set-sim-mode"
                className="flex items-center gap-2.5 cursor-pointer py-2"
              >
                <input
                  id="adm-set-sim-mode"
                  type="checkbox"
                  checked={paperTradingSimulationMode}
                  onChange={(e) => setPaperTradingSimulationMode(e.target.checked)}
                  className="h-4 w-4 rounded border-border-strong bg-app-elevated text-brand focus:ring-brand"
                />
                <span className="text-xs font-semibold text-content-primary">
                  Paper Trading Simulation Mode (allow simulated after-hours orders)
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label
                  htmlFor="adm-set-pw"
                  className="mb-1.5 block text-xs font-medium text-content-secondary"
                >
                  Admin Password
                </label>
                <input
                  id="adm-set-pw"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="w-56 rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary placeholder:text-content-muted focus:border-brand focus:outline-none"
                />
              </div>

              <Button type="submit" variant="primary" size="md" loading={isSaving} leftIcon={Save}>
                Save Settings
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-brand" aria-hidden="true" />
            <h2 className="text-base font-semibold text-content-primary">Audit Log History</h2>
          </div>

          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-content-muted" aria-hidden="true" />
            <label htmlFor="audit-action-filter" className="sr-only">
              Filter by audit action
            </label>
            <select
              id="audit-action-filter"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl liquid-glass-subtle px-3 py-2 text-xs font-semibold text-content-primary focus:border-brand focus:outline-none transition-colors"
            >
              <option value="">All Actions</option>
              <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
              <option value="LOGIN_LOCKED">LOGIN_LOCKED</option>
              <option value="ACCESS_DENIED">ACCESS_DENIED</option>
              <option value="USER_SUSPENDED">USER_SUSPENDED</option>
              <option value="ROLE_CHANGED">ROLE_CHANGED</option>
              <option value="SETTINGS_CHANGED">SETTINGS_CHANGED</option>
              <option value="SUSPICIOUS_ACTIVITY">SUSPICIOUS_ACTIVITY</option>
            </select>
          </div>
        </div>

        {logsQ.isLoading ? (
          <SkeletonRows rows={6} label="Loading audit logs" />
        ) : logsQ.isError ? (
          <ErrorState message="Could not load audit logs." onRetry={logsQ.refetch} />
        ) : logs.length === 0 ? (
          <EmptyState
            title="No audit logs found"
            description="No events recorded under this filter."
          />
        ) : (
          <div className="space-y-4">
            <div className="liquid-glass overflow-hidden rounded-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Actor Role</th>
                      <th className="px-4 py-3">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {logs.map((log) => (
                      <tr
                        key={log._id}
                        className="hover:bg-[var(--glass-bg-hover)] transition-colors"
                      >
                        <td className="px-4 py-3 text-content-muted whitespace-nowrap tabular-nums">
                          {formatTimestamp(log.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={getAuditBadgeVariant(log.action)} size="xs">
                            {log.action}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-medium text-content-secondary">
                          {log.actorRole || 'SYSTEM'}
                        </td>
                        <td className="px-4 py-3 font-mono text-content-muted">
                          <span className="rounded liquid-glass-subtle px-2 py-0.5">
                            {log.targetType || 'System'}:{log.targetId || 'N/A'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {meta && meta.totalPages > 1 ? (
              <div className="flex items-center justify-between text-xs text-content-secondary tabular-nums">
                <span>
                  Page <strong className="text-content-primary">{meta.page}</strong> of{' '}
                  <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total}{' '}
                  entries)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-xl liquid-glass-subtle px-3 py-1.5 font-semibold text-content-primary hover:bg-[var(--glass-bg-hover)] disabled:opacity-40 transition-colors"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-xl liquid-glass-subtle px-3 py-1.5 font-semibold text-content-primary hover:bg-[var(--glass-bg-hover)] disabled:opacity-40 transition-colors"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

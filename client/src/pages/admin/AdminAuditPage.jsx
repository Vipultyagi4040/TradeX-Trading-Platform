import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { FileText, Filter, Lock, Save } from 'lucide-react';
import {
  useGetAdminAuditLogsQuery,
  useGetAdminSettingsQuery,
  useUpdateAdminSettingsMutation,
} from '../../app/api.js';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import {
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
  PageHeader,
  StatusBadge,
} from '../../components/ui/index.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractErrorMessage, formatTimestamp } from '../../lib/formatters.js';

function getAuditBadgeTone(action = '') {
  if (action.includes('DENIED') || action.includes('LOCKED') || action.includes('SUSPENDED')) {
    return 'coral';
  }
  if (action.includes('SUSPICIOUS') || action.includes('STOCK')) {
    return 'ochre';
  }
  return 'teal';
}

function AdminSettingsCard({
  startingCash,
  setStartingCash,
  commission,
  setCommission,
  marketHoursOverride,
  setMarketHoursOverride,
  orderMaxGtcDays,
  setOrderMaxGtcDays,
  staleQuoteSeconds,
  setStaleQuoteSeconds,
  suspiciousNotionalThreshold,
  setSuspiciousNotionalThreshold,
  registrationEnabled,
  setRegistrationEnabled,
  paperTradingSimulationMode,
  setPaperTradingSimulationMode,
  password,
  setPassword,
  isSaving,
  onSubmit,
}) {
  return (
    <GlassPanel
      title={
        <span className="inline-flex items-center gap-2">
          <Lock className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
          <span>Platform Settings (Admin password required)</span>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <GlassInput
            id="adm-set-starting-cash"
            label="Starting Virtual Cash (USD)"
            type="text"
            value={startingCash}
            onChange={(e) => setStartingCash(e.target.value)}
            inputClassName="tabular-nums"
          />

          <GlassInput
            id="adm-set-comm"
            label="Commission per Order (USD)"
            type="text"
            value={commission}
            onChange={(e) => setCommission(e.target.value)}
            inputClassName="tabular-nums"
          />

          <GlassSelect
            id="adm-set-market-hours"
            label="Market Hours Mode"
            value={marketHoursOverride}
            onChange={(e) => setMarketHoursOverride(e.target.value)}
          >
            <option value="default">Default (Mon–Fri NY Hours)</option>
            <option value="always_open">Always Open (24/7 Practice)</option>
            <option value="always_closed">Always Closed</option>
          </GlassSelect>

          <GlassInput
            id="adm-set-gtc-days"
            label="Max GTC Order Days"
            type="number"
            min="1"
            max="365"
            value={orderMaxGtcDays}
            onChange={(e) => setOrderMaxGtcDays(e.target.value)}
            inputClassName="tabular-nums"
          />

          <GlassInput
            id="adm-set-stale-sec"
            label="Stale Quote Threshold (sec)"
            type="number"
            min="5"
            max="3600"
            value={staleQuoteSeconds}
            onChange={(e) => setStaleQuoteSeconds(e.target.value)}
            inputClassName="tabular-nums"
          />

          <GlassInput
            id="adm-set-suspicious"
            label="Suspicious Notional Alert (USD)"
            type="text"
            value={suspiciousNotionalThreshold}
            onChange={(e) => setSuspiciousNotionalThreshold(e.target.value)}
            inputClassName="tabular-nums"
          />
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border-subtle pt-4">
          <div className="flex flex-wrap items-center gap-5">
            <label htmlFor="adm-set-reg" className="flex items-center gap-2.5 cursor-pointer py-2">
              <input
                id="adm-set-reg"
                type="checkbox"
                checked={registrationEnabled}
                onChange={(e) => setRegistrationEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--gd-rim)] accent-[var(--gd-teal)]"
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
                className="h-4 w-4 rounded border-[var(--gd-rim)] accent-[var(--gd-teal)]"
              />
              <span className="text-xs font-semibold text-content-primary">
                Paper Trading Simulation Mode (allow simulated after-hours orders)
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56">
              <GlassInput
                id="adm-set-pw"
                label="Admin Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
              />
            </div>

            <GlassButton
              type="submit"
              variant="primary"
              size="md"
              loading={isSaving}
              leftIcon={Save}
            >
              Save Settings
            </GlassButton>
          </div>
        </div>
      </form>
    </GlassPanel>
  );
}

function AdminAuditLogsSection({ actionFilter, onFilterChange, logsQ, logs, meta, page, setPage }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[var(--gd-teal)]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-content-primary">Audit Log History</h2>
        </div>

        <GlassSelect
          id="audit-action-filter"
          icon={Filter}
          aria-label="Filter by audit action"
          value={actionFilter}
          onChange={onFilterChange}
          selectClassName="text-xs font-semibold"
        >
          <option value="">All Actions</option>
          <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
          <option value="LOGIN_LOCKED">LOGIN_LOCKED</option>
          <option value="ACCESS_DENIED">ACCESS_DENIED</option>
          <option value="USER_SUSPENDED">USER_SUSPENDED</option>
          <option value="ROLE_CHANGED">ROLE_CHANGED</option>
          <option value="SETTINGS_CHANGED">SETTINGS_CHANGED</option>
          <option value="SUSPICIOUS_ACTIVITY">SUSPICIOUS_ACTIVITY</option>
        </GlassSelect>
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
          <GlassPanel>
            <div className="gd-table-scroll">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Actor Role</th>
                    <th>Target</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log._id} className="hover:bg-[var(--gd-inner)] transition-colors">
                      <td className="text-content-muted whitespace-nowrap tabular-nums">
                        {formatTimestamp(log.createdAt)}
                      </td>
                      <td>
                        <StatusBadge tone={getAuditBadgeTone(log.action)} showDot={false}>
                          {log.action}
                        </StatusBadge>
                      </td>
                      <td className="font-medium text-content-secondary">
                        {log.actorRole || 'SYSTEM'}
                      </td>
                      <td className="font-mono text-content-muted">
                        <span className="gd-panel-subtle !rounded-md px-2 py-0.5">
                          {log.targetType || 'System'}:{log.targetId || 'N/A'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassPanel>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-content-secondary tabular-nums">
              <span>
                Page <strong className="text-content-primary">{meta.page}</strong> of{' '}
                <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total}{' '}
                entries)
              </span>
              <div className="flex gap-2">
                <GlassButton
                  variant="secondary"
                  size="xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </GlassButton>
                <GlassButton
                  variant="secondary"
                  size="xs"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </GlassButton>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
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
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Audit Logs & Settings"
        subtitle="Configure simulator parameters and inspect immutable admin and security logs."
      />

      <AdminSettingsCard
        startingCash={startingCash}
        setStartingCash={setStartingCash}
        commission={commission}
        setCommission={setCommission}
        marketHoursOverride={marketHoursOverride}
        setMarketHoursOverride={setMarketHoursOverride}
        orderMaxGtcDays={orderMaxGtcDays}
        setOrderMaxGtcDays={setOrderMaxGtcDays}
        staleQuoteSeconds={staleQuoteSeconds}
        setStaleQuoteSeconds={setStaleQuoteSeconds}
        suspiciousNotionalThreshold={suspiciousNotionalThreshold}
        setSuspiciousNotionalThreshold={setSuspiciousNotionalThreshold}
        registrationEnabled={registrationEnabled}
        setRegistrationEnabled={setRegistrationEnabled}
        paperTradingSimulationMode={paperTradingSimulationMode}
        setPaperTradingSimulationMode={setPaperTradingSimulationMode}
        password={password}
        setPassword={setPassword}
        isSaving={isSaving}
        onSubmit={handleSaveSettings}
      />

      <AdminAuditLogsSection
        actionFilter={actionFilter}
        onFilterChange={(e) => {
          setActionFilter(e.target.value);
          setPage(1);
        }}
        logsQ={logsQ}
        logs={logs}
        meta={meta}
        page={page}
        setPage={setPage}
      />
    </div>
  );
}

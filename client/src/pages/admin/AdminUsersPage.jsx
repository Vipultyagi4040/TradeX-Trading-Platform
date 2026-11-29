import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Search, Shield, UserCheck, UserX } from 'lucide-react';
import {
  useAdjustAdminUserBalanceMutation,
  useGetAdminUsersQuery,
  useRevokeAdminUserSessionsMutation,
  useUpdateAdminUserRoleMutation,
  useUpdateAdminUserStatusMutation,
} from '../../app/api.js';
import { ConfirmModal } from '../../components/ConfirmModal.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '../../components/FeedbackStates.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { addToast } from '../../features/ui/toastSlice.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { extractErrorMessage } from '../../lib/formatters.js';

function getModalTitle(modalState) {
  if (!modalState) return '';
  if (modalState.action === 'role') return `Change Role to ${modalState.nextRole}`;
  if (modalState.action === 'balance') return `Adjust Virtual Cash (${modalState.user.username})`;
  const verb = modalState.nextStatus === 'SUSPENDED' ? 'Suspend' : 'Reactivate';
  return `${verb} User — ${modalState.user.username}`;
}

function AdminUserModalBody({
  modalState,
  amount,
  setAmount,
  password,
  setPassword,
  reason,
  setReason,
}) {
  if (!modalState) return null;
  return (
    <div className="space-y-4 pt-1">
      {modalState.action === 'balance' ? (
        <div>
          <label
            htmlFor="admin-adjust-amount"
            className="mb-1.5 block text-xs font-medium text-content-secondary"
          >
            Amount (USD, e.g. 5000.00 or -500.00)
          </label>
          <input
            id="admin-adjust-amount"
            type="text"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm font-semibold text-content-primary tabular-nums focus:border-brand focus:outline-none transition-colors"
          />
        </div>
      ) : null}

      {modalState.action === 'role' ? (
        <div>
          <label
            htmlFor="admin-reauth-pw"
            className="mb-1.5 block text-xs font-medium text-content-secondary"
          >
            Confirm your admin password
          </label>
          <input
            id="admin-reauth-pw"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary focus:border-brand focus:outline-none transition-colors"
          />
        </div>
      ) : (
        <div>
          <label
            htmlFor="admin-action-reason"
            className="mb-1.5 block text-xs font-medium text-content-secondary"
          >
            Audit Reason (required, min 3 chars)
          </label>
          <input
            id="admin-action-reason"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Enter reason for audit log..."
            className="w-full rounded-xl liquid-glass-subtle px-3.5 py-2 text-sm text-content-primary focus:border-brand focus:outline-none transition-colors"
          />
        </div>
      )}
    </div>
  );
}

function AdminUsersTableSection({
  usersQ,
  users,
  meta,
  page,
  setPage,
  onOpenModal,
  onRevoke,
  setReason,
  setPassword,
}) {
  if (usersQ.isLoading) return <SkeletonRows rows={5} label="Loading users" />;
  if (usersQ.isError)
    return <ErrorState message="Could not load users." onRetry={usersQ.refetch} />;
  if (users.length === 0) {
    return (
      <EmptyState
        title="No users match filter"
        description="Try clearing the search or status filter."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="liquid-glass overflow-hidden rounded-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-[var(--glass-bg-hover)] transition-colors">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl liquid-glass-subtle text-xs font-bold text-content-primary">
                        {u.displayName?.slice(0, 2).toUpperCase() || 'TR'}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-content-primary">
                          {u.displayName}
                        </p>
                        <p className="text-xs text-content-muted">
                          @{u.username} · <span className="text-content-secondary">{u.email}</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={u.role === 'ADMIN' ? 'purple' : 'neutral'} size="xs">
                      <Shield className="h-3 w-3 mr-1 inline" aria-hidden="true" />
                      {u.role}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={u.status === 'ACTIVE' ? 'gain' : 'loss'} size="xs">
                      {u.status === 'ACTIVE' ? (
                        <UserCheck className="h-3 w-3 mr-1 inline" aria-hidden="true" />
                      ) : (
                        <UserX className="h-3 w-3 mr-1 inline" aria-hidden="true" />
                      )}
                      {u.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setReason('');
                          onOpenModal({
                            action: 'status',
                            user: u,
                            nextStatus: u.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED',
                          });
                        }}
                        className={`rounded-lg border px-2.5 py-1 font-semibold transition-colors ${
                          u.status === 'SUSPENDED'
                            ? 'border-gain-border bg-gain-surface text-gain-text hover:opacity-85'
                            : 'liquid-glass-subtle text-content-secondary hover:text-content-primary'
                        }`}
                      >
                        {u.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPassword('');
                          onOpenModal({
                            action: 'role',
                            user: u,
                            nextRole: u.role === 'ADMIN' ? 'USER' : 'ADMIN',
                          });
                        }}
                        className="rounded-lg liquid-glass-subtle px-2.5 py-1 font-semibold text-content-secondary hover:text-content-primary transition-colors"
                      >
                        Set {u.role === 'ADMIN' ? 'USER' : 'ADMIN'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReason('');
                          onOpenModal({ action: 'balance', user: u });
                        }}
                        className="rounded-lg liquid-glass-subtle px-2.5 py-1 font-semibold text-content-secondary hover:text-content-primary transition-colors"
                      >
                        Adjust Cash
                      </button>
                      <button
                        type="button"
                        onClick={() => onRevoke(u)}
                        className="rounded-lg border border-loss-border bg-loss-surface px-2.5 py-1 font-semibold text-loss-text hover:opacity-85 transition-opacity"
                      >
                        Force Logout
                      </button>
                    </div>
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
            <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total} users)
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
  );
}

export default function AdminUsersPage() {
  const dispatch = useDispatch();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [modalState, setModalState] = useState(null);
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [amount, setAmount] = useState('1000.00');

  const debouncedQ = useDebouncedValue(search, 300);
  const usersQ = useGetAdminUsersQuery({
    ...(debouncedQ ? { q: debouncedQ } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
    page,
    limit: 25,
  });

  const [updateStatus, { isLoading: isUpdatingStatus }] = useUpdateAdminUserStatusMutation();
  const [updateRole, { isLoading: isUpdatingRole }] = useUpdateAdminUserRoleMutation();
  const [revokeSessions] = useRevokeAdminUserSessionsMutation();
  const [adjustBalance, { isLoading: isAdjusting }] = useAdjustAdminUserBalanceMutation();

  const users = usersQ.data?.data?.users || [];
  const meta = usersQ.data?.meta;

  async function handleModalConfirm() {
    if (!modalState) return;
    try {
      if (modalState.action === 'status') {
        await updateStatus({
          id: modalState.user._id,
          status: modalState.nextStatus,
          reason,
        }).unwrap();
      } else if (modalState.action === 'role') {
        await updateRole({ id: modalState.user._id, role: modalState.nextRole, password }).unwrap();
      } else {
        await adjustBalance({ id: modalState.user._id, amount, reason }).unwrap();
      }
      dispatch(
        addToast({
          type: 'success',
          title: 'Action completed',
          message: 'Change recorded in the audit log.',
        }),
      );
      setModalState(null);
      setReason('');
      setPassword('');
    } catch (err) {
      dispatch(
        addToast({ type: 'error', title: 'Action failed', message: extractErrorMessage(err) }),
      );
    }
  }

  async function handleRevoke(user) {
    try {
      await revokeSessions(user._id).unwrap();
      dispatch(
        addToast({
          type: 'info',
          title: 'Sessions revoked',
          message: `Signed out active tokens for ${user.username}.`,
        }),
      );
    } catch (err) {
      dispatch(addToast({ type: 'error', title: 'Error', message: extractErrorMessage(err) }));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-content-primary">
            Users
          </h1>
          <p className="mt-1 text-xs text-content-secondary">
            Manage account status, roles, device sessions, and virtual cash balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative w-full sm:w-auto">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-content-muted"
              aria-hidden="true"
            />
            <label htmlFor="admin-user-search" className="sr-only">
              Search users
            </label>
            <input
              id="admin-user-search"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search email or username..."
              className="rounded-xl liquid-glass-subtle pl-9 pr-3.5 py-2 text-xs text-content-primary placeholder:text-content-muted focus:border-brand focus:outline-none transition-colors w-full sm:w-64"
            />
          </div>

          <label htmlFor="admin-user-status" className="sr-only">
            Filter users by status
          </label>
          <select
            id="admin-user-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl liquid-glass-subtle px-3 py-2 text-xs font-medium text-content-primary focus:border-brand focus:outline-none transition-colors"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
          </select>
        </div>
      </div>

      <AdminUsersTableSection
        usersQ={usersQ}
        users={users}
        meta={meta}
        page={page}
        setPage={setPage}
        onOpenModal={setModalState}
        onRevoke={handleRevoke}
        setReason={setReason}
        setPassword={setPassword}
      />

      <ConfirmModal
        isOpen={Boolean(modalState)}
        title={getModalTitle(modalState)}
        confirmVariant={modalState?.nextStatus === 'SUSPENDED' ? 'danger' : 'primary'}
        isBusy={isUpdatingStatus || isUpdatingRole || isAdjusting}
        onCancel={() => setModalState(null)}
        onConfirm={handleModalConfirm}
      >
        <AdminUserModalBody
          modalState={modalState}
          amount={amount}
          setAmount={setAmount}
          password={password}
          setPassword={setPassword}
          reason={reason}
          setReason={setReason}
        />
      </ConfirmModal>
    </div>
  );
}

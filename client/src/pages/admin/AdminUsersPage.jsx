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
import {
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
  PageHeader,
  StatusBadge,
} from '../../components/ui/index.js';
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
        <GlassInput
          id="admin-adjust-amount"
          label="Amount (USD, e.g. 5000.00 or -500.00)"
          type="text"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputClassName="font-semibold tabular-nums"
        />
      ) : null}

      {modalState.action === 'role' ? (
        <GlassInput
          id="admin-reauth-pw"
          label="Confirm your admin password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••••••"
        />
      ) : (
        <GlassInput
          id="admin-action-reason"
          label="Audit Reason (required, min 3 chars)"
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Enter reason for audit log..."
        />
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
      <GlassPanel>
        <div className="gd-table-scroll">
          <table className="w-full text-left text-xs">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-[var(--gd-inner)] transition-colors">
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="gd-list-icon !h-9 !w-9 text-xs font-bold text-content-primary">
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
                  <td>
                    <StatusBadge tone={u.role === 'ADMIN' ? 'ochre' : 'ink'} showDot={false}>
                      <Shield className="h-3 w-3 inline" aria-hidden="true" />
                      <span>{u.role}</span>
                    </StatusBadge>
                  </td>
                  <td>
                    <StatusBadge tone={u.status === 'ACTIVE' ? 'teal' : 'coral'} showDot={false}>
                      {u.status === 'ACTIVE' ? (
                        <UserCheck className="h-3 w-3 inline" aria-hidden="true" />
                      ) : (
                        <UserX className="h-3 w-3 inline" aria-hidden="true" />
                      )}
                      <span>{u.status}</span>
                    </StatusBadge>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5 text-xs">
                      <GlassButton
                        size="xs"
                        variant={u.status === 'SUSPENDED' ? 'buy' : 'secondary'}
                        onClick={() => {
                          setReason('');
                          onOpenModal({
                            action: 'status',
                            user: u,
                            nextStatus: u.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED',
                          });
                        }}
                      >
                        {u.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                      </GlassButton>
                      <GlassButton
                        size="xs"
                        variant="secondary"
                        onClick={() => {
                          setPassword('');
                          onOpenModal({
                            action: 'role',
                            user: u,
                            nextRole: u.role === 'ADMIN' ? 'USER' : 'ADMIN',
                          });
                        }}
                      >
                        Set {u.role === 'ADMIN' ? 'USER' : 'ADMIN'}
                      </GlassButton>
                      <GlassButton
                        size="xs"
                        variant="secondary"
                        onClick={() => {
                          setReason('');
                          onOpenModal({ action: 'balance', user: u });
                        }}
                      >
                        Adjust Cash
                      </GlassButton>
                      <GlassButton size="xs" variant="danger" onClick={() => onRevoke(u)}>
                        Force Logout
                      </GlassButton>
                    </div>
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
            <strong className="text-content-primary">{meta.totalPages}</strong> ({meta.total} users)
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
    <div className="space-y-6 animate-page-enter">
      <PageHeader
        title="Users"
        subtitle="Manage account status, roles, device sessions, and virtual cash balances."
        actions={
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="w-full sm:w-64">
              <GlassInput
                id="admin-user-search"
                type="search"
                icon={Search}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search email or username..."
                aria-label="Search users"
                inputClassName="text-xs"
              />
            </div>

            <GlassSelect
              id="admin-user-status"
              aria-label="Filter users by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              selectClassName="text-xs font-medium"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </GlassSelect>
          </div>
        }
      />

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

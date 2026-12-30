import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Store,
  Users,
  BarChart3,
  History,
  Bell,
  UserCog,
  LogOut,
  Search,
  Menu,
  X,
  Download,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import type {
  StoreLedgerDatabase,
  StoreStatus,
  UserAccount,
} from '../types/ledger';
import { computeCustomerBalance, computeStoreTotals } from '../utils/ledgerMath';
import { exportCsv, formatDateTime, formatPeso } from '../utils/crypto';
import { NotificationPanel } from './NotificationPanel';

type AdminTab = 'overview' | 'stores' | 'customers' | 'reports' | 'activity' | 'notifications' | 'profile';

interface AdminDashboardProps {
  db: StoreLedgerDatabase;
  currentUser: UserAccount;
  onUpdateStoreStatus: (storeId: string, status: StoreStatus, reason?: string) => void;
  onUpdateProfile: (payload: { fullName: string; contactNumber: string; email: string }) => void;
  onChangePassword: (oldPass: string, newPass: string) => Promise<{ ok: boolean; error?: string }>;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onLogout: () => void;
}

const STATUS_STYLE: Record<StoreStatus, { label: string; color: string }> = {
  pending: { label: 'Pending', color: 'text-[#B45309]' },
  approved: { label: 'Approved', color: 'text-[#15803D]' },
  rejected: { label: 'Rejected', color: 'text-[#B91C1C]' },
  suspended: { label: 'Suspended', color: 'text-[#B91C1C]' },
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  db,
  currentUser,
  onUpdateStoreStatus,
  onUpdateProfile,
  onChangePassword,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onLogout,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [storeFilter, setStoreFilter] = useState<'all' | StoreStatus>('all');
  const [storeSearch, setStoreSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Profile state
  const [profName, setProfName] = useState(currentUser.fullName);
  const [profPhone, setProfPhone] = useState(currentUser.contactNumber);
  const [profEmail, setProfEmail] = useState(currentUser.email);
  const [profMsg, setProfMsg] = useState('');
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const adminNotifications = useMemo(
    () =>
      db.notifications
        .filter((n) => n.recipientRole === 'admin')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.notifications]
  );
  const unreadCount = adminNotifications.filter((n) => !n.isRead).length;

  const stats = useMemo(() => {
    const pending = db.stores.filter((s) => s.status === 'pending').length;
    const approved = db.stores.filter((s) => s.status === 'approved').length;
    const rejected = db.stores.filter((s) => s.status === 'rejected').length;
    const suspended = db.stores.filter((s) => s.status === 'suspended').length;
    const totalDebt = db.debts.reduce((sum, d) => sum + d.amount, 0);
    const totalCollected = db.payments
      .filter((p) => p.status === 'verified')
      .reduce((sum, p) => sum + p.amountApplied, 0);
    return {
      totalStores: db.stores.length,
      pending,
      approved,
      rejected,
      suspended,
      totalCustomers: db.customers.length,
      totalDebt,
      totalCollected,
    };
  }, [db]);

  const filteredStores = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    return db.stores
      .filter((s) => (storeFilter === 'all' ? true : s.status === storeFilter))
      .filter(
        (s) =>
          !q ||
          s.storeName.toLowerCase().includes(q) ||
          s.ownerName.toLowerCase().includes(q) ||
          s.connectionCode.toLowerCase().includes(q)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [db.stores, storeFilter, storeSearch]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return db.customers.filter((c) => {
      if (!q) return true;
      const store = db.stores.find((s) => s.id === c.storeId);
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (store?.storeName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [db.customers, db.stores, customerSearch]);

  const chartData = useMemo(
    () =>
      db.stores.map((s) => {
        const totals = computeStoreTotals(s.id, db.debts, db.payments);
        return {
          name: s.storeName.length > 16 ? `${s.storeName.slice(0, 15)}…` : s.storeName,
          Debt: totals.totalDebt,
          Collected: totals.totalCollected,
        };
      }),
    [db.stores, db.debts, db.payments]
  );

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'stores', label: 'Stores', icon: <Store className="w-5 h-5" />, badge: stats.pending || undefined },
    { id: 'customers', label: 'Customers', icon: <Users className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'activity', label: 'Activity Log', icon: <History className="w-5 h-5" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-5 h-5" />, badge: unreadCount || undefined },
    { id: 'profile', label: 'Admin Profile', icon: <UserCog className="w-5 h-5" /> },
  ];

  const handleConfirmReject = (storeId: string) => {
    onUpdateStoreStatus(storeId, 'rejected', rejectReason.trim() || 'Rejected by System Administrator.');
    setRejectTargetId(null);
    setRejectReason('');
  };

  const handleExportPlatformReport = () => {
    exportCsv(
      'storeledger-platform-stores-report.csv',
      ['Store Code', 'Store Name', 'Owner', 'Status', 'Customers', 'Total Debt', 'Collected', 'Outstanding'],
      db.stores.map((s) => {
        const totals = computeStoreTotals(s.id, db.debts, db.payments);
        const custCount = db.customers.filter((c) => c.storeId === s.id).length;
        return [
          s.connectionCode,
          s.storeName,
          s.ownerName,
          s.status,
          custCount,
          totals.totalDebt.toFixed(2),
          totals.totalCollected.toFixed(2),
          totals.outstanding.toFixed(2),
        ];
      })
    );
  };

  const selectTab = (next: AdminTab) => {
    setTab(next);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-[#DFE7E2] sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-[#DFE7E2]">
          <span className="text-xl font-extrabold tracking-tight text-[#14532D]">StoreLedger</span>
        </div>
        <div className="px-6 py-4 border-b border-[#DFE7E2]">
          <div className="text-xs font-medium text-[#4C6256]">System Administrator</div>
          <div className="text-sm font-bold text-[#0F2117] truncate mt-0.5">{currentUser.fullName}</div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#EFFAF3] text-[#14532D] font-semibold'
                  : 'text-[#4C6256] hover:bg-[#F7FAF8] hover:text-[#0F2117]'
              }`}
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                {item.icon}
                {item.label}
              </span>
              {item.badge ? (
                <span className="font-mono text-xs font-semibold text-[#15803D] tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-[#DFE7E2]">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            Log Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#0F2117]/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#DFE7E2] z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#DFE7E2]">
              <span className="text-lg font-extrabold text-[#14532D]">StoreLedger Admin</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-2 rounded-lg text-[#4C6256]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-base font-medium ${
                    tab === item.id ? 'bg-[#EFFAF3] text-[#14532D] font-semibold' : 'text-[#4C6256]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.badge ? <span className="font-mono text-xs font-semibold">{item.badge}</span> : null}
                </button>
              ))}
            </nav>
            <div className="p-3 border-t border-[#DFE7E2]">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-base font-medium text-[#B91C1C]"
              >
                <LogOut className="w-5 h-5" />
                Log Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#DFE7E2] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#0F2117] hover:bg-[#EFFAF3] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="truncate text-sm text-[#4C6256]">
              <span>Admin Console</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-[#0F2117]">
                {navItems.find((i) => i.id === tab)?.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => selectTab('stores')}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Pending ({stats.pending})
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {tab === 'overview' && (
            <>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Platform Overview</h1>
                <p className="text-sm text-[#4C6256] mt-1">
                  Approve store registrations, manage accounts, and monitor StoreLedger activity.
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[#DFE7E2]">
                <div className="p-5 sm:p-6">
                  <div className="text-xs font-medium text-[#4C6256]">Registered Stores</div>
                  <div className="text-3xl font-bold font-mono text-[#0F2117] tabular-nums mt-2">
                    {stats.totalStores}
                  </div>
                  <div className="text-xs text-[#4C6256] mt-1">
                    {stats.approved} approved · {stats.suspended} suspended
                  </div>
                </div>
                <div className="p-5 sm:p-6">
                  <div className="text-xs font-medium text-[#B45309]">Pending Approvals</div>
                  <div className="text-3xl font-bold font-mono text-[#B45309] tabular-nums mt-2">
                    {stats.pending}
                  </div>
                  <div className="text-xs text-[#4C6256] mt-1">{stats.rejected} rejected</div>
                </div>
                <div className="p-5 sm:p-6">
                  <div className="text-xs font-medium text-[#4C6256]">Registered Customers</div>
                  <div className="text-3xl font-bold font-mono text-[#0F2117] tabular-nums mt-2">
                    {stats.totalCustomers}
                  </div>
                  <div className="text-xs text-[#4C6256] mt-1">Across all stores</div>
                </div>
                <div className="p-5 sm:p-6">
                  <div className="text-xs font-medium text-[#15803D]">Total Verified Payments</div>
                  <div className="text-2xl sm:text-3xl font-bold font-mono text-[#15803D] tabular-nums mt-2">
                    {formatPeso(stats.totalCollected)}
                  </div>
                  <div className="text-xs text-[#4C6256] mt-1 tabular-nums">
                    of {formatPeso(stats.totalDebt)} recorded debt
                  </div>
                </div>
              </div>

              {/* Pending Applications Action Queue */}
              <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#DFE7E2] flex items-center justify-between gap-4">
                  <h2 className="text-lg font-bold text-[#0F2117]">Pending Store Applications</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setStoreFilter('pending');
                      selectTab('stores');
                    }}
                    className="text-sm font-semibold text-[#15803D] hover:underline cursor-pointer"
                  >
                    View all stores
                  </button>
                </div>
                {db.stores.filter((s) => s.status === 'pending').length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-[#4C6256]">
                    All store applications have been reviewed.
                  </div>
                ) : (
                  <div className="divide-y divide-[#DFE7E2]">
                    {db.stores
                      .filter((s) => s.status === 'pending')
                      .map((store) => (
                        <div
                          key={store.id}
                          className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="text-base font-bold text-[#0F2117]">
                              {store.storeName}{' '}
                              <span className="font-mono text-xs font-normal text-[#4C6256]">
                                · {store.connectionCode}
                              </span>
                            </div>
                            <div className="text-sm text-[#4C6256]">
                              Owner: {store.ownerName} · {store.contactNumber} · {store.email}
                            </div>
                            <div className="text-xs text-[#667A6F]">{store.address}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onUpdateStoreStatus(store.id, 'approved')}
                              className="px-4 py-2 text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] cursor-pointer"
                            >
                              Approve Store
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTargetId(store.id);
                                setTab('stores');
                              }}
                              className="px-4 py-2 text-sm font-medium text-[#B91C1C] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Recent Platform Activity */}
              <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#DFE7E2] flex items-center justify-between">
                  <h2 className="text-lg font-bold text-[#0F2117]">Recent Platform Activity</h2>
                  <button
                    type="button"
                    onClick={() => selectTab('activity')}
                    className="text-sm font-semibold text-[#15803D] hover:underline cursor-pointer"
                  >
                    Full log
                  </button>
                </div>
                <div className="divide-y divide-[#DFE7E2]">
                  {db.auditLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                      <div>
                        <span className="font-semibold text-[#0F2117]">{log.summary}</span>
                        <span className="text-[#4C6256]"> · {log.actorName}</span>
                      </div>
                      <span className="text-xs text-[#667A6F] tabular-nums shrink-0">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'stores' && (
            <>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Store Management</h1>
                <p className="text-sm text-[#4C6256] mt-1">
                  Approve pending registrations, review rejected applications, or suspend and reactivate accounts.
                </p>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-white border border-[#DFE7E2] rounded-xl">
                  {(['all', 'pending', 'approved', 'rejected', 'suspended'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStoreFilter(status)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg capitalize transition-colors cursor-pointer ${
                        storeFilter === status
                          ? 'bg-[#15803D] text-white'
                          : 'text-[#4C6256] hover:bg-[#F7FAF8] hover:text-[#0F2117]'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-[#4C6256] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={storeSearch}
                    onChange={(e) => setStoreSearch(e.target.value)}
                    placeholder="Search store, owner, or code..."
                    className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#DFE7E2] rounded-xl"
                  />
                </div>
              </div>

              <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                      <th className="py-3 px-5">Store & Code</th>
                      <th className="py-3 px-5">Owner & Contact</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">Customers</th>
                      <th className="py-3 px-5 text-right">Outstanding</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE7E2] text-sm">
                    {filteredStores.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#4C6256]">
                          No stores match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredStores.map((store) => {
                        const totals = computeStoreTotals(store.id, db.debts, db.payments);
                        const custCount = db.customers.filter((c) => c.storeId === store.id).length;
                        const st = STATUS_STYLE[store.status];
                        return (
                          <React.Fragment key={store.id}>
                            <tr className="hover:bg-[#F7FAF8]/70">
                              <td className="py-4 px-5">
                                <div className="font-bold text-[#0F2117]">{store.storeName}</div>
                                <div className="text-xs text-[#4C6256] mt-0.5">
                                  <span className="font-mono">{store.connectionCode}</span> · {store.address}
                                </div>
                              </td>
                              <td className="py-4 px-5">
                                <div className="font-medium text-[#0F2117]">{store.ownerName}</div>
                                <div className="text-xs text-[#4C6256]">{store.contactNumber} · {store.email}</div>
                              </td>
                              <td className="py-4 px-5">
                                <span className={`text-sm font-semibold ${st.color}`}>{st.label}</span>
                                {store.rejectionReason && (
                                  <div className="text-xs text-[#4C6256] mt-0.5 max-w-[200px]">
                                    {store.rejectionReason}
                                  </div>
                                )}
                              </td>
                              <td className="py-4 px-5 text-right font-mono tabular-nums text-[#0F2117]">
                                {custCount}
                              </td>
                              <td className="py-4 px-5 text-right font-mono tabular-nums text-[#0F2117]">
                                {formatPeso(totals.outstanding)}
                              </td>
                              <td className="py-4 px-5 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  {store.status === 'pending' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => onUpdateStoreStatus(store.id, 'approved')}
                                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] cursor-pointer"
                                      >
                                        Approve
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRejectTargetId(store.id);
                                          setRejectReason('');
                                        }}
                                        className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}
                                  {store.status === 'approved' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateStoreStatus(
                                          store.id,
                                          'suspended',
                                          'Suspended by administrator review.'
                                        )
                                      }
                                      className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                                    >
                                      Suspend
                                    </button>
                                  )}
                                  {(store.status === 'suspended' || store.status === 'rejected') && (
                                    <button
                                      type="button"
                                      onClick={() => onUpdateStoreStatus(store.id, 'approved')}
                                      className="px-3 py-1.5 text-xs font-semibold text-[#15803D] border border-[#B2E6C7] bg-[#EFFAF3] rounded-lg hover:bg-[#D8F3E2] cursor-pointer"
                                    >
                                      Activate
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                            {rejectTargetId === store.id && (
                              <tr className="bg-[#FEF2F2]/60">
                                <td colSpan={6} className="px-5 py-4">
                                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                                    <input
                                      type="text"
                                      value={rejectReason}
                                      onChange={(e) => setRejectReason(e.target.value)}
                                      placeholder="Reason for rejecting this application (shown to store owner)"
                                      className="flex-1 h-10 px-3 text-sm bg-white border border-[#FECACA] rounded-lg"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmReject(store.id)}
                                      className="px-4 py-2 text-sm font-semibold text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] cursor-pointer whitespace-nowrap"
                                    >
                                      Confirm Reject
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRejectTargetId(null)}
                                      className="px-4 py-2 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-lg cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'customers' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Registered Customers</h1>
                  <p className="text-sm text-[#4C6256] mt-1">
                    Overview of all customer accounts connected across registered stores.
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#4C6256] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer or store..."
                    className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#DFE7E2] rounded-xl"
                  />
                </div>
              </div>

              <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                      <th className="py-3 px-5">Customer</th>
                      <th className="py-3 px-5">Connected Store</th>
                      <th className="py-3 px-5">Account Status</th>
                      <th className="py-3 px-5 text-right">Total Debt</th>
                      <th className="py-3 px-5 text-right">Paid</th>
                      <th className="py-3 px-5 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE7E2] text-sm">
                    {filteredCustomers.map((cust) => {
                      const store = db.stores.find((s) => s.id === cust.storeId);
                      const bal = computeCustomerBalance(cust.id, db.debts, db.payments);
                      return (
                        <tr key={cust.id} className="hover:bg-[#F7FAF8]/70">
                          <td className="py-3.5 px-5">
                            <div className="font-semibold text-[#0F2117]">{cust.fullName}</div>
                            <div className="text-xs text-[#4C6256]">{cust.contactNumber} · {cust.email}</div>
                          </td>
                          <td className="py-3.5 px-5 text-[#0F2117]">
                            {store ? store.storeName : 'Unassigned'}
                          </td>
                          <td className="py-3.5 px-5">
                            <span className={`font-semibold text-xs capitalize ${cust.status === 'active' ? 'text-[#15803D]' : 'text-[#4C6256]'}`}>
                              {cust.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums">{formatPeso(bal.totalDebt)}</td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#15803D]">{formatPeso(bal.totalVerifiedPayments)}</td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-[#0F2117]">{formatPeso(bal.remainingBalance)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'reports' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Platform Reports</h1>
                  <p className="text-sm text-[#4C6256] mt-1">
                    Summary of credit recorded and verified payments collected per store.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportPlatformReport}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Download CSV Report
                </button>
              </div>

              <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6">
                <h2 className="text-lg font-bold text-[#0F2117] mb-4">Recorded Debt vs. Verified Payments by Store</h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE8" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4C6256' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#4C6256' }} />
                      <Tooltip formatter={(value) => formatPeso(Number(value ?? 0))} />
                      <Bar dataKey="Debt" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Collected" fill="#15803D" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {tab === 'activity' && (
            <>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Platform Audit & Activity Log</h1>
                <p className="text-sm text-[#4C6256] mt-1">
                  Immutable chronological record of approvals, rejections, suspensions, and ledger edits.
                </p>
              </div>
              <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                      <th className="py-3 px-5">Timestamp</th>
                      <th className="py-3 px-5">Actor</th>
                      <th className="py-3 px-5">Action</th>
                      <th className="py-3 px-5">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE7E2] text-sm">
                    {db.auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F7FAF8]/70">
                        <td className="py-3 px-5 text-xs text-[#4C6256] tabular-nums whitespace-nowrap">
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="py-3 px-5">
                          <div className="font-medium text-[#0F2117]">{log.actorName}</div>
                          <div className="text-xs text-[#4C6256] capitalize">{log.actorRole.replace('_', ' ')}</div>
                        </td>
                        <td className="py-3 px-5 font-mono text-xs text-[#14532D]">{log.action}</td>
                        <td className="py-3 px-5 text-[#0F2117]">
                          <div>{log.summary}</div>
                          {log.details && <div className="text-xs text-[#4C6256] mt-0.5">{log.details}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'notifications' && (
            <NotificationPanel
              notifications={adminNotifications}
              onMarkRead={onMarkNotificationRead}
              onMarkAllRead={onMarkAllNotificationsRead}
              title="Administrator Notifications"
            />
          )}

          {tab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-4">
                <h2 className="text-xl font-bold text-[#0F2117]">Administrator Profile</h2>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1">Full Name</label>
                  <input
                    type="text"
                    value={profName}
                    onChange={(e) => setProfName(e.target.value)}
                    className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1">Contact Number</label>
                  <input
                    type="text"
                    value={profPhone}
                    onChange={(e) => setProfPhone(e.target.value)}
                    className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1">Email Address</label>
                  <input
                    type="email"
                    value={profEmail}
                    onChange={(e) => setProfEmail(e.target.value)}
                    className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                {profMsg && <p className="text-sm font-medium text-[#15803D]">{profMsg}</p>}
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfile({ fullName: profName, contactNumber: profPhone, email: profEmail });
                    setProfMsg('Administrator profile updated.');
                  }}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer"
                >
                  Save Profile
                </button>
              </div>

              <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-4">
                <h2 className="text-xl font-bold text-[#0F2117]">Change Password</h2>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1">Current Password</label>
                  <input
                    type="password"
                    value={oldPass}
                    onChange={(e) => setOldPass(e.target.value)}
                    className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1">New Password</label>
                  <input
                    type="password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                {passMsg && (
                  <p className={`text-sm font-medium ${passMsg.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                    {passMsg.text}
                  </p>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onChangePassword(oldPass, newPass);
                    if (res.ok) {
                      setPassMsg({ ok: true, text: 'Password updated successfully.' });
                      setOldPass('');
                      setNewPass('');
                    } else {
                      setPassMsg({ ok: false, text: res.error || 'Could not update password.' });
                    }
                  }}
                  className="px-5 py-2.5 text-sm font-semibold text-[#0F2117] bg-white border border-[#DFE7E2] rounded-xl hover:bg-[#F7FAF8] cursor-pointer"
                >
                  Update Password
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  Wallet,
  Bell,
  Store,
  UserCog,
  LogOut,
  Receipt,
  Lock,
  Menu,
  X,
  Package,
  Coins,
} from 'lucide-react';
import type {
  CustomerRecord,
  PaymentRecord,
  PaymentStatus,
  StoreLedgerDatabase,
  StoreRecord,
  UserAccount,
} from '../types/ledger';
import {
  computeCoinLimitSummary,
  computeCustomerBalance,
  formatCoins,
} from '../utils/ledgerMath';
import { createId, formatDateTime, formatPeso, formatShortDate } from '../utils/crypto';
import { NotificationPanel } from './NotificationPanel';
import { ReceiptModal } from './ReceiptModal';

type CustomerTab =
  | 'overview'
  | 'products'
  | 'debts'
  | 'payments'
  | 'gcash'
  | 'notifications'
  | 'store'
  | 'profile';

interface CustomerDashboardProps {
  db: StoreLedgerDatabase;
  currentUser: UserAccount;
  customer: CustomerRecord;
  store: StoreRecord;
  onSimulateCustomerGcash: (payload: {
    amount: number;
    simulatedStatus: PaymentStatus;
    idempotencyKey: string;
  }) => { ok: boolean; error?: string; payment?: PaymentRecord };
  onUpdateProfile: (payload: { fullName: string; contactNumber: string; email: string }) => void;
  onChangePassword: (oldPass: string, newPass: string) => Promise<{ ok: boolean; error?: string }>;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onLogout: () => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  db,
  currentUser,
  customer,
  store,
  onSimulateCustomerGcash,
  onUpdateProfile,
  onChangePassword,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onLogout,
}) => {
  const [tab, setTab] = useState<CustomerTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);

  // Scoped strictly to THIS customer & THIS connected store
  const myDebts = useMemo(
    () =>
      db.debts
        .filter((d) => d.customerId === customer.id && d.storeId === store.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.debts, customer.id, store.id]
  );

  const myPayments = useMemo(
    () =>
      db.payments
        .filter((p) => p.customerId === customer.id && p.storeId === store.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.payments, customer.id, store.id]
  );

  const myBalance = useMemo(
    () => computeCustomerBalance(customer.id, myDebts, myPayments),
    [customer.id, myDebts, myPayments]
  );

  const myCoinLimit = useMemo(
    () =>
      computeCoinLimitSummary(
        myBalance.remainingBalance,
        store.defaultUtangCoinLimit,
        customer.utangCoinLimit
      ),
    [myBalance.remainingBalance, store.defaultUtangCoinLimit, customer.utangCoinLimit]
  );

  const storeProducts = useMemo(
    () => db.products.filter((p) => p.storeId === store.id && p.isActive),
    [db.products, store.id]
  );

  const myNotifications = useMemo(
    () =>
      db.notifications
        .filter(
          (n) =>
            n.recipientRole === 'customer' &&
            (n.customerId === customer.id || n.recipientUserId === currentUser.id)
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.notifications, customer.id, currentUser.id]
  );
  const unreadCount = myNotifications.filter((n) => !n.isRead).length;

  // GCash Demo state
  const [gcashAmt, setGcashAmt] = useState('');
  const [gcashSimStatus, setGcashSimStatus] = useState<PaymentStatus>('verified');
  const [gcashIdemKey, setGcashIdemKey] = useState(() => createId('CIDM'));
  const [gcashMsg, setGcashMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile state
  const [profName, setProfName] = useState(currentUser.fullName);
  const [profPhone, setProfPhone] = useState(currentUser.contactNumber);
  const [profEmail, setProfEmail] = useState(currentUser.email);
  const [profMsg, setProfMsg] = useState('');
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const navItems: { id: CustomerTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'My Balance', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'products', label: 'Store Products', icon: <Package className="w-5 h-5" /> },
    { id: 'debts', label: 'Debt History', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'payments', label: 'Payment History', icon: <Receipt className="w-5 h-5" /> },
    { id: 'gcash', label: 'Pay with GCash', icon: <Wallet className="w-5 h-5" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-5 h-5" />, badge: unreadCount || undefined },
    { id: 'store', label: 'My Store', icon: <Store className="w-5 h-5" /> },
    { id: 'profile', label: 'Account Profile', icon: <UserCog className="w-5 h-5" /> },
  ];

  const selectTab = (next: CustomerTab) => {
    setTab(next);
    setSidebarOpen(false);
  };

  const handlePayGcash = (e: React.FormEvent) => {
    e.preventDefault();
    setGcashMsg(null);
    const amt = Number(gcashAmt);
    if (!Number.isFinite(amt) || amt <= 0) {
      setGcashMsg({ ok: false, text: 'Please enter a valid payment amount.' });
      return;
    }
    if (amt > myBalance.remainingBalance) {
      setGcashMsg({
        ok: false,
        text: `Amount cannot exceed your remaining balance (${formatPeso(myBalance.remainingBalance)}).`,
      });
      return;
    }
    const res = onSimulateCustomerGcash({
      amount: amt,
      simulatedStatus: gcashSimStatus,
      idempotencyKey: gcashIdemKey,
    });
    if (!res.ok) {
      setGcashMsg({ ok: false, text: res.error || 'Could not initiate demo payment.' });
      return;
    }
    setGcashMsg({
      ok: true,
      text:
        gcashSimStatus === 'verified'
          ? `Simulated GCash payment verified! ${formatPeso(amt)} deducted from your balance.`
          : gcashSimStatus === 'pending'
          ? 'Payment is Pending confirmation. Your remaining balance has not changed yet.'
          : 'Simulated payment Failed. Your remaining balance was not changed.',
    });
    setGcashAmt('');
    setGcashIdemKey(createId('CIDM'));
    if (res.payment) setReceiptPayment(res.payment);
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-[#DFE7E2] sticky top-0 h-screen no-print">
        <div className="h-16 px-6 flex items-center border-b border-[#DFE7E2]">
          <span className="text-xl font-extrabold tracking-tight text-[#14532D]">StoreLedger</span>
        </div>
        <div className="px-6 py-4 border-b border-[#DFE7E2]">
          <div className="text-xs font-medium text-[#4C6256]">Customer Account</div>
          <div className="text-sm font-bold text-[#0F2117] truncate mt-0.5">{customer.fullName}</div>
          <div className="text-xs text-[#4C6256] truncate mt-0.5">{store.storeName}</div>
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
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-[#0F2117]/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#DFE7E2] z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#DFE7E2]">
              <span className="text-lg font-extrabold text-[#14532D]">StoreLedger</span>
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

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#DFE7E2] px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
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
              <span className="hidden sm:inline">{store.storeName}</span>
              <span className="hidden sm:inline mx-2">/</span>
              <span className="font-semibold text-[#0F2117]">
                {navItems.find((i) => i.id === tab)?.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => selectTab('gcash')}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Pay with GCash
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          <div className="flex items-center gap-2 text-xs text-[#4C6256] bg-white border border-[#DFE7E2] rounded-xl px-4 py-2.5">
            <Lock className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
            <span>
              Protected View: You can view only your own records at <strong>{store.storeName}</strong>. Only the store owner can edit debt or cash records.
            </span>
          </div>

          {tab === 'overview' && (
            <>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">
                  Hello, {customer.fullName.split(' ')[0]}
                </h1>
                <p className="text-sm text-[#4C6256] mt-1">
                  Connected store: <strong>{store.storeName}</strong> ({store.connectionCode})
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[#DFE7E2]">
                <div className="p-6">
                  <div className="text-xs font-medium text-[#4C6256]">Total Recorded Debt</div>
                  <div className="text-3xl font-bold font-mono text-[#0F2117] tabular-nums mt-2">
                    {formatPeso(myBalance.totalDebt)}
                  </div>
                </div>
                <div className="p-6">
                  <div className="text-xs font-medium text-[#15803D]">Total Verified Payments</div>
                  <div className="text-3xl font-bold font-mono text-[#15803D] tabular-nums mt-2">
                    {formatPeso(myBalance.totalVerifiedPayments)}
                  </div>
                </div>
                <div className="p-6">
                  <div className="text-xs font-medium text-[#B45309]">Remaining Balance</div>
                  <div className="text-3xl font-bold font-mono text-[#B45309] tabular-nums mt-2">
                    {formatPeso(myBalance.remainingBalance)}
                  </div>
                  {myBalance.totalPendingPayments > 0 && (
                    <div className="text-xs text-[#4C6256] mt-1 tabular-nums">
                      Pending GCash: {formatPeso(myBalance.totalPendingPayments)} (not deducted yet)
                    </div>
                  )}
                </div>
              </div>

              {/* Utang Coins Limit Card */}
              <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Coins className="w-5 h-5 text-[#15803D]" />
                    <h2 className="text-base font-bold text-[#0F2117]">
                      Your Utang Coins Limit (1 coin = ₱1.00)
                    </h2>
                  </div>
                  <div
                    className={`font-mono text-base font-bold tabular-nums ${
                      myCoinLimit.isAtLimit ? 'text-[#B91C1C]' : 'text-[#15803D]'
                    }`}
                  >
                    {formatCoins(myCoinLimit.coinsAvailable)} available
                  </div>
                </div>
                <div className="h-3 rounded-full bg-[#F3FAF6] overflow-hidden border border-[#DFE7E2]">
                  <div
                    className={`h-full transition-all ${
                      myCoinLimit.isAtLimit ? 'bg-[#B91C1C]' : 'bg-[#15803D]'
                    }`}
                    style={{ width: `${myCoinLimit.percentUsed}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-xs text-[#4C6256] tabular-nums">
                  <span>
                    Used: <strong>{formatCoins(myCoinLimit.coinsUsed)}</strong> ({myCoinLimit.percentUsed}%)
                  </span>
                  <span>
                    Limit: <strong>{formatCoins(myCoinLimit.effectiveLimit)}</strong>
                    {myCoinLimit.isCustomLimit ? ' · Custom store limit' : ' · Store default limit'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#DFE7E2] flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#0F2117]">Recent Debts</h2>
                    <button
                      type="button"
                      onClick={() => selectTab('debts')}
                      className="text-sm font-semibold text-[#15803D] hover:underline cursor-pointer"
                    >
                      See all
                    </button>
                  </div>
                  <div className="divide-y divide-[#DFE7E2]">
                    {myDebts.slice(0, 4).map((d) => (
                      <div key={d.id} className="px-6 py-3.5 flex justify-between gap-4 text-sm">
                        <div>
                          <div className="font-medium text-[#0F2117]">{d.description}</div>
                          <div className="text-xs text-[#4C6256] tabular-nums">
                            {formatShortDate(d.transactionDate)} · {d.transactionId}
                          </div>
                        </div>
                        <div className="font-mono font-semibold text-[#0F2117] tabular-nums shrink-0">
                          {formatPeso(d.amount)}
                        </div>
                      </div>
                    ))}
                    {myDebts.length === 0 && (
                      <div className="px-6 py-8 text-sm text-[#4C6256] text-center">No debt records yet.</div>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#DFE7E2] flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#0F2117]">Recent Payments</h2>
                    <button
                      type="button"
                      onClick={() => selectTab('payments')}
                      className="text-sm font-semibold text-[#15803D] hover:underline cursor-pointer"
                    >
                      See all
                    </button>
                  </div>
                  <div className="divide-y divide-[#DFE7E2]">
                    {myPayments.slice(0, 4).map((p) => (
                      <div key={p.id} className="px-6 py-3.5 flex justify-between gap-4 text-sm">
                        <div>
                          <div className="font-medium text-[#0F2117]">
                            {p.method === 'gcash' ? 'GCash Demo' : 'Cash'} ·{' '}
                            <span
                              className={
                                p.status === 'verified'
                                  ? 'text-[#15803D] font-semibold'
                                  : p.status === 'pending'
                                  ? 'text-[#B45309] font-semibold'
                                  : 'text-[#B91C1C] font-semibold'
                              }
                            >
                              {p.status}
                            </span>
                          </div>
                          <div className="text-xs text-[#4C6256] tabular-nums">
                            {formatDateTime(p.createdAt)} · {p.receiptId}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-[#15803D] tabular-nums">
                            {formatPeso(p.status === 'verified' ? p.amountApplied : p.amountAttempted)}
                          </div>
                          <button
                            type="button"
                            onClick={() => setReceiptPayment(p)}
                            className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
                          >
                            Receipt
                          </button>
                        </div>
                      </div>
                    ))}
                    {myPayments.length === 0 && (
                      <div className="px-6 py-8 text-sm text-[#4C6256] text-center">No payments yet.</div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'debts' && (
            <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
              <div className="px-6 py-4 border-b border-[#DFE7E2]">
                <h1 className="text-xl font-bold text-[#0F2117]">Debt History</h1>
              </div>
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                    <th className="py-3 px-5">Date / ID</th>
                    <th className="py-3 px-5">Items / Description</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE7E2] text-sm">
                  {myDebts.map((d) => (
                    <tr key={d.id}>
                      <td className="py-3.5 px-5 tabular-nums whitespace-nowrap">
                        <div className="font-medium text-[#0F2117]">{formatShortDate(d.transactionDate)}</div>
                        <div className="font-mono text-xs text-[#4C6256]">{d.transactionId}</div>
                      </td>
                      <td className="py-3.5 px-5 text-[#0F2117]">{d.description}</td>
                      <td className="py-3.5 px-5 text-right font-mono font-bold text-[#0F2117] tabular-nums">
                        {formatPeso(d.amount)}
                      </td>
                    </tr>
                  ))}
                  {myDebts.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-10 text-center text-[#4C6256]">No debts recorded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'payments' && (
            <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
              <div className="px-6 py-4 border-b border-[#DFE7E2]">
                <h1 className="text-xl font-bold text-[#0F2117]">Payment History & Receipts</h1>
              </div>
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                    <th className="py-3 px-5">Receipt / Date</th>
                    <th className="py-3 px-5">Method</th>
                    <th className="py-3 px-5">Status</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                    <th className="py-3 px-5 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE7E2] text-sm">
                  {myPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3.5 px-5">
                        <div className="font-mono text-xs font-semibold text-[#0F2117]">{p.receiptId}</div>
                        <div className="text-xs text-[#4C6256] tabular-nums">{formatDateTime(p.createdAt)}</div>
                      </td>
                      <td className="py-3.5 px-5 uppercase text-xs font-semibold text-[#4C6256]">
                        {p.method}
                      </td>
                      <td className="py-3.5 px-5">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            p.status === 'verified'
                              ? 'text-[#15803D]'
                              : p.status === 'pending'
                              ? 'text-[#B45309]'
                              : 'text-[#B91C1C]'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums">
                        {formatPeso(p.status === 'verified' ? p.amountApplied : p.amountAttempted)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptPayment(p)}
                          className="px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#EFFAF3] border border-[#B2E6C7] rounded-lg hover:bg-[#D8F3E2] cursor-pointer"
                        >
                          View Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                  {myPayments.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#4C6256]">No payments recorded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'gcash' && (
            <form
              onSubmit={handlePayGcash}
              className="max-w-lg bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-5"
            >
              <div>
                <h1 className="text-xl font-bold text-[#0F2117]">Pay with GCash (Demo Sandbox)</h1>
                <p className="text-sm text-[#4C6256] mt-1">
                  Remaining balance at {store.storeName}:{' '}
                  <strong className="font-mono text-[#0F2117] tabular-nums">
                    {formatPeso(myBalance.remainingBalance)}
                  </strong>
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E3A8A] leading-relaxed">
                <strong>Simulated Payment Notice:</strong> No real money is moved in Stage 1. Authorized merchant GCash verification will be connected in Stage 4.
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">Amount to Pay (₱)</label>
                <input
                  type="number"
                  min="1"
                  max={myBalance.remainingBalance || undefined}
                  step="0.01"
                  value={gcashAmt}
                  onChange={(e) => setGcashAmt(e.target.value)}
                  placeholder={myBalance.remainingBalance > 0 ? String(myBalance.remainingBalance) : '0.00'}
                  className="w-full h-12 px-4 font-mono text-lg border border-[#DFE7E2] rounded-xl tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                  Demo Provider Outcome
                </label>
                <select
                  value={gcashSimStatus}
                  onChange={(e) => setGcashSimStatus(e.target.value as PaymentStatus)}
                  className="w-full h-12 px-3 text-base border border-[#DFE7E2] rounded-xl"
                >
                  <option value="verified">Verified (Completes payment & updates balance)</option>
                  <option value="pending">Pending (Awaiting verification)</option>
                  <option value="failed">Failed (Declined transaction)</option>
                </select>
              </div>

              {gcashMsg && (
                <div
                  className={`p-3.5 rounded-xl text-sm font-medium border ${
                    gcashMsg.ok
                      ? 'bg-[#EFFAF3] border-[#B2E6C7] text-[#14532D]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  }`}
                >
                  {gcashMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={myBalance.remainingBalance <= 0}
                className="w-full h-12 text-base font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
              >
                {myBalance.remainingBalance <= 0 ? 'No Outstanding Balance' : 'Submit Demo GCash Payment'}
              </button>
            </form>
          )}

          {tab === 'notifications' && (
            <NotificationPanel
              notifications={myNotifications}
              onMarkRead={onMarkNotificationRead}
              onMarkAllRead={onMarkAllNotificationsRead}
              title="Your Notifications"
            />
          )}

          {tab === 'products' && (
            <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
              <div className="px-6 py-4 border-b border-[#DFE7E2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold text-[#0F2117]">Store Products & Utang Eligibility</h1>
                  <p className="text-xs text-[#4C6256] mt-0.5">
                    Prices in {store.storeName} · You currently have{' '}
                    <strong className="font-mono text-[#15803D]">
                      {formatCoins(myCoinLimit.coinsAvailable)}
                    </strong>{' '}
                    available for utang.
                  </p>
                </div>
              </div>
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                    <th className="py-3 px-5">Product</th>
                    <th className="py-3 px-5">Category</th>
                    <th className="py-3 px-5 text-right">Price / Coins</th>
                    <th className="py-3 px-5">Utang Availability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE7E2] text-sm">
                  {storeProducts.map((prod) => (
                    <tr key={prod.id}>
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-[#0F2117]">{prod.name}</div>
                        <div className="text-xs text-[#4C6256]">per {prod.unit}</div>
                      </td>
                      <td className="py-3.5 px-5 text-[#4C6256]">{prod.category}</td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="font-mono font-bold text-[#0F2117] tabular-nums">
                          {formatPeso(prod.unitPrice)}
                        </div>
                        <div className="font-mono text-xs text-[#15803D] tabular-nums">
                          {formatCoins(prod.unitPrice)}
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        {prod.allowUtang ? (
                          <div className="text-xs">
                            <span className="font-semibold text-[#15803D]">Allowed on Utang</span>
                            {prod.maxUtangQty ? (
                              <span className="text-[#4C6256]"> · Max {prod.maxUtangQty} {prod.unit}/order</span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-[#B91C1C]">Cash Only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {storeProducts.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-[#4C6256]">
                        No store products listed yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'store' && (
            <div className="max-w-xl bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-3">
              <h1 className="text-xl font-bold text-[#0F2117]">Connected Store</h1>
              <dl className="space-y-3 text-sm pt-2 border-t border-[#DFE7E2]">
                <div>
                  <dt className="text-[#4C6256]">Store Name</dt>
                  <dd className="text-base font-bold text-[#0F2117]">{store.storeName}</dd>
                </div>
                <div>
                  <dt className="text-[#4C6256]">Store Owner</dt>
                  <dd className="text-[#0F2117]">{store.ownerName}</dd>
                </div>
                <div>
                  <dt className="text-[#4C6256]">Store Connection Code</dt>
                  <dd className="font-mono font-semibold text-[#15803D]">{store.connectionCode}</dd>
                </div>
                <div>
                  <dt className="text-[#4C6256]">Address</dt>
                  <dd className="text-[#0F2117]">{store.address}</dd>
                </div>
                <div>
                  <dt className="text-[#4C6256]">Contact Number</dt>
                  <dd className="font-mono text-[#0F2117]">{store.contactNumber}</dd>
                </div>
              </dl>
            </div>
          )}

          {tab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-4">
                <h2 className="text-xl font-bold text-[#0F2117]">Personal Information</h2>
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
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1">Email</label>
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
                    setProfMsg('Profile updated.');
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
                      setPassMsg({ ok: true, text: 'Password updated.' });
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

      {receiptPayment && (
        <ReceiptModal
          payment={receiptPayment}
          store={store}
          customer={customer}
          onClose={() => setReceiptPayment(null)}
        />
      )}
    </div>
  );
};

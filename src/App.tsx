import { useEffect, useState } from 'react';
import { Clock, AlertCircle, LogOut } from 'lucide-react';
import type {
  AuditLogEntry,
  DebtLineItem,
  ExcessHandling,
  NotificationItem,
  PaymentRecord,
  SessionState,
  StoreLedgerDatabase,
  StoreStatus,
} from './types/ledger';
import {
  createId,
  createStoreConnectionCode,
  formatPeso,
  generateSalt,
  hashPassword,
  todayIsoDate,
  verifyPassword,
} from './utils/crypto';
import {
  calculateCashPayment,
  computeCoinLimitSummary,
  computeCustomerBalance,
  formatCoins,
  roundMoney,
} from './utils/ledgerMath';
import {
  loadDatabase,
  loadSession,
  resetDemoDatabase,
  saveDatabase,
  saveSession,
} from './utils/storage';
import { LandingAndAuth, type AuthMode } from './components/LandingAndAuth';
import { AdminDashboard } from './components/AdminDashboard';
import { StoreOwnerDashboard } from './components/StoreOwnerDashboard';
import { CustomerDashboard } from './components/CustomerDashboard';

function readUrlIntent(): { mode: AuthMode; connectCode: string } {
  if (typeof window === 'undefined') return { mode: 'landing', connectCode: '' };
  const params = new URLSearchParams(window.location.search);
  const connectCode = (params.get('connect') || '').trim().toUpperCase();
  const view = (params.get('view') || '').trim().toLowerCase();
  if (connectCode) return { mode: 'register_customer', connectCode };
  if (view === 'download') return { mode: 'download', connectCode: '' };
  return { mode: 'landing', connectCode: '' };
}

export default function App() {
  const [db, setDb] = useState<StoreLedgerDatabase | null>(null);
  const [session, setSession] = useState<SessionState | null>(() => loadSession());
  const [toast, setToast] = useState<string | null>(null);
  const [urlIntent] = useState(() => readUrlIntent());

  useEffect(() => {
    let active = true;
    loadDatabase().then((loaded) => {
      if (active) setDb(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const commitDb = (updater: (prev: StoreLedgerDatabase) => StoreLedgerDatabase) => {
    setDb((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      saveDatabase(next);
      return next;
    });
  };

  const currentUser = db && session ? db.users.find((u) => u.id === session.userId) ?? null : null;

  const pushAudit = (
    draft: StoreLedgerDatabase,
    entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
  ): AuditLogEntry[] => [
    {
      ...entry,
      id: createId('AUD'),
      timestamp: new Date().toISOString(),
    },
    ...draft.auditLogs,
  ];

  const pushNotif = (
    draft: StoreLedgerDatabase,
    notif: Omit<NotificationItem, 'id' | 'createdAt' | 'isRead'>
  ): NotificationItem[] => [
    {
      ...notif,
      id: createId('NTF'),
      isRead: false,
      createdAt: new Date().toISOString(),
    },
    ...draft.notifications,
  ];

  const handleLogin = async (username: string, password: string) => {
    if (!db) return { ok: false, error: 'Database still loading.' };
    const normalized = username.toLowerCase();
    const user = db.users.find(
      (u) => u.username.toLowerCase() === normalized || u.email.toLowerCase() === normalized
    );
    if (!user) return { ok: false, error: 'Account not found. Check your username and try again.' };
    const valid = await verifyPassword(password, user.passwordSalt, user.passwordHash);
    if (!valid) return { ok: false, error: 'Incorrect password.' };
    const nextSession: SessionState = {
      userId: user.id,
      role: user.role,
      loginAt: new Date().toISOString(),
    };
    setSession(nextSession);
    saveSession(nextSession);
    return { ok: true };
  };

  const handleLogout = () => {
    setSession(null);
    saveSession(null);
  };

  const handleResetDemoData = async () => {
    const fresh = await resetDemoDatabase();
    setDb(fresh);
    setSession(null);
    showToast('Demo data reset to default.');
  };

  const handleRegisterStore = async (payload: {
    ownerName: string;
    storeName: string;
    address: string;
    contactNumber: string;
    email: string;
    username: string;
    password: string;
  }) => {
    if (!db) return { ok: false, error: 'Please try again in a moment.' };
    const exists = db.users.some(
      (u) =>
        u.username.toLowerCase() === payload.username.toLowerCase() ||
        u.email.toLowerCase() === payload.email.toLowerCase()
    );
    if (exists) return { ok: false, error: 'That username or email is already registered.' };

    const salt = generateSalt();
    const passwordHash = await hashPassword(payload.password, salt);
    const now = new Date().toISOString();
    const userId = createId('USR');
    const storeId = createId('STR');
    let connectionCode = createStoreConnectionCode();
    while (db.stores.some((s) => s.connectionCode === connectionCode)) {
      connectionCode = createStoreConnectionCode();
    }

    commitDb((prev) => ({
      ...prev,
      users: [
        ...prev.users,
        {
          id: userId,
          role: 'store_owner',
          fullName: payload.ownerName,
          email: payload.email,
          username: payload.username,
          contactNumber: payload.contactNumber,
          passwordSalt: salt,
          passwordHash,
          storeId,
          createdAt: now,
          updatedAt: now,
        },
      ],
      stores: [
        ...prev.stores,
        {
          id: storeId,
          ownerUserId: userId,
          ownerName: payload.ownerName,
          storeName: payload.storeName,
          address: payload.address,
          contactNumber: payload.contactNumber,
          email: payload.email,
          connectionCode,
          status: 'pending',
          defaultUtangCoinLimit: 1000,
          createdAt: now,
          updatedAt: now,
        },
      ],
      auditLogs: pushAudit(prev, {
        actorId: userId,
        actorName: payload.ownerName,
        actorRole: 'store_owner',
        storeId,
        action: 'STORE_REGISTERED',
        entityType: 'store',
        entityId: storeId,
        summary: `New store registration submitted: ${payload.storeName} (${connectionCode}).`,
      }),
      notifications: pushNotif(
        {
          ...prev,
          notifications: pushNotif(prev, {
            recipientRole: 'store_owner',
            recipientUserId: userId,
            storeId,
            title: 'Application Pending Review',
            message: `${payload.storeName} is awaiting System Administrator approval.`,
            kind: 'store',
          }),
        },
        {
          recipientRole: 'admin',
          storeId,
          title: 'New Store Registration',
          message: `${payload.storeName} (${payload.ownerName}) applied and is pending approval.`,
          kind: 'store',
        }
      ),
    }));

    return { ok: true, connectionCode };
  };

  const handleRegisterCustomer = async (payload: {
    fullName: string;
    contactNumber: string;
    email: string;
    username: string;
    password: string;
    storeConnectionCode: string;
  }) => {
    if (!db) return { ok: false, error: 'Please try again in a moment.' };
    const store = db.stores.find(
      (s) =>
        s.connectionCode.toUpperCase() === payload.storeConnectionCode.toUpperCase() &&
        s.status === 'approved'
    );
    if (!store) {
      return { ok: false, error: 'Invalid or unapproved store connection code.' };
    }
    const exists = db.users.some(
      (u) =>
        u.username.toLowerCase() === payload.username.toLowerCase() ||
        u.email.toLowerCase() === payload.email.toLowerCase()
    );
    if (exists) return { ok: false, error: 'That username or email is already registered.' };

    const salt = generateSalt();
    const passwordHash = await hashPassword(payload.password, salt);
    const now = new Date().toISOString();
    const userId = createId('USR');
    const customerId = createId('CUST');

    commitDb((prev) => ({
      ...prev,
      users: [
        ...prev.users,
        {
          id: userId,
          role: 'customer',
          fullName: payload.fullName,
          email: payload.email,
          username: payload.username,
          contactNumber: payload.contactNumber,
          passwordSalt: salt,
          passwordHash,
          storeId: store.id,
          customerId,
          createdAt: now,
          updatedAt: now,
        },
      ],
      customers: [
        ...prev.customers,
        {
          id: customerId,
          storeId: store.id,
          userId,
          fullName: payload.fullName,
          contactNumber: payload.contactNumber,
          email: payload.email,
          address: '',
          status: 'active',
          storeCredit: 0,
          createdAt: now,
          updatedAt: now,
        },
      ],
      auditLogs: pushAudit(prev, {
        actorId: userId,
        actorName: payload.fullName,
        actorRole: 'customer',
        storeId: store.id,
        action: 'CUSTOMER_REGISTERED',
        entityType: 'customer',
        entityId: customerId,
        summary: `${payload.fullName} connected to ${store.storeName} via store code.`,
      }),
      notifications: pushNotif(prev, {
        recipientRole: 'store_owner',
        recipientUserId: store.ownerUserId,
        storeId: store.id,
        customerId,
        title: 'New Customer Connected',
        message: `${payload.fullName} registered and connected to ${store.storeName}.`,
        kind: 'customer',
      }),
    }));

    return { ok: true };
  };

  const handleUpdateStoreStatus = (storeId: string, status: StoreStatus, reason?: string) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    commitDb((prev) => {
      const store = prev.stores.find((s) => s.id === storeId);
      if (!store) return prev;
      const now = new Date().toISOString();
      const actionMap: Record<StoreStatus, string> = {
        approved: 'STORE_APPROVED',
        rejected: 'STORE_REJECTED',
        suspended: 'STORE_SUSPENDED',
        pending: 'STORE_SET_PENDING',
      };
      return {
        ...prev,
        stores: prev.stores.map((s) =>
          s.id === storeId
            ? {
                ...s,
                status,
                rejectionReason: status === 'approved' ? undefined : reason || s.rejectionReason,
                updatedAt: now,
              }
            : s
        ),
        auditLogs: pushAudit(prev, {
          actorId: currentUser.id,
          actorName: currentUser.fullName,
          actorRole: 'admin',
          storeId,
          action: actionMap[status],
          entityType: 'store',
          entityId: storeId,
          summary: `${store.storeName} status updated to ${status.toUpperCase()}.`,
          details: reason,
        }),
        notifications: pushNotif(prev, {
          recipientRole: 'store_owner',
          recipientUserId: store.ownerUserId,
          storeId,
          title: `Store Account ${status.charAt(0).toUpperCase() + status.slice(1)}`,
          message:
            status === 'approved'
              ? `${store.storeName} is approved! You now have full Store Owner dashboard access.`
              : `${store.storeName} status changed to ${status}.${reason ? ` Reason: ${reason}` : ''}`,
          kind: 'store',
        }),
      };
    });
    showToast(`Store status updated to ${status}.`);
  };

  const handleMarkNotificationRead = (id: string) => {
    commitDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    if (!currentUser) return;
    commitDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => {
        if (currentUser.role === 'admin' && n.recipientRole === 'admin') {
          return { ...n, isRead: true };
        }
        if (currentUser.role === 'store_owner' && n.storeId === currentUser.storeId && n.recipientRole === 'store_owner') {
          return { ...n, isRead: true };
        }
        if (currentUser.role === 'customer' && n.recipientRole === 'customer' && n.recipientUserId === currentUser.id) {
          return { ...n, isRead: true };
        }
        return n;
      }),
    }));
  };

  const handleUpdateProfile = (payload: { fullName: string; contactNumber: string; email: string }) => {
    if (!currentUser) return;
    const now = new Date().toISOString();
    commitDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              fullName: payload.fullName.trim() || u.fullName,
              contactNumber: payload.contactNumber.trim() || u.contactNumber,
              email: payload.email.trim() || u.email,
              updatedAt: now,
            }
          : u
      ),
      customers: currentUser.customerId
        ? prev.customers.map((c) =>
            c.id === currentUser.customerId
              ? {
                  ...c,
                  fullName: payload.fullName.trim() || c.fullName,
                  contactNumber: payload.contactNumber.trim() || c.contactNumber,
                  email: payload.email.trim() || c.email,
                  updatedAt: now,
                }
              : c
          )
        : prev.customers,
    }));
    showToast('Profile saved.');
  };

  const handleChangePassword = async (oldPass: string, newPass: string) => {
    if (!currentUser) return { ok: false, error: 'Not signed in.' };
    if (newPass.length < 6) return { ok: false, error: 'New password must be at least 6 characters.' };
    const valid = await verifyPassword(oldPass, currentUser.passwordSalt, currentUser.passwordHash);
    if (!valid) return { ok: false, error: 'Current password is incorrect.' };
    const nextSalt = generateSalt();
    const nextHash = await hashPassword(newPass, nextSalt);
    commitDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id
          ? { ...u, passwordSalt: nextSalt, passwordHash: nextHash, updatedAt: new Date().toISOString() }
          : u
      ),
      auditLogs: pushAudit(prev, {
        actorId: currentUser.id,
        actorName: currentUser.fullName,
        actorRole: currentUser.role,
        storeId: currentUser.storeId,
        action: 'PASSWORD_CHANGED',
        entityType: 'security',
        entityId: currentUser.id,
        summary: `${currentUser.fullName} updated their account password.`,
      }),
    }));
    return { ok: true };
  };

  if (!db) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="text-xl font-extrabold text-[#14532D]">StoreLedger</div>
          <p className="text-sm text-[#4C6256]">Loading your digital utang notebook...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated view
  if (!currentUser) {
    return (
      <>
        <LandingAndAuth
          stores={db.stores}
          initialMode={urlIntent.mode}
          initialConnectCode={urlIntent.connectCode}
          onLogin={handleLogin}
          onRegisterStore={handleRegisterStore}
          onRegisterCustomer={handleRegisterCustomer}
          onResetDemoData={handleResetDemoData}
        />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-[#0F2117] text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg">
            {toast}
          </div>
        )}
      </>
    );
  }

  // ADMIN
  if (currentUser.role === 'admin') {
    return (
      <>
        <AdminDashboard
          db={db}
          currentUser={currentUser}
          onUpdateStoreStatus={handleUpdateStoreStatus}
          onUpdateProfile={handleUpdateProfile}
          onChangePassword={handleChangePassword}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onLogout={handleLogout}
        />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-[#0F2117] text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg no-print">
            {toast}
          </div>
        )}
      </>
    );
  }

  // STORE OWNER
  if (currentUser.role === 'store_owner') {
    const store = db.stores.find((s) => s.id === currentUser.storeId);
    if (!store) {
      return (
        <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-6">
          <div className="bg-white border border-[#DFE7E2] rounded-2xl p-8 max-w-md text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-[#B91C1C] mx-auto" />
            <h1 className="text-xl font-bold text-[#0F2117]">Store Not Found</h1>
            <button
              type="button"
              onClick={handleLogout}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-xl cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      );
    }

    // Strict approval gate: Only APPROVED store owners get full dashboard access
    if (store.status !== 'approved') {
      return (
        <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-6">
          <div className="bg-white border border-[#DFE7E2] rounded-2xl p-8 max-w-lg w-full space-y-5">
            <div className="flex items-center gap-3">
              {store.status === 'pending' ? (
                <Clock className="w-9 h-9 text-[#B45309] shrink-0" />
              ) : (
                <AlertCircle className="w-9 h-9 text-[#B91C1C] shrink-0" />
              )}
              <div>
                <div className="text-xs font-semibold text-[#4C6256]">Store Registration Status</div>
                <h1 className="text-2xl font-bold text-[#0F2117] capitalize">{store.status}</h1>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F7FAF8] border border-[#DFE7E2] text-sm space-y-1">
              <div className="font-bold text-[#0F2117]">{store.storeName}</div>
              <div className="text-[#4C6256]">
                Code: <span className="font-mono">{store.connectionCode}</span> · {store.ownerName}
              </div>
              <div className="text-xs text-[#4C6256]">{store.address}</div>
            </div>

            <p className="text-sm text-[#4C6256] leading-relaxed">
              {store.status === 'pending' &&
                'Your store account is waiting for System Administrator approval before you can access the full StoreLedger dashboard.'}
              {store.status === 'rejected' &&
                `Your store registration was rejected. ${store.rejectionReason || 'Please contact the platform administrator.'}`}
              {store.status === 'suspended' &&
                `Your store account is currently suspended. ${store.rejectionReason || 'Please contact the platform administrator.'}`}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Log Out
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <>
        <StoreOwnerDashboard
          db={db}
          currentUser={currentUser}
          store={store}
          onAddCustomer={(payload) => {
            const now = new Date().toISOString();
            const custId = createId('CUST');
            commitDb((prev) => ({
              ...prev,
              customers: [
                ...prev.customers,
                {
                  id: custId,
                  storeId: store.id,
                  fullName: payload.fullName,
                  contactNumber: payload.contactNumber,
                  email: payload.email,
                  address: payload.address,
                  status: 'active',
                  storeCredit: 0,
                  createdAt: now,
                  updatedAt: now,
                },
              ],
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'CUSTOMER_ADDED',
                entityType: 'customer',
                entityId: custId,
                summary: `Added customer ${payload.fullName}.`,
              }),
            }));
            showToast(`Added ${payload.fullName}.`);
            return { ok: true };
          }}
          onAddProduct={(payload) => {
            const now = new Date().toISOString();
            const prodId = createId('PRD');
            const unitPrice = roundMoney(payload.unitPrice);
            if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
              return { ok: false, error: 'Product price must be greater than ₱0.' };
            }
            commitDb((prev) => ({
              ...prev,
              products: [
                {
                  id: prodId,
                  storeId: store.id,
                  name: payload.name,
                  category: payload.category || 'General',
                  unitPrice,
                  unit: payload.unit || 'pc',
                  stockQty: Math.max(0, Math.floor(payload.stockQty || 0)),
                  allowUtang: payload.allowUtang,
                  maxUtangQty:
                    payload.allowUtang && payload.maxUtangQty && payload.maxUtangQty > 0
                      ? Math.floor(payload.maxUtangQty)
                      : undefined,
                  isActive: true,
                  createdAt: now,
                  updatedAt: now,
                },
                ...prev.products,
              ],
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'PRODUCT_ADDED',
                entityType: 'product',
                entityId: prodId,
                summary: `Added product ${payload.name} (${formatPeso(unitPrice)} / ${payload.unit || 'pc'}).`,
                details: payload.allowUtang
                  ? `Utang allowed${payload.maxUtangQty ? ` · max ${payload.maxUtangQty} ${payload.unit || 'pc'} per transaction` : ''}.`
                  : 'Cash only (not allowed on utang).',
              }),
            }));
            showToast(`Added product ${payload.name}.`);
            return { ok: true };
          }}
          onUpdateProduct={(productId, payload) => {
            const unitPrice = roundMoney(payload.unitPrice);
            commitDb((prev) => ({
              ...prev,
              products: prev.products.map((p) =>
                p.id === productId && p.storeId === store.id
                  ? {
                      ...p,
                      name: payload.name,
                      category: payload.category || 'General',
                      unitPrice: unitPrice > 0 ? unitPrice : p.unitPrice,
                      unit: payload.unit || p.unit,
                      stockQty: Math.max(0, Math.floor(payload.stockQty)),
                      allowUtang: payload.allowUtang,
                      maxUtangQty:
                        payload.allowUtang && payload.maxUtangQty && payload.maxUtangQty > 0
                          ? Math.floor(payload.maxUtangQty)
                          : undefined,
                      isActive: payload.isActive,
                      updatedAt: new Date().toISOString(),
                    }
                  : p
              ),
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'PRODUCT_UPDATED',
                entityType: 'product',
                entityId: productId,
                summary: `Updated product ${payload.name} (${formatPeso(unitPrice)}).`,
              }),
            }));
            showToast(`Updated ${payload.name}.`);
          }}
          onDeleteProduct={(productId) => {
            const target = db.products.find((p) => p.id === productId && p.storeId === store.id);
            if (!target) return;
            commitDb((prev) => ({
              ...prev,
              products: prev.products.filter((p) => p.id !== productId),
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'PRODUCT_REMOVED',
                entityType: 'product',
                entityId: productId,
                summary: `Removed product ${target.name} from catalog.`,
              }),
            }));
            showToast(`Removed ${target.name}.`);
          }}
          onUpdateCustomer={(customerId, payload) => {
            commitDb((prev) => ({
              ...prev,
              customers: prev.customers.map((c) =>
                c.id === customerId && c.storeId === store.id
                  ? {
                      ...c,
                      fullName: payload.fullName,
                      contactNumber: payload.contactNumber,
                      email: payload.email,
                      address: payload.address,
                      status: payload.status,
                      utangCoinLimit: payload.utangCoinLimit,
                      updatedAt: new Date().toISOString(),
                    }
                  : c
              ),
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'CUSTOMER_UPDATED',
                entityType: 'customer',
                entityId: customerId,
                summary: `Updated customer profile for ${payload.fullName}.`,
                details:
                  typeof payload.utangCoinLimit === 'number'
                    ? `Custom utang limit: ${formatCoins(payload.utangCoinLimit)}`
                    : 'Using store default utang coin limit',
              }),
            }));
            showToast('Customer updated.');
          }}
          onAddDebt={(payload) => {
            const cust = db.customers.find(
              (c) => c.id === payload.customerId && c.storeId === store.id
            );
            if (!cust) return { ok: false, error: 'Customer not found in your store.' };
            const amt = roundMoney(payload.amount);
            const balBefore = computeCustomerBalance(cust.id, db.debts, db.payments).remainingBalance;
            const limitInfo = computeCoinLimitSummary(
              balBefore,
              store.defaultUtangCoinLimit,
              cust.utangCoinLimit
            );
            if (amt > limitInfo.coinsAvailable) {
              const shortBy = roundMoney(amt - limitInfo.coinsAvailable);
              return {
                ok: false,
                error: `Utang coin limit exceeded by ${formatCoins(shortBy)} (${formatPeso(shortBy)}). ${cust.fullName} only has ${formatCoins(limitInfo.coinsAvailable)} available out of ${formatCoins(limitInfo.effectiveLimit)}.`,
              };
            }
            const items: DebtLineItem[] | undefined = payload.items?.length ? payload.items : undefined;
            const now = new Date().toISOString();
            const debtId = createId('DBTREC');
            const txId = createId('DBT');
            const balAfter = roundMoney(balBefore + amt);

            commitDb((prev) => ({
              ...prev,
              products: items
                ? prev.products.map((prod) => {
                    const used = items.find((i) => i.productId === prod.id);
                    if (!used) return prod;
                    return {
                      ...prod,
                      stockQty: Math.max(0, prod.stockQty - used.quantity),
                      updatedAt: now,
                    };
                  })
                : prev.products,
              debts: [
                {
                  id: debtId,
                  transactionId: txId,
                  storeId: store.id,
                  customerId: cust.id,
                  amount: amt,
                  coinsUsed: amt,
                  items,
                  description: payload.description,
                  transactionDate: payload.transactionDate,
                  recordedBy: currentUser.fullName,
                  createdAt: now,
                  updatedAt: now,
                  editedCount: 0,
                },
                ...prev.debts,
              ],
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'DEBT_RECORDED',
                entityType: 'debt',
                entityId: debtId,
                summary: `Recorded ${formatPeso(amt)} (${formatCoins(amt)}) utang for ${cust.fullName} (${txId}).`,
                details: payload.description,
              }),
              notifications: pushNotif(prev, {
                recipientRole: 'customer',
                recipientUserId: cust.userId,
                storeId: store.id,
                customerId: cust.id,
                title: 'New Debt Recorded',
                message: `${store.storeName} recorded ${formatPeso(amt)} (${payload.description}). Updated balance: ${formatPeso(balAfter)}. Remaining coins: ${formatCoins(Math.max(0, limitInfo.effectiveLimit - balAfter))}.`,
                kind: 'debt',
              }),
            }));
            showToast(`Recorded ${formatPeso(amt)} (${formatCoins(amt)}) for ${cust.fullName}.`);
            return { ok: true };
          }}
          onEditDebt={(debtId, payload) => {
            const target = db.debts.find((d) => d.id === debtId && d.storeId === store.id);
            if (!target) return { ok: false, error: 'Record not found.' };
            const amt = roundMoney(payload.amount);
            if (amt <= 0) return { ok: false, error: 'Amount must be greater than 0.' };
            const now = new Date().toISOString();
            commitDb((prev) => ({
              ...prev,
              debts: prev.debts.map((d) =>
                d.id === debtId
                  ? {
                      ...d,
                      amount: amt,
                      description: payload.description,
                      transactionDate: payload.transactionDate,
                      updatedAt: now,
                      editedCount: d.editedCount + 1,
                      lastEditReason: payload.reason,
                    }
                  : d
              ),
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'DEBT_EDITED',
                entityType: 'debt',
                entityId: debtId,
                summary: `Edited ${target.transactionId}: ${formatPeso(target.amount)} → ${formatPeso(amt)}.`,
                details: `Reason: ${payload.reason}`,
              }),
            }));
            showToast('Debt record updated with audit log.');
            return { ok: true };
          }}
          onRecordCashPayment={(payload) => {
            // Prevent duplicate payment recording
            if (db.payments.some((p) => p.idempotencyKey === payload.idempotencyKey)) {
              return { ok: false, error: 'Duplicate payment submission prevented.' };
            }
            const cust = db.customers.find(
              (c) => c.id === payload.customerId && c.storeId === store.id
            );
            if (!cust) return { ok: false, error: 'Customer not found.' };
            const balanceBefore = computeCustomerBalance(cust.id, db.debts, db.payments).remainingBalance;
            const calc = calculateCashPayment(balanceBefore, payload.amountToPay, payload.cashReceived);
            if (calc.paymentApplied <= 0) {
              return { ok: false, error: 'Payment applied must be greater than ₱0.' };
            }
            const now = new Date().toISOString();
            const excessHandling: ExcessHandling | undefined = calc.isOverpayment
              ? payload.excessHandling || 'return_change'
              : undefined;
            const payment: PaymentRecord = {
              id: createId('PAYREC'),
              transactionId: createId('PAY'),
              receiptId: createId('RCP'),
              idempotencyKey: payload.idempotencyKey,
              storeId: store.id,
              customerId: cust.id,
              method: 'cash',
              status: 'verified',
              balanceBefore,
              amountAttempted: calc.cashReceived,
              amountApplied: calc.paymentApplied,
              cashReceived: calc.cashReceived,
              changeGiven: calc.changeGiven,
              excessAmount: calc.excessAmount,
              excessHandling,
              balanceAfter: calc.remainingDebt,
              notes: payload.notes,
              transactionDate: todayIsoDate(),
              recordedBy: currentUser.fullName,
              createdAt: now,
            };

            commitDb((prev) => ({
              ...prev,
              payments: [payment, ...prev.payments],
              customers:
                excessHandling === 'store_credit' && calc.excessAmount > 0
                  ? prev.customers.map((c) =>
                      c.id === cust.id
                        ? { ...c, storeCredit: roundMoney(c.storeCredit + calc.excessAmount), updatedAt: now }
                        : c
                    )
                  : prev.customers,
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'CASH_PAYMENT_RECORDED',
                entityType: 'payment',
                entityId: payment.id,
                summary: `Cash payment ${formatPeso(calc.paymentApplied)} applied for ${cust.fullName} (Receipt ${payment.receiptId}).`,
                details:
                  calc.changeGiven > 0
                    ? `Cash received ${formatPeso(calc.cashReceived)} · ${
                        excessHandling === 'store_credit' ? 'Added to store credit' : 'Change returned'
                      }: ${formatPeso(calc.changeGiven)}.`
                    : undefined,
              }),
              notifications: pushNotif(prev, {
                recipientRole: 'customer',
                recipientUserId: cust.userId,
                storeId: store.id,
                customerId: cust.id,
                title: 'Cash Payment Confirmed',
                message: `Paid ${formatPeso(calc.paymentApplied)} at ${store.storeName}. Remaining balance: ${formatPeso(calc.remainingDebt)}. Receipt ${payment.receiptId} is ready.`,
                kind: 'payment',
              }),
            }));
            return { ok: true, payment };
          }}
          onRecordGcashDemoPayment={(payload) => {
            if (db.payments.some((p) => p.idempotencyKey === payload.idempotencyKey)) {
              return { ok: false, error: 'Duplicate submission prevented.' };
            }
            const cust = db.customers.find(
              (c) => c.id === payload.customerId && c.storeId === store.id
            );
            if (!cust) return { ok: false, error: 'Customer not found.' };
            const balanceBefore = computeCustomerBalance(cust.id, db.debts, db.payments).remainingBalance;
            const amt = roundMoney(payload.amount);
            const applied = payload.simulatedStatus === 'verified' ? Math.min(balanceBefore, amt) : 0;
            const balanceAfter = roundMoney(Math.max(0, balanceBefore - applied));
            const now = new Date().toISOString();
            const payment: PaymentRecord = {
              id: createId('PAYREC'),
              transactionId: createId('PAY'),
              receiptId: createId('RCP'),
              idempotencyKey: payload.idempotencyKey,
              storeId: store.id,
              customerId: cust.id,
              method: 'gcash',
              status: payload.simulatedStatus,
              balanceBefore,
              amountAttempted: amt,
              amountApplied: applied,
              balanceAfter,
              providerReference: createId('GCDEMO'),
              providerNote:
                payload.simulatedStatus === 'verified'
                  ? 'Simulated provider callback verified (Stage 1 demo).'
                  : payload.simulatedStatus === 'pending'
                  ? 'Pending provider confirmation. Balance unchanged.'
                  : 'Simulated payment failure. Balance unchanged.',
              transactionDate: todayIsoDate(),
              recordedBy: 'GCash Demo Gateway',
              createdAt: now,
            };

            commitDb((prev) => ({
              ...prev,
              payments: [payment, ...prev.payments],
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: `GCASH_DEMO_${payload.simulatedStatus.toUpperCase()}`,
                entityType: 'payment',
                entityId: payment.id,
                summary: `GCash Demo ${payload.simulatedStatus} for ${cust.fullName} (${formatPeso(amt)}).`,
              }),
              notifications: pushNotif(prev, {
                recipientRole: 'customer',
                recipientUserId: cust.userId,
                storeId: store.id,
                customerId: cust.id,
                title:
                  payload.simulatedStatus === 'verified'
                    ? 'GCash Payment Confirmed'
                    : payload.simulatedStatus === 'pending'
                    ? 'GCash Payment Pending'
                    : 'GCash Payment Failed',
                message:
                  payload.simulatedStatus === 'verified'
                    ? `${formatPeso(applied)} verified via GCash Demo. Remaining balance: ${formatPeso(balanceAfter)}.`
                    : `${formatPeso(amt)} attempt is ${payload.simulatedStatus}. Your balance remains ${formatPeso(balanceBefore)}.`,
                kind: 'gcash',
              }),
            }));
            return { ok: true, payment };
          }}
          onVerifyPendingGcash={(paymentId, nextStatus) => {
            const target = db.payments.find(
              (p) => p.id === paymentId && p.storeId === store.id && p.status === 'pending'
            );
            if (!target) return;
            const cust = db.customers.find((c) => c.id === target.customerId);
            const currentBal = computeCustomerBalance(target.customerId, db.debts, db.payments).remainingBalance;
            const applied = nextStatus === 'verified' ? Math.min(currentBal, target.amountAttempted) : 0;
            const after = roundMoney(Math.max(0, currentBal - applied));

            commitDb((prev) => ({
              ...prev,
              payments: prev.payments.map((p) =>
                p.id === paymentId
                  ? {
                      ...p,
                      status: nextStatus,
                      amountApplied: applied,
                      balanceBefore: currentBal,
                      balanceAfter: after,
                      providerNote:
                        nextStatus === 'verified'
                          ? 'Simulated provider callback confirmed payment.'
                          : 'Simulated provider marked transaction failed.',
                    }
                  : p
              ),
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: `GCASH_CALLBACK_${nextStatus.toUpperCase()}`,
                entityType: 'payment',
                entityId: paymentId,
                summary: `Pending GCash ${target.providerReference} marked ${nextStatus}.`,
              }),
              notifications: pushNotif(prev, {
                recipientRole: 'customer',
                recipientUserId: cust?.userId,
                storeId: store.id,
                customerId: target.customerId,
                title: nextStatus === 'verified' ? 'GCash Payment Verified' : 'GCash Payment Failed',
                message:
                  nextStatus === 'verified'
                    ? `Your ${formatPeso(applied)} GCash demo payment is now verified. Updated balance: ${formatPeso(after)}.`
                    : `Your pending ${formatPeso(target.amountAttempted)} GCash demo payment failed. Balance remains ${formatPeso(currentBal)}.`,
                kind: 'gcash',
              }),
            }));
            showToast(`GCash payment marked ${nextStatus}.`);
          }}
          onUpdateStoreSettings={(payload) => {
            commitDb((prev) => ({
              ...prev,
              stores: prev.stores.map((s) =>
                s.id === store.id
                  ? {
                      ...s,
                      storeName: payload.storeName,
                      address: payload.address,
                      contactNumber: payload.contactNumber,
                      email: payload.email,
                      defaultUtangCoinLimit: Math.max(0, roundMoney(payload.defaultUtangCoinLimit)),
                      updatedAt: new Date().toISOString(),
                    }
                  : s
              ),
              auditLogs: pushAudit(prev, {
                actorId: currentUser.id,
                actorName: currentUser.fullName,
                actorRole: 'store_owner',
                storeId: store.id,
                action: 'STORE_SETTINGS_UPDATED',
                entityType: 'store',
                entityId: store.id,
                summary: `Updated store settings (Default utang limit: ${formatCoins(payload.defaultUtangCoinLimit)}).`,
              }),
            }));
            showToast('Store settings saved.');
          }}
          onChangePassword={handleChangePassword}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onResetDemoData={handleResetDemoData}
          onLogout={handleLogout}
        />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-[#0F2117] text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg no-print">
            {toast}
          </div>
        )}
      </>
    );
  }

  // CUSTOMER
  const customer = db.customers.find((c) => c.id === currentUser.customerId);
  const connectedStore = customer ? db.stores.find((s) => s.id === customer.storeId) : undefined;
  if (!customer || !connectedStore) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-6">
        <div className="bg-white border border-[#DFE7E2] rounded-2xl p-8 max-w-md text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-[#B91C1C] mx-auto" />
          <h1 className="text-xl font-bold text-[#0F2117]">No Connected Store</h1>
          <p className="text-sm text-[#4C6256]">
            Your customer account is not connected to an active store.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-xl cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <CustomerDashboard
        db={db}
        currentUser={currentUser}
        customer={customer}
        store={connectedStore}
        onSimulateCustomerGcash={(payload) => {
          if (db.payments.some((p) => p.idempotencyKey === payload.idempotencyKey)) {
            return { ok: false, error: 'Duplicate payment prevented.' };
          }
          const balanceBefore = computeCustomerBalance(
            customer.id,
            db.debts,
            db.payments
          ).remainingBalance;
          const amt = roundMoney(payload.amount);
          const applied = payload.simulatedStatus === 'verified' ? Math.min(balanceBefore, amt) : 0;
          const balanceAfter = roundMoney(Math.max(0, balanceBefore - applied));
          const now = new Date().toISOString();
          const payment: PaymentRecord = {
            id: createId('PAYREC'),
            transactionId: createId('PAY'),
            receiptId: createId('RCP'),
            idempotencyKey: payload.idempotencyKey,
            storeId: connectedStore.id,
            customerId: customer.id,
            method: 'gcash',
            status: payload.simulatedStatus,
            balanceBefore,
            amountAttempted: amt,
            amountApplied: applied,
            balanceAfter,
            providerReference: createId('GCDEMO'),
            providerNote:
              payload.simulatedStatus === 'verified'
                ? 'Simulated customer GCash verification completed (Stage 1 demo).'
                : payload.simulatedStatus === 'pending'
                ? 'Awaiting provider confirmation.'
                : 'Simulated payment failed.',
            transactionDate: todayIsoDate(),
            recordedBy: 'GCash Demo Gateway',
            createdAt: now,
          };

          commitDb((prev) => ({
            ...prev,
            payments: [payment, ...prev.payments],
            auditLogs: pushAudit(prev, {
              actorId: currentUser.id,
              actorName: currentUser.fullName,
              actorRole: 'customer',
              storeId: connectedStore.id,
              action: `CUSTOMER_GCASH_${payload.simulatedStatus.toUpperCase()}`,
              entityType: 'payment',
              entityId: payment.id,
              summary: `${customer.fullName} submitted GCash demo payment (${formatPeso(amt)}) — ${payload.simulatedStatus}.`,
            }),
            notifications: pushNotif(
              {
                ...prev,
                notifications: pushNotif(prev, {
                  recipientRole: 'store_owner',
                  recipientUserId: connectedStore.ownerUserId,
                  storeId: connectedStore.id,
                  customerId: customer.id,
                  title: `GCash Demo ${payload.simulatedStatus.toUpperCase()}`,
                  message: `${customer.fullName} submitted ${formatPeso(amt)} via GCash Demo Sandbox (${payment.providerReference}).`,
                  kind: 'gcash',
                }),
              },
              {
                recipientRole: 'customer',
                recipientUserId: currentUser.id,
                storeId: connectedStore.id,
                customerId: customer.id,
                title: `GCash Payment ${payload.simulatedStatus === 'verified' ? 'Confirmed' : payload.simulatedStatus}`,
                message:
                  payload.simulatedStatus === 'verified'
                    ? `Receipt ${payment.receiptId} is ready. Remaining balance: ${formatPeso(balanceAfter)}.`
                    : `Your ${formatPeso(amt)} attempt is ${payload.simulatedStatus}. Remaining balance stays ${formatPeso(balanceBefore)}.`,
                kind: 'gcash',
              }
            ),
          }));

          return { ok: true, payment };
        }}
        onUpdateProfile={handleUpdateProfile}
        onChangePassword={handleChangePassword}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onLogout={handleLogout}
      />
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#0F2117] text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg no-print">
          {toast}
        </div>
      )}
    </>
  );
}

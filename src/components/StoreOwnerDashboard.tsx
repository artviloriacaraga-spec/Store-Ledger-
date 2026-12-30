import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Wallet,
  BarChart3,
  QrCode,
  Bell,
  Settings,
  LogOut,
  Plus,
  Search,
  Pencil,
  Receipt,
  Menu,
  X,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Package,
  Coins,
  Minus,
  Trash2,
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
  AccountStatus,
  CustomerRecord,
  DebtLineItem,
  DebtRecord,
  ExcessHandling,
  PaymentRecord,
  PaymentStatus,
  ProductRecord,
  StoreLedgerDatabase,
  StoreRecord,
  UserAccount,
} from '../types/ledger';
import {
  calculateCashPayment,
  computeCoinLimitSummary,
  computeCustomerBalance,
  computeStoreTotals,
  formatCoins,
} from '../utils/ledgerMath';
import {
  createId,
  exportCsv,
  formatDateTime,
  formatPeso,
  formatShortDate,
  todayIsoDate,
} from '../utils/crypto';
import { QrCodeCard } from './QrCodeCard';
import { NotificationPanel } from './NotificationPanel';
import { ReceiptModal } from './ReceiptModal';

type OwnerTab =
  | 'overview'
  | 'products'
  | 'customers'
  | 'debts'
  | 'payments'
  | 'reports'
  | 'qr'
  | 'notifications'
  | 'settings';

interface StoreOwnerDashboardProps {
  db: StoreLedgerDatabase;
  currentUser: UserAccount;
  store: StoreRecord;
  onAddCustomer: (payload: {
    fullName: string;
    contactNumber: string;
    email: string;
    address: string;
  }) => { ok: boolean; error?: string };
  onAddProduct: (payload: {
    name: string;
    category: string;
    unitPrice: number;
    unit: string;
    stockQty: number;
    allowUtang: boolean;
    maxUtangQty?: number;
  }) => { ok: boolean; error?: string };
  onUpdateProduct: (
    productId: string,
    payload: {
      name: string;
      category: string;
      unitPrice: number;
      unit: string;
      stockQty: number;
      allowUtang: boolean;
      maxUtangQty?: number;
      isActive: boolean;
    }
  ) => void;
  onDeleteProduct: (productId: string) => void;
  onUpdateCustomer: (
    customerId: string,
    payload: {
      fullName: string;
      contactNumber: string;
      email: string;
      address: string;
      status: AccountStatus;
      utangCoinLimit?: number;
    }
  ) => void;
  onAddDebt: (payload: {
    customerId: string;
    amount: number;
    description: string;
    transactionDate: string;
    items?: DebtLineItem[];
  }) => { ok: boolean; error?: string };
  onEditDebt: (
    debtId: string,
    payload: {
      amount: number;
      description: string;
      transactionDate: string;
      reason: string;
    }
  ) => { ok: boolean; error?: string };
  onRecordCashPayment: (payload: {
    customerId: string;
    amountToPay: number;
    cashReceived: number;
    excessHandling?: ExcessHandling;
    notes?: string;
    idempotencyKey: string;
  }) => { ok: boolean; error?: string; payment?: PaymentRecord };
  onRecordGcashDemoPayment: (payload: {
    customerId: string;
    amount: number;
    simulatedStatus: PaymentStatus;
    idempotencyKey: string;
  }) => { ok: boolean; error?: string; payment?: PaymentRecord };
  onVerifyPendingGcash: (paymentId: string, nextStatus: 'verified' | 'failed') => void;
  onUpdateStoreSettings: (payload: {
    storeName: string;
    address: string;
    contactNumber: string;
    email: string;
    defaultUtangCoinLimit: number;
  }) => void;
  onChangePassword: (oldPass: string, newPass: string) => Promise<{ ok: boolean; error?: string }>;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onResetDemoData: () => Promise<void>;
  onLogout: () => void;
}

export const StoreOwnerDashboard: React.FC<StoreOwnerDashboardProps> = ({
  db,
  currentUser,
  store,
  onAddCustomer,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateCustomer,
  onAddDebt,
  onEditDebt,
  onRecordCashPayment,
  onRecordGcashDemoPayment,
  onVerifyPendingGcash,
  onUpdateStoreSettings,
  onChangePassword,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onResetDemoData,
  onLogout,
}) => {
  const [tab, setTab] = useState<OwnerTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);

  // Scoped records strictly to this store
  const storeCustomers = useMemo(
    () => db.customers.filter((c) => c.storeId === store.id),
    [db.customers, store.id]
  );
  const storeProducts = useMemo(
    () => db.products.filter((p) => p.storeId === store.id),
    [db.products, store.id]
  );
  const storeDebts = useMemo(
    () =>
      db.debts
        .filter((d) => d.storeId === store.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.debts, store.id]
  );
  const storePayments = useMemo(
    () =>
      db.payments
        .filter((p) => p.storeId === store.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.payments, store.id]
  );
  const storeAuditLogs = useMemo(
    () => db.auditLogs.filter((l) => l.storeId === store.id).slice(0, 25),
    [db.auditLogs, store.id]
  );
  const ownerNotifications = useMemo(
    () =>
      db.notifications
        .filter((n) => n.recipientRole === 'store_owner' && n.storeId === store.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.notifications, store.id]
  );
  const unreadCount = ownerNotifications.filter((n) => !n.isRead).length;

  const totals = useMemo(
    () => computeStoreTotals(store.id, db.debts, db.payments),
    [store.id, db.debts, db.payments]
  );

  // Customer tab state
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cStatus, setCStatus] = useState<AccountStatus>('active');
  const [cCoinLimit, setCCoinLimit] = useState('');
  const [cError, setCError] = useState('');

  // Product tab state
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState('Grains & Staples');
  const [pPrice, setPPrice] = useState('');
  const [pUnit, setPUnit] = useState('pc');
  const [pStock, setPStock] = useState('20');
  const [pAllowUtang, setPAllowUtang] = useState(true);
  const [pMaxUtangQty, setPMaxUtangQty] = useState('');
  const [pIsActive, setPIsActive] = useState(true);
  const [pError, setPError] = useState('');

  // Debt tab state
  const [debtEntryMode, setDebtEntryMode] = useState<'products' | 'manual'>('products');
  const [debtCart, setDebtCart] = useState<Record<string, number>>({});
  const [debtCustomerId, setDebtCustomerId] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtDesc, setDebtDesc] = useState('');
  const [debtDate, setDebtDate] = useState(todayIsoDate());
  const [debtSearch, setDebtSearch] = useState('');
  const [debtMsg, setDebtMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editingDebt, setEditingDebt] = useState<DebtRecord | null>(null);
  const [editDebtAmt, setEditDebtAmt] = useState('');
  const [editDebtDesc, setEditDebtDesc] = useState('');
  const [editDebtDate, setEditDebtDate] = useState('');
  const [editDebtReason, setEditDebtReason] = useState('');

  // Payment tab state
  const [payMethodTab, setPayMethodTab] = useState<'cash' | 'gcash' | 'history'>('cash');
  const [payCustomerId, setPayCustomerId] = useState('');
  const [payAmountOwed, setPayAmountOwed] = useState('');
  const [payCashReceived, setPayCashReceived] = useState('');
  const [payExcessChoice, setPayExcessChoice] = useState<ExcessHandling>('return_change');
  const [payNotes, setPayNotes] = useState('');
  const [payIdemKey, setPayIdemKey] = useState(() => createId('IDM'));
  const [payFeedback, setPayFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [gcashCustId, setGcashCustId] = useState('');
  const [gcashAmt, setGcashAmt] = useState('');
  const [gcashSimStatus, setGcashSimStatus] = useState<PaymentStatus>('verified');
  const [gcashIdemKey, setGcashIdemKey] = useState(() => createId('GCIDM'));
  const [gcashFeedback, setGcashFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Reports tab state
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all'>('monthly');
  const [reportCustomerFilter, setReportCustomerFilter] = useState('all');

  // Settings state
  const [sName, setSName] = useState(store.storeName);
  const [sAddress, setSAddress] = useState(store.address);
  const [sPhone, setSPhone] = useState(store.contactNumber);
  const [sEmail, setSEmail] = useState(store.email);
  const [sCoinLimit, setSCoinLimit] = useState(String(store.defaultUtangCoinLimit ?? 1000));
  const [sMsg, setSMsg] = useState('');
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const customerMap = useMemo(() => {
    const map = new Map<string, CustomerRecord>();
    storeCustomers.forEach((c) => map.set(c.id, c));
    return map;
  }, [storeCustomers]);

  const customersWithBalances = useMemo(
    () =>
      storeCustomers.map((c) => ({
        customer: c,
        balance: computeCustomerBalance(c.id, storeDebts, storePayments),
      })),
    [storeCustomers, storeDebts, storePayments]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customersWithBalances.filter(
      ({ customer }) =>
        !q ||
        customer.fullName.toLowerCase().includes(q) ||
        customer.contactNumber.toLowerCase().includes(q) ||
        customer.email.toLowerCase().includes(q)
    );
  }, [customersWithBalances, customerSearch]);

  const filteredDebts = useMemo(() => {
    const q = debtSearch.trim().toLowerCase();
    return storeDebts.filter((d) => {
      if (!q) return true;
      const cust = customerMap.get(d.customerId);
      return (
        d.description.toLowerCase().includes(q) ||
        d.transactionId.toLowerCase().includes(q) ||
        (cust?.fullName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [storeDebts, debtSearch, customerMap]);

  // Cash calculator computed live
  const selectedCashBalance = payCustomerId
    ? computeCustomerBalance(payCustomerId, storeDebts, storePayments).remainingBalance
    : 0;
  const cashCalc = calculateCashPayment(
    selectedCashBalance,
    Number(payAmountOwed) || selectedCashBalance,
    Number(payCashReceived) || 0
  );

  const selectedGcashBalance = gcashCustId
    ? computeCustomerBalance(gcashCustId, storeDebts, storePayments).remainingBalance
    : 0;

  // Report filtering
  const reportData = useMemo(() => {
    const now = new Date();
    const daysLimit = reportPeriod === 'daily' ? 0 : reportPeriod === 'weekly' ? 7 : reportPeriod === 'monthly' ? 30 : 9999;

    const inRange = (dateStr: string) => {
      if (reportPeriod === 'all') return true;
      const d = new Date(`${dateStr}T00:00:00`);
      const diffMs = now.getTime() - d.getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      return diffDays <= daysLimit + 0.99;
    };

    const debts = storeDebts.filter(
      (d) =>
        inRange(d.transactionDate) &&
        (reportCustomerFilter === 'all' || d.customerId === reportCustomerFilter)
    );
    const payments = storePayments.filter(
      (p) =>
        inRange(p.transactionDate) &&
        (reportCustomerFilter === 'all' || p.customerId === reportCustomerFilter)
    );

    const verified = payments.filter((p) => p.status === 'verified');
    const cash = verified.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amountApplied, 0);
    const gcash = verified.filter((p) => p.method === 'gcash').reduce((s, p) => s + p.amountApplied, 0);
    const debtTotal = debts.reduce((s, d) => s + d.amount, 0);

    return {
      debts,
      payments,
      verifiedCount: verified.length,
      cash,
      gcash,
      collected: cash + gcash,
      debtTotal,
      chart: [
        { label: 'Debts Logged', Amount: debtTotal },
        { label: 'Cash Collected', Amount: cash },
        { label: 'GCash Verified', Amount: gcash },
      ],
    };
  }, [storeDebts, storePayments, reportPeriod, reportCustomerFilter]);

  const recentFeed = useMemo(() => {
    const items = [
      ...storeDebts.map((d) => ({
        id: d.id,
        date: d.createdAt,
        kind: 'debt' as const,
        customerName: customerMap.get(d.customerId)?.fullName || 'Customer',
        title: d.description,
        amount: d.amount,
        status: 'recorded',
        payment: undefined as PaymentRecord | undefined,
      })),
      ...storePayments.map((p) => ({
        id: p.id,
        date: p.createdAt,
        kind: p.method === 'gcash' ? ('gcash' as const) : ('cash' as const),
        customerName: customerMap.get(p.customerId)?.fullName || 'Customer',
        title:
          p.method === 'gcash'
            ? `GCash Demo · ${p.providerReference || p.transactionId}`
            : `Cash Payment · ${p.receiptId}`,
        amount: p.status === 'verified' ? p.amountApplied : p.amountAttempted,
        status: p.status,
        payment: p,
      })),
    ];
    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  }, [storeDebts, storePayments, customerMap]);

  const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://storeledger.app';
  const storeQrUrl = `${appBaseUrl}/?connect=${encodeURIComponent(store.connectionCode)}`;
  const appDownloadUrl = `${appBaseUrl}/?view=download`;

  const navItems: { id: OwnerTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'products', label: 'Products', icon: <Package className="w-5 h-5" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-5 h-5" /> },
    { id: 'debts', label: 'Utang Notebook', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'payments', label: 'Payments', icon: <Wallet className="w-5 h-5" />, badge: totals.pendingCount || undefined },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'qr', label: 'QR Codes', icon: <QrCode className="w-5 h-5" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-5 h-5" />, badge: unreadCount || undefined },
    { id: 'settings', label: 'Store Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  const productCategories = useMemo(
    () => Array.from(new Set(storeProducts.map((p) => p.category))).sort(),
    [storeProducts]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return storeProducts.filter((p) => {
      const catOk = productCategoryFilter === 'all' || p.category === productCategoryFilter;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [storeProducts, productSearch, productCategoryFilter]);

  const utangCartItems = useMemo<DebtLineItem[]>(() => {
    return Object.entries(debtCart)
      .filter(([, qty]) => qty > 0)
      .map(([productId, qty]) => {
        const prod = storeProducts.find((p) => p.id === productId);
        if (!prod) return null;
        return {
          productId: prod.id,
          productName: prod.name,
          unitPrice: prod.unitPrice,
          quantity: qty,
          subtotal: Math.round(prod.unitPrice * qty * 100) / 100,
        };
      })
      .filter((x): x is DebtLineItem => x !== null);
  }, [debtCart, storeProducts]);

  const cartTotalAmount = useMemo(
    () => utangCartItems.reduce((sum, item) => sum + item.subtotal, 0),
    [utangCartItems]
  );

  const pendingDebtAmount =
    debtEntryMode === 'products' ? cartTotalAmount : Math.max(0, Number(debtAmount) || 0);

  const selectedDebtCustomer = debtCustomerId ? customerMap.get(debtCustomerId) : undefined;
  const selectedDebtBalance = selectedDebtCustomer
    ? computeCustomerBalance(selectedDebtCustomer.id, storeDebts, storePayments).remainingBalance
    : 0;
  const selectedDebtCoinInfo = selectedDebtCustomer
    ? computeCoinLimitSummary(
        selectedDebtBalance,
        store.defaultUtangCoinLimit,
        selectedDebtCustomer.utangCoinLimit
      )
    : null;
  const exceedsCoinLimit =
    !!selectedDebtCoinInfo && pendingDebtAmount > selectedDebtCoinInfo.coinsAvailable;

  const adjustCartQty = (product: ProductRecord, delta: number) => {
    if (!product.allowUtang || !product.isActive) return;
    setDebtCart((prev) => {
      const current = prev[product.id] || 0;
      const maxAllowed = Math.min(
        product.stockQty > 0 ? product.stockQty : 999,
        product.maxUtangQty && product.maxUtangQty > 0 ? product.maxUtangQty : 999
      );
      const next = Math.max(0, Math.min(maxAllowed, current + delta));
      if (next === 0) {
        const clone = { ...prev };
        delete clone[product.id];
        return clone;
      }
      return { ...prev, [product.id]: next };
    });
  };

  const openAddProductModal = () => {
    setEditingProduct(null);
    setPName('');
    setPCategory('Grains & Staples');
    setPPrice('');
    setPUnit('pc');
    setPStock('20');
    setPAllowUtang(true);
    setPMaxUtangQty('');
    setPIsActive(true);
    setPError('');
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: ProductRecord) => {
    setEditingProduct(prod);
    setPName(prod.name);
    setPCategory(prod.category);
    setPPrice(String(prod.unitPrice));
    setPUnit(prod.unit);
    setPStock(String(prod.stockQty));
    setPAllowUtang(prod.allowUtang);
    setPMaxUtangQty(prod.maxUtangQty ? String(prod.maxUtangQty) : '');
    setPIsActive(prod.isActive);
    setPError('');
    setProductModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    setPError('');
    const price = Number(pPrice);
    if (!pName.trim()) {
      setPError('Product name is required.');
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setPError('Please enter a valid price greater than ₱0.');
      return;
    }
    const maxQty = pMaxUtangQty.trim() ? Math.max(1, Math.floor(Number(pMaxUtangQty))) : undefined;
    if (editingProduct) {
      onUpdateProduct(editingProduct.id, {
        name: pName.trim(),
        category: pCategory.trim() || 'General',
        unitPrice: price,
        unit: pUnit.trim() || 'pc',
        stockQty: Math.max(0, Math.floor(Number(pStock) || 0)),
        allowUtang: pAllowUtang,
        maxUtangQty: pAllowUtang ? maxQty : undefined,
        isActive: pIsActive,
      });
      setProductModalOpen(false);
    } else {
      const res = onAddProduct({
        name: pName.trim(),
        category: pCategory.trim() || 'General',
        unitPrice: price,
        unit: pUnit.trim() || 'pc',
        stockQty: Math.max(0, Math.floor(Number(pStock) || 0)),
        allowUtang: pAllowUtang,
        maxUtangQty: pAllowUtang ? maxQty : undefined,
      });
      if (!res.ok) {
        setPError(res.error || 'Could not add product.');
        return;
      }
      setProductModalOpen(false);
    }
  };

  const selectTab = (next: OwnerTab) => {
    setTab(next);
    setSidebarOpen(false);
  };

  const openAddCustomerModal = () => {
    setEditingCustomer(null);
    setCName('');
    setCPhone('');
    setCEmail('');
    setCAddress('');
    setCStatus('active');
    setCCoinLimit('');
    setCError('');
    setCustModalOpen(true);
  };

  const openEditCustomerModal = (cust: CustomerRecord) => {
    setEditingCustomer(cust);
    setCName(cust.fullName);
    setCPhone(cust.contactNumber);
    setCEmail(cust.email);
    setCAddress(cust.address);
    setCStatus(cust.status);
    setCCoinLimit(typeof cust.utangCoinLimit === 'number' ? String(cust.utangCoinLimit) : '');
    setCError('');
    setCustModalOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    setCError('');
    if (!cName.trim() || !cPhone.trim()) {
      setCError('Customer name and contact number are required.');
      return;
    }
    const parsedCoinLimit =
      cCoinLimit.trim() !== '' && Number.isFinite(Number(cCoinLimit)) && Number(cCoinLimit) >= 0
        ? Number(cCoinLimit)
        : undefined;
    if (editingCustomer) {
      onUpdateCustomer(editingCustomer.id, {
        fullName: cName.trim(),
        contactNumber: cPhone.trim(),
        email: cEmail.trim(),
        address: cAddress.trim(),
        status: cStatus,
        utangCoinLimit: parsedCoinLimit,
      });
      setCustModalOpen(false);
    } else {
      const res = onAddCustomer({
        fullName: cName.trim(),
        contactNumber: cPhone.trim(),
        email: cEmail.trim(),
        address: cAddress.trim(),
      });
      if (!res.ok) {
        setCError(res.error || 'Could not add customer.');
        return;
      }
      setCustModalOpen(false);
    }
  };

  const handleRecordDebtSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebtMsg(null);
    if (!debtCustomerId) {
      setDebtMsg({ ok: false, text: 'Please select a customer first.' });
      return;
    }
    const isProductMode = debtEntryMode === 'products';
    const amt = isProductMode ? cartTotalAmount : Number(debtAmount);
    if (isProductMode && utangCartItems.length === 0) {
      setDebtMsg({ ok: false, text: 'Select at least one product using the + button.' });
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setDebtMsg({ ok: false, text: 'Please enter a debt amount greater than ₱0.' });
      return;
    }
    const generatedDesc = isProductMode
      ? utangCartItems
          .map((item) => `${item.quantity}× ${item.productName}`)
          .join(', ') + (debtDesc.trim() ? ` · ${debtDesc.trim()}` : '')
      : debtDesc.trim();
    if (!generatedDesc) {
      setDebtMsg({ ok: false, text: 'Please enter the items or description.' });
      return;
    }
    const res = onAddDebt({
      customerId: debtCustomerId,
      amount: amt,
      description: generatedDesc,
      transactionDate: debtDate || todayIsoDate(),
      items: isProductMode ? utangCartItems : undefined,
    });
    if (!res.ok) {
      setDebtMsg({ ok: false, text: res.error || 'Could not record debt.' });
      return;
    }
    setDebtMsg({ ok: true, text: `Recorded ${formatPeso(amt)} (${formatCoins(amt)}) utang successfully.` });
    setDebtAmount('');
    setDebtDesc('');
    setDebtCart({});
  };

  const handleEditDebtSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDebt) return;
    const res = onEditDebt(editingDebt.id, {
      amount: Number(editDebtAmt),
      description: editDebtDesc.trim(),
      transactionDate: editDebtDate,
      reason: editDebtReason.trim(),
    });
    if (res.ok) {
      setEditingDebt(null);
      setEditDebtReason('');
    }
  };

  const handleConfirmCashPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setPayFeedback(null);
    if (!payCustomerId) {
      setPayFeedback({ ok: false, text: 'Please select a customer.' });
      return;
    }
    if (selectedCashBalance <= 0) {
      setPayFeedback({ ok: false, text: 'This customer has no outstanding debt balance.' });
      return;
    }
    const cashVal = Number(payCashReceived);
    const oweVal = Number(payAmountOwed) || selectedCashBalance;
    if (!Number.isFinite(cashVal) || cashVal <= 0) {
      setPayFeedback({ ok: false, text: 'Please enter the cash received amount.' });
      return;
    }
    const res = onRecordCashPayment({
      customerId: payCustomerId,
      amountToPay: oweVal,
      cashReceived: cashVal,
      excessHandling: cashCalc.isOverpayment ? payExcessChoice : 'return_change',
      notes: payNotes.trim(),
      idempotencyKey: payIdemKey,
    });
    if (!res.ok) {
      setPayFeedback({ ok: false, text: res.error || 'Could not record payment.' });
      return;
    }
    setPayFeedback({
      ok: true,
      text: `Cash payment confirmed! Applied ${formatPeso(res.payment?.amountApplied || 0)}.`,
    });
    setPayCashReceived('');
    setPayAmountOwed('');
    setPayNotes('');
    setPayIdemKey(createId('IDM'));
    if (res.payment) setReceiptPayment(res.payment);
  };

  const handleGcashDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGcashFeedback(null);
    const amt = Number(gcashAmt);
    if (!gcashCustId) {
      setGcashFeedback({ ok: false, text: 'Please select a customer.' });
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setGcashFeedback({ ok: false, text: 'Please enter a valid payment amount.' });
      return;
    }
    if (amt > selectedGcashBalance) {
      setGcashFeedback({
        ok: false,
        text: `Amount cannot exceed remaining balance (${formatPeso(selectedGcashBalance)}).`,
      });
      return;
    }
    const res = onRecordGcashDemoPayment({
      customerId: gcashCustId,
      amount: amt,
      simulatedStatus: gcashSimStatus,
      idempotencyKey: gcashIdemKey,
    });
    if (!res.ok) {
      setGcashFeedback({ ok: false, text: res.error || 'Could not process demo payment.' });
      return;
    }
    setGcashFeedback({
      ok: true,
      text:
        gcashSimStatus === 'verified'
          ? `Simulated GCash payment verified and applied (${formatPeso(amt)}).`
          : gcashSimStatus === 'pending'
          ? 'Payment recorded as PENDING. Customer balance was NOT reduced yet.'
          : 'Simulated payment FAILED. Customer balance was NOT changed.',
    });
    setGcashAmt('');
    setGcashIdemKey(createId('GCIDM'));
    if (res.payment) setReceiptPayment(res.payment);
  };

  const jumpToReceiveCash = (customerId: string) => {
    const bal = computeCustomerBalance(customerId, storeDebts, storePayments).remainingBalance;
    setPayCustomerId(customerId);
    setPayAmountOwed(bal > 0 ? String(bal) : '');
    setPayCashReceived('');
    setPayFeedback(null);
    setPayMethodTab('cash');
    selectTab('payments');
  };

  const handleExportReport = () => {
    exportCsv(
      `storeledger-${store.connectionCode}-${reportPeriod}-report.csv`,
      ['Type', 'Date', 'ID', 'Customer', 'Method / Details', 'Status', 'Amount'],
      [
        ...reportData.debts.map((d) => [
          'Debt',
          d.transactionDate,
          d.transactionId,
          customerMap.get(d.customerId)?.fullName || '',
          d.description,
          'Recorded',
          d.amount.toFixed(2),
        ]),
        ...reportData.payments.map((p) => [
          'Payment',
          p.transactionDate,
          p.receiptId,
          customerMap.get(p.customerId)?.fullName || '',
          p.method.toUpperCase(),
          p.status,
          p.status === 'verified' ? p.amountApplied.toFixed(2) : p.amountAttempted.toFixed(2),
        ]),
      ]
    );
  };

  const selectedCustomerObj = selectedCustomerId ? customerMap.get(selectedCustomerId) : null;

  return (
    <div className="min-h-screen bg-[#F7FAF8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-[#DFE7E2] sticky top-0 h-screen no-print">
        <div className="h-16 px-6 flex items-center border-b border-[#DFE7E2]">
          <span className="text-xl font-extrabold tracking-tight text-[#14532D]">StoreLedger</span>
        </div>
        <div className="px-6 py-4 border-b border-[#DFE7E2]">
          <div className="text-sm font-bold text-[#0F2117] truncate">{store.storeName}</div>
          <div className="text-xs text-[#4C6256] mt-0.5">
            {currentUser.fullName} · <span className="font-mono">{store.connectionCode}</span>
          </div>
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
            <div className="px-5 py-3 border-b border-[#DFE7E2]">
              <div className="text-sm font-bold text-[#0F2117] truncate">{store.storeName}</div>
              <div className="text-xs font-mono text-[#4C6256]">{store.connectionCode}</div>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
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

      {/* Main Viewport */}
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

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => selectTab('debts')}
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] transition-colors whitespace-nowrap cursor-pointer"
            >
              + Record Utang
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">
                    Good day, {currentUser.fullName.split(' ')[0]}
                  </h1>
                  <p className="text-sm text-[#4C6256] mt-1">
                    {store.storeName} · Store code{' '}
                    <span className="font-mono font-semibold text-[#14532D]">
                      {store.connectionCode}
                    </span>{' '}
                    · Balances update automatically.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPayMethodTab('cash');
                      selectTab('payments');
                    }}
                    className="px-4 py-2.5 text-sm font-semibold text-[#14532D] bg-white border border-[#DFE7E2] rounded-xl hover:bg-[#EFFAF3] cursor-pointer whitespace-nowrap"
                  >
                    Receive Cash
                  </button>
                  <button
                    type="button"
                    onClick={openAddProductModal}
                    className="px-4 py-2.5 text-sm font-semibold text-[#14532D] bg-white border border-[#DFE7E2] rounded-xl hover:bg-[#EFFAF3] cursor-pointer whitespace-nowrap"
                  >
                    Add Product
                  </button>
                  <button
                    type="button"
                    onClick={openAddCustomerModal}
                    className="px-4 py-2.5 text-sm font-semibold text-[#14532D] bg-white border border-[#DFE7E2] rounded-xl hover:bg-[#EFFAF3] cursor-pointer whitespace-nowrap"
                  >
                    Add Customer
                  </button>
                </div>
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-[#DFE7E2]">
                <div className="p-5">
                  <div className="text-xs font-medium text-[#4C6256]">Total Customers</div>
                  <div className="text-2xl sm:text-3xl font-bold font-mono text-[#0F2117] tabular-nums mt-2">
                    {storeCustomers.length}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs font-medium text-[#B45309]">Outstanding Debts</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-[#B45309] tabular-nums mt-2">
                    {formatPeso(totals.outstanding)}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs font-medium text-[#15803D]">Total Collected</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-[#15803D] tabular-nums mt-2">
                    {formatPeso(totals.totalCollected)}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs font-medium text-[#4C6256]">Cash Payments</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-[#0F2117] tabular-nums mt-2">
                    {formatPeso(totals.cashCollected)}
                  </div>
                </div>
                <div className="p-5 col-span-2 lg:col-span-1">
                  <div className="text-xs font-medium text-[#1D4ED8]">GCash Verified</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-[#1D4ED8] tabular-nums mt-2">
                    {formatPeso(totals.gcashCollected)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Customers with Outstanding Balances */}
                <div className="lg:col-span-7 bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#DFE7E2] flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#0F2117]">Customers With Balances</h2>
                    <button
                      type="button"
                      onClick={() => selectTab('customers')}
                      className="text-sm font-semibold text-[#15803D] hover:underline cursor-pointer"
                    >
                      All customers
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[460px]">
                      <thead>
                        <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                          <th className="py-2.5 px-5">Customer</th>
                          <th className="py-2.5 px-5 text-right">Remaining</th>
                          <th className="py-2.5 px-5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DFE7E2] text-sm">
                        {customersWithBalances.filter((x) => x.balance.remainingBalance > 0).length === 0 ? (
                          <tr>
                            <td colSpan={3} className="py-8 text-center text-[#4C6256]">
                              No outstanding balances right now.
                            </td>
                          </tr>
                        ) : (
                          customersWithBalances
                            .filter((x) => x.balance.remainingBalance > 0)
                            .sort((a, b) => b.balance.remainingBalance - a.balance.remainingBalance)
                            .map(({ customer, balance }) => (
                              <tr key={customer.id} className="hover:bg-[#F7FAF8]/70">
                                <td className="py-3.5 px-5">
                                  <div className="font-semibold text-[#0F2117]">{customer.fullName}</div>
                                  <div className="text-xs text-[#4C6256]">{customer.contactNumber}</div>
                                </td>
                                <td className="py-3.5 px-5 text-right font-mono font-bold text-[#B45309] tabular-nums">
                                  {formatPeso(balance.remainingBalance)}
                                </td>
                                <td className="py-3.5 px-5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => jumpToReceiveCash(customer.id)}
                                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] cursor-pointer whitespace-nowrap"
                                  >
                                    Receive Cash
                                  </button>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Recent Transactions */}
                <div className="lg:col-span-5 bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#DFE7E2] flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#0F2117]">Recent Transactions</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setPayMethodTab('history');
                        selectTab('payments');
                      }}
                      className="text-sm font-semibold text-[#15803D] hover:underline cursor-pointer"
                    >
                      History
                    </button>
                  </div>
                  <div className="divide-y divide-[#DFE7E2]">
                    {recentFeed.map((item) => (
                      <div key={item.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#0F2117] truncate">
                            {item.customerName}
                          </div>
                          <div className="text-xs text-[#4C6256] truncate mt-0.5">{item.title}</div>
                          <div className="text-xs text-[#667A6F] mt-0.5 tabular-nums">
                            {item.kind === 'debt' ? 'Debt' : item.kind === 'gcash' ? 'GCash' : 'Cash'} ·{' '}
                            <span
                              className={
                                item.status === 'verified'
                                  ? 'text-[#15803D] font-semibold'
                                  : item.status === 'pending'
                                  ? 'text-[#B45309] font-semibold'
                                  : item.status === 'failed'
                                  ? 'text-[#B91C1C] font-semibold'
                                  : ''
                              }
                            >
                              {item.status}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`font-mono text-sm font-bold tabular-nums ${
                              item.kind === 'debt'
                                ? 'text-[#0F2117]'
                                : item.status === 'verified'
                                ? 'text-[#15803D]'
                                : 'text-[#4C6256]'
                            }`}
                          >
                            {item.kind === 'debt' ? '+' : item.status === 'verified' ? '−' : ''}
                            {formatPeso(item.amount)}
                          </div>
                          {item.payment && (
                            <button
                              type="button"
                              onClick={() => setReceiptPayment(item.payment!)}
                              className="text-xs font-semibold text-[#15803D] hover:underline mt-0.5 cursor-pointer"
                            >
                              Receipt
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* PRODUCTS */}
          {tab === 'products' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Products & Utang Eligibility</h1>
                  <p className="text-sm text-[#4C6256] mt-1">
                    Add store items with prices, stock, and per-product utang limits. Store default coin limit:{' '}
                    <span className="font-mono font-semibold text-[#14532D]">
                      {formatCoins(store.defaultUtangCoinLimit)}
                    </span>{' '}
                    (1 coin = ₱1.00).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddProductModal}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Product
                </button>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#4C6256] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search product name or category..."
                    className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="h-11 px-3 text-sm bg-white border border-[#DFE7E2] rounded-xl max-w-xs"
                >
                  <option value="all">All Categories</option>
                  {productCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                      <th className="py-3 px-5">Product</th>
                      <th className="py-3 px-5 text-right">Price / Coins</th>
                      <th className="py-3 px-5 text-right">Stock</th>
                      <th className="py-3 px-5">Utang Rule</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE7E2] text-sm">
                    {filteredProducts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#4C6256]">
                          No products found. Click Add Product to build your store catalog.
                        </td>
                      </tr>
                    ) : (
                      filteredProducts.map((prod) => (
                        <tr key={prod.id} className="hover:bg-[#F7FAF8]/70">
                          <td className="py-3.5 px-5">
                            <div className="font-bold text-[#0F2117]">{prod.name}</div>
                            <div className="text-xs text-[#4C6256]">
                              {prod.category} · per {prod.unit}
                            </div>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="font-mono font-bold text-[#0F2117] tabular-nums">
                              {formatPeso(prod.unitPrice)}
                            </div>
                            <div className="text-xs text-[#15803D] font-mono tabular-nums">
                              {formatCoins(prod.unitPrice)}
                            </div>
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#0F2117]">
                            {prod.stockQty}
                          </td>
                          <td className="py-3.5 px-5">
                            {prod.allowUtang ? (
                              <div>
                                <div className="text-xs font-semibold text-[#15803D]">Utang Allowed</div>
                                <div className="text-xs text-[#4C6256]">
                                  {prod.maxUtangQty
                                    ? `Max ${prod.maxUtangQty} ${prod.unit}/order`
                                    : 'No item qty cap'}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs font-semibold text-[#B91C1C]">Cash Only</span>
                            )}
                          </td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`text-xs font-semibold ${
                                prod.isActive ? 'text-[#15803D]' : 'text-[#4C6256]'
                              }`}
                            >
                              {prod.isActive ? 'Active' : 'Hidden'}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditProductModal(prod)}
                                className="p-2 text-[#4C6256] border border-[#DFE7E2] rounded-lg hover:text-[#0F2117] cursor-pointer"
                                aria-label={`Edit ${prod.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteProduct(prod.id)}
                                className="p-2 text-[#B91C1C] border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                                aria-label={`Remove ${prod.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* CUSTOMERS */}
          {tab === 'customers' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Customers</h1>
                  <p className="text-sm text-[#4C6256] mt-1">
                    Manage customers connected to {store.storeName} and view their live balances.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddCustomerModal}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add New Customer
                </button>
              </div>

              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#4C6256] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search name, contact number, or email..."
                  className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#DFE7E2] rounded-xl"
                />
              </div>

              <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                      <th className="py-3 px-5">Customer</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">Total Debt</th>
                      <th className="py-3 px-5 text-right">Remaining</th>
                      <th className="py-3 px-5 text-right">Coins Available</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE7E2] text-sm">
                    {filteredCustomers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#4C6256]">
                          No customers found. Add your first customer above.
                        </td>
                      </tr>
                    ) : (
                      filteredCustomers.map(({ customer, balance }) => {
                        const coinInfo = computeCoinLimitSummary(
                          balance.remainingBalance,
                          store.defaultUtangCoinLimit,
                          customer.utangCoinLimit
                        );
                        return (
                        <tr key={customer.id} className="hover:bg-[#F7FAF8]/70">
                          <td className="py-3.5 px-5">
                            <div className="font-bold text-[#0F2117]">{customer.fullName}</div>
                            <div className="text-xs text-[#4C6256]">
                              {customer.contactNumber}
                              {customer.email ? ` · ${customer.email}` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`text-xs font-semibold capitalize ${
                                customer.status === 'active' ? 'text-[#15803D]' : 'text-[#4C6256]'
                              }`}
                            >
                              {customer.status}
                            </span>
                            {customer.storeCredit > 0 && (
                              <div className="text-xs text-[#15803D] font-mono tabular-nums mt-0.5">
                                Credit: {formatPeso(customer.storeCredit)}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums">
                            {formatPeso(balance.totalDebt)}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums text-[#0F2117]">
                            {formatPeso(balance.remainingBalance)}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div
                              className={`font-mono text-sm font-bold tabular-nums ${
                                coinInfo.isAtLimit ? 'text-[#B91C1C]' : 'text-[#15803D]'
                              }`}
                            >
                              {formatCoins(coinInfo.coinsAvailable)}
                            </div>
                            <div className="text-[11px] text-[#4C6256] tabular-nums">
                              of {formatCoins(coinInfo.effectiveLimit)}
                              {coinInfo.isCustomLimit ? ' (custom)' : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomerId(customer.id)}
                                className="px-3 py-1.5 text-xs font-medium text-[#15803D] bg-[#EFFAF3] border border-[#B2E6C7] rounded-lg hover:bg-[#D8F3E2] cursor-pointer"
                              >
                                Profile
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditCustomerModal(customer)}
                                className="p-2 text-[#4C6256] border border-[#DFE7E2] rounded-lg hover:text-[#0F2117] cursor-pointer"
                                aria-label="Edit customer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {selectedCustomerObj && (
                <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DFE7E2] pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-[#0F2117]">{selectedCustomerObj.fullName}</h2>
                      <p className="text-sm text-[#4C6256]">
                        {selectedCustomerObj.contactNumber} · {selectedCustomerObj.address || 'No address'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => jumpToReceiveCash(selectedCustomerObj.id)}
                        className="px-4 py-2 text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] cursor-pointer"
                      >
                        Receive Cash
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCustomerId(null)}
                        className="px-3 py-2 text-sm font-medium text-[#4C6256] border border-[#DFE7E2] rounded-lg cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F2117] mb-3">Debt History</h3>
                      <div className="divide-y divide-[#DFE7E2] border border-[#DFE7E2] rounded-xl">
                        {storeDebts.filter((d) => d.customerId === selectedCustomerObj.id).length === 0 ? (
                          <div className="p-4 text-sm text-[#4C6256]">No debts recorded yet.</div>
                        ) : (
                          storeDebts
                            .filter((d) => d.customerId === selectedCustomerObj.id)
                            .map((d) => (
                              <div key={d.id} className="p-3.5 flex justify-between gap-3 text-sm">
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
                            ))
                        )}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#0F2117] mb-3">Payment History</h3>
                      <div className="divide-y divide-[#DFE7E2] border border-[#DFE7E2] rounded-xl">
                        {storePayments.filter((p) => p.customerId === selectedCustomerObj.id).length === 0 ? (
                          <div className="p-4 text-sm text-[#4C6256]">No payments recorded yet.</div>
                        ) : (
                          storePayments
                            .filter((p) => p.customerId === selectedCustomerObj.id)
                            .map((p) => (
                              <div key={p.id} className="p-3.5 flex justify-between gap-3 text-sm">
                                <div>
                                  <div className="font-medium text-[#0F2117]">
                                    {p.method === 'gcash' ? 'GCash Demo' : 'Cash'} ·{' '}
                                    <span
                                      className={
                                        p.status === 'verified'
                                          ? 'text-[#15803D]'
                                          : p.status === 'pending'
                                          ? 'text-[#B45309]'
                                          : 'text-[#B91C1C]'
                                      }
                                    >
                                      {p.status}
                                    </span>
                                  </div>
                                  <div className="text-xs text-[#4C6256] tabular-nums">
                                    {formatShortDate(p.transactionDate)} · {p.receiptId}
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-mono font-semibold text-[#15803D] tabular-nums">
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
                            ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* DIGITAL UTANG NOTEBOOK */}
          {tab === 'debts' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Digital Utang Notebook</h1>
                <p className="text-sm text-[#4C6256] mt-1">
                  Record customer credit purchases quickly. Every correction keeps a clear audit trail.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleRecordDebtSubmit}
                  className="lg:col-span-5 bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-4"
                >
                  <h2 className="text-lg font-bold text-[#0F2117]">Record New Utang</h2>
                  <div>
                    <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">Customer</label>
                    <select
                      value={debtCustomerId}
                      onChange={(e) => {
                        setDebtCustomerId(e.target.value);
                        setDebtMsg(null);
                      }}
                      className="w-full h-12 px-3 text-base bg-white border border-[#DFE7E2] rounded-xl"
                    >
                      <option value="">Choose a customer...</option>
                      {storeCustomers.map((c) => {
                        const bal = computeCustomerBalance(c.id, storeDebts, storePayments).remainingBalance;
                        const cInfo = computeCoinLimitSummary(bal, store.defaultUtangCoinLimit, c.utangCoinLimit);
                        return (
                          <option key={c.id} value={c.id}>
                            {c.fullName} (Left: {formatCoins(cInfo.coinsAvailable)})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Live Customer Utang Coins Limit Meter */}
                  {selectedDebtCoinInfo && (
                    <div
                      className={`p-4 rounded-xl border space-y-2 ${
                        exceedsCoinLimit
                          ? 'bg-[#FEF2F2] border-[#FECACA]'
                          : 'bg-[#F3FAF6] border-[#B2E6C7]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                        <span className="inline-flex items-center gap-1.5 text-[#0F2117]">
                          <Coins className="w-4 h-4 text-[#15803D]" />
                          Utang Coins Limit (1 coin = ₱1)
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            exceedsCoinLimit ? 'text-[#B91C1C]' : 'text-[#15803D]'
                          }`}
                        >
                          {formatCoins(selectedDebtCoinInfo.coinsAvailable)} left
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white overflow-hidden border border-[#DFE7E2]">
                        <div
                          className={`h-full transition-all ${
                            exceedsCoinLimit ? 'bg-[#B91C1C]' : 'bg-[#15803D]'
                          }`}
                          style={{
                            width: `${Math.min(
                              100,
                              selectedDebtCoinInfo.effectiveLimit > 0
                                ? Math.round(
                                    ((selectedDebtCoinInfo.coinsUsed + pendingDebtAmount) /
                                      selectedDebtCoinInfo.effectiveLimit) *
                                      100
                                  )
                                : 100
                            )}%`,
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-[#4C6256] tabular-nums">
                        <span>Used: {formatCoins(selectedDebtCoinInfo.coinsUsed)}</span>
                        <span>Limit: {formatCoins(selectedDebtCoinInfo.effectiveLimit)}</span>
                      </div>
                      {exceedsCoinLimit && (
                        <p className="text-xs font-semibold text-[#B91C1C]">
                          Over limit by{' '}
                          {formatCoins(pendingDebtAmount - selectedDebtCoinInfo.coinsAvailable)}. Reduce
                          items or adjust the customer&apos;s coin limit in Customers.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Entry Mode Toggle */}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7FAF8] border border-[#DFE7E2] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setDebtEntryMode('products')}
                      className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                        debtEntryMode === 'products'
                          ? 'bg-white text-[#14532D] shadow-sm'
                          : 'text-[#4C6256]'
                      }`}
                    >
                      Select Products
                    </button>
                    <button
                      type="button"
                      onClick={() => setDebtEntryMode('manual')}
                      className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                        debtEntryMode === 'manual'
                          ? 'bg-white text-[#14532D] shadow-sm'
                          : 'text-[#4C6256]'
                      }`}
                    >
                      Manual Amount
                    </button>
                  </div>

                  {debtEntryMode === 'products' ? (
                    <div className="space-y-3">
                      <div className="max-h-60 overflow-y-auto divide-y divide-[#DFE7E2] border border-[#DFE7E2] rounded-xl">
                        {storeProducts.filter((p) => p.isActive).length === 0 ? (
                          <div className="p-4 text-xs text-[#4C6256] text-center">
                            No active products. Add items in the Products tab.
                          </div>
                        ) : (
                          storeProducts
                            .filter((p) => p.isActive)
                            .map((prod) => {
                              const qty = debtCart[prod.id] || 0;
                              return (
                                <div
                                  key={prod.id}
                                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm"
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-[#0F2117] truncate">
                                      {prod.name}
                                    </div>
                                    <div className="text-xs text-[#4C6256] tabular-nums">
                                      {formatPeso(prod.unitPrice)}/{prod.unit}
                                      {!prod.allowUtang && (
                                        <span className="text-[#B91C1C] font-semibold"> · Cash only</span>
                                      )}
                                      {prod.allowUtang && prod.maxUtangQty && (
                                        <span> · Max {prod.maxUtangQty}</span>
                                      )}
                                    </div>
                                  </div>
                                  {prod.allowUtang ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => adjustCartQty(prod, -1)}
                                        disabled={qty === 0}
                                        className="w-8 h-8 rounded-lg border border-[#DFE7E2] flex items-center justify-center text-[#0F2117] disabled:opacity-40 cursor-pointer"
                                        aria-label={`Remove one ${prod.name}`}
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="w-7 text-center font-mono font-semibold text-sm tabular-nums">
                                        {qty}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => adjustCartQty(prod, 1)}
                                        className="w-8 h-8 rounded-lg bg-[#EFFAF3] border border-[#B2E6C7] flex items-center justify-center text-[#14532D] cursor-pointer"
                                        aria-label={`Add one ${prod.name}`}
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-[#4C6256] shrink-0">Blocked</span>
                                  )}
                                </div>
                              );
                            })
                        )}
                      </div>
                      <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] border border-[#DFE7E2] text-sm">
                        <span className="font-semibold text-[#4C6256]">Basket Total</span>
                        <span className="font-mono font-bold text-[#0F2117] tabular-nums">
                          {formatPeso(cartTotalAmount)} ({formatCoins(cartTotalAmount)})
                        </span>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4C6256] mb-1">
                          Extra Note (Optional)
                        </label>
                        <input
                          type="text"
                          value={debtDesc}
                          onChange={(e) => setDebtDesc(e.target.value)}
                          placeholder="Optional note for this utang"
                          className="w-full h-10 px-3 text-sm bg-white border border-[#DFE7E2] rounded-xl"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">Amount (₱ / Coins)</label>
                        <input
                          type="number"
                          min="1"
                          step="0.01"
                          value={debtAmount}
                          onChange={(e) => setDebtAmount(e.target.value)}
                          placeholder="e.g. 250.00"
                          className="w-full h-12 px-4 font-mono text-lg bg-white border border-[#DFE7E2] rounded-xl tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                          Items or Description
                        </label>
                        <textarea
                          rows={3}
                          value={debtDesc}
                          onChange={(e) => setDebtDesc(e.target.value)}
                          placeholder="e.g. 2 kg rice, 3 cans sardines, 1 cooking oil"
                          className="w-full p-3 text-base bg-white border border-[#DFE7E2] rounded-xl"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                      Transaction Date
                    </label>
                    <input
                      type="date"
                      value={debtDate}
                      onChange={(e) => setDebtDate(e.target.value)}
                      className="w-full h-12 px-4 text-base bg-white border border-[#DFE7E2] rounded-xl"
                    />
                  </div>
                  {debtMsg && (
                    <div
                      className={`p-3.5 rounded-xl text-sm font-medium border ${
                        debtMsg.ok
                          ? 'bg-[#EFFAF3] border-[#B2E6C7] text-[#14532D]'
                          : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                      }`}
                    >
                      {debtMsg.text}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={exceedsCoinLimit}
                    className="w-full h-12 text-base font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                  >
                    {exceedsCoinLimit ? 'Exceeds Utang Coins Limit' : 'Save Utang Record'}
                  </button>
                </form>

                <div className="lg:col-span-7 bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#DFE7E2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-[#0F2117]">Utang Records</h2>
                      <p className="text-xs text-[#4C6256] tabular-nums">
                        Total outstanding across store: <strong>{formatPeso(totals.outstanding)}</strong>
                      </p>
                    </div>
                    <div className="relative w-full sm:w-56">
                      <Search className="w-4 h-4 text-[#4C6256] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={debtSearch}
                        onChange={(e) => setDebtSearch(e.target.value)}
                        placeholder="Search records..."
                        className="w-full h-10 pl-9 pr-3 text-sm bg-[#F7FAF8] border border-[#DFE7E2] rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="divide-y divide-[#DFE7E2]">
                    {filteredDebts.map((d) => {
                      const cust = customerMap.get(d.customerId);
                      return (
                        <div key={d.id} className="p-5 flex items-start justify-between gap-4">
                          <div className="space-y-1 min-w-0">
                            <div className="font-bold text-[#0F2117]">
                              {cust?.fullName || 'Unknown'}{' '}
                              <span className="font-mono text-xs font-normal text-[#4C6256]">
                                · {d.transactionId}
                              </span>
                            </div>
                            <p className="text-sm text-[#4C6256]">{d.description}</p>
                            <div className="text-xs text-[#667A6F] tabular-nums">
                              {formatShortDate(d.transactionDate)} · Recorded by {d.recordedBy}
                              {d.editedCount > 0 && (
                                <span className="text-[#B45309] font-medium">
                                  {' '}
                                  · Edited {d.editedCount}× ({d.lastEditReason})
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <div className="font-mono text-base font-bold text-[#0F2117] tabular-nums">
                              {formatPeso(d.amount)}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDebt(d);
                                setEditDebtAmt(String(d.amount));
                                setEditDebtDesc(d.description);
                                setEditDebtDate(d.transactionDate);
                                setEditDebtReason('');
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PAYMENTS */}
          {tab === 'payments' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Payments</h1>
                <p className="text-sm text-[#4C6256] mt-1">
                  Accept cash with automatic change calculation or test the simulated GCash Demo Sandbox.
                </p>
              </div>

              <div className="inline-flex flex-wrap gap-1 p-1 bg-white border border-[#DFE7E2] rounded-xl">
                <button
                  type="button"
                  onClick={() => setPayMethodTab('cash')}
                  className={`px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    payMethodTab === 'cash' ? 'bg-[#15803D] text-white' : 'text-[#4C6256] hover:text-[#0F2117]'
                  }`}
                >
                  Cash Payment
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethodTab('gcash')}
                  className={`px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    payMethodTab === 'gcash' ? 'bg-[#1D4ED8] text-white' : 'text-[#4C6256] hover:text-[#0F2117]'
                  }`}
                >
                  GCash Demo Sandbox
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethodTab('history')}
                  className={`px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    payMethodTab === 'history' ? 'bg-[#0F2117] text-white' : 'text-[#4C6256] hover:text-[#0F2117]'
                  }`}
                >
                  Payment History ({storePayments.length})
                </button>
              </div>

              {payMethodTab === 'cash' && (
                <form
                  onSubmit={handleConfirmCashPayment}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                >
                  <div className="lg:col-span-7 bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-5">
                    <h2 className="text-xl font-bold text-[#0F2117]">Cash Payment Calculator</h2>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                        Select Customer
                      </label>
                      <select
                        value={payCustomerId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setPayCustomerId(nextId);
                          const bal = nextId
                            ? computeCustomerBalance(nextId, storeDebts, storePayments).remainingBalance
                            : 0;
                          setPayAmountOwed(bal > 0 ? String(bal) : '');
                          setPayCashReceived('');
                          setPayFeedback(null);
                        }}
                        className="w-full h-12 px-3 text-base bg-white border border-[#DFE7E2] rounded-xl"
                      >
                        <option value="">Choose customer with debt...</option>
                        {customersWithBalances.map(({ customer, balance }) => (
                          <option key={customer.id} value={customer.id}>
                            {customer.fullName} — Remaining: {formatPeso(balance.remainingBalance)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                          Amount Owed to Apply (₱)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={payAmountOwed}
                          onChange={(e) => setPayAmountOwed(e.target.value)}
                          placeholder={selectedCashBalance > 0 ? String(selectedCashBalance) : '0.00'}
                          className="w-full h-12 px-4 font-mono text-lg bg-white border border-[#DFE7E2] rounded-xl tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                          Cash Received (₱)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={payCashReceived}
                          onChange={(e) => setPayCashReceived(e.target.value)}
                          placeholder="e.g. 600.00"
                          className="w-full h-12 px-4 font-mono text-lg bg-white border border-[#DFE7E2] rounded-xl tabular-nums"
                        />
                      </div>
                    </div>

                    {cashCalc.isOverpayment && payCustomerId && (
                      <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-3">
                        <div className="flex items-start gap-2.5 text-[#92400E]">
                          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                          <div className="text-sm">
                            <strong className="block">
                              Cash received exceeds total debt by {formatPeso(cashCalc.excessAmount)}
                            </strong>
                            Please confirm how this excess amount should be handled. StoreLedger never creates a negative debt balance silently.
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className="flex items-center gap-2.5 p-3 rounded-lg bg-white border border-[#FDE68A] cursor-pointer text-sm font-medium text-[#0F2117]">
                            <input
                              type="radio"
                              name="excessHandling"
                              checked={payExcessChoice === 'return_change'}
                              onChange={() => setPayExcessChoice('return_change')}
                            />
                            Return {formatPeso(cashCalc.excessAmount)} as change
                          </label>
                          <label className="flex items-center gap-2.5 p-3 rounded-lg bg-white border border-[#FDE68A] cursor-pointer text-sm font-medium text-[#0F2117]">
                            <input
                              type="radio"
                              name="excessHandling"
                              checked={payExcessChoice === 'store_credit'}
                              onChange={() => setPayExcessChoice('store_credit')}
                            />
                            Keep {formatPeso(cashCalc.excessAmount)} as store credit
                          </label>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                        Notes (Optional)
                      </label>
                      <input
                        type="text"
                        value={payNotes}
                        onChange={(e) => setPayNotes(e.target.value)}
                        placeholder="e.g. Paid at counter by spouse"
                        className="w-full h-11 px-4 text-sm bg-white border border-[#DFE7E2] rounded-xl"
                      />
                    </div>

                    {payFeedback && (
                      <div
                        className={`p-3.5 rounded-xl text-sm font-medium border ${
                          payFeedback.ok
                            ? 'bg-[#EFFAF3] border-[#B2E6C7] text-[#14532D]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                        }`}
                      >
                        {payFeedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={!payCustomerId || selectedCashBalance <= 0 || Number(payCashReceived) <= 0}
                      className="w-full h-12 text-base font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                    >
                      Confirm Cash Payment & Generate Receipt
                    </button>
                  </div>

                  {/* Live Summary Box */}
                  <div className="lg:col-span-5 bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-4">
                    <h3 className="text-lg font-bold text-[#0F2117]">Automatic Summary</h3>
                    <dl className="space-y-3 text-sm border-b border-[#DFE7E2] pb-4">
                      <div className="flex justify-between">
                        <dt className="text-[#4C6256]">Outstanding Debt</dt>
                        <dd className="font-mono font-semibold text-[#0F2117] tabular-nums">
                          {formatPeso(selectedCashBalance)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[#4C6256]">Cash Received</dt>
                        <dd className="font-mono text-[#0F2117] tabular-nums">
                          {formatPeso(cashCalc.cashReceived)}
                        </dd>
                      </div>
                      <div className="flex justify-between text-base font-bold text-[#15803D]">
                        <dt>Payment Applied</dt>
                        <dd className="font-mono tabular-nums">{formatPeso(cashCalc.paymentApplied)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[#4C6256]">
                          {cashCalc.isOverpayment && payExcessChoice === 'store_credit'
                            ? 'Store Credit Added'
                            : 'Change to Return'}
                        </dt>
                        <dd className="font-mono font-bold text-[#0F2117] tabular-nums">
                          {formatPeso(cashCalc.changeGiven)}
                        </dd>
                      </div>
                    </dl>
                    <div className="flex justify-between items-baseline">
                      <span className="text-base font-bold text-[#0F2117]">Remaining Debt</span>
                      <span className="font-mono text-2xl font-bold text-[#0F2117] tabular-nums">
                        {formatPeso(cashCalc.remainingDebt)}
                      </span>
                    </div>
                  </div>
                </form>
              )}

              {payMethodTab === 'gcash' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={handleGcashDemoSubmit}
                    className="lg:col-span-6 bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-4"
                  >
                    <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-sm text-[#1E3A8A]">
                      <strong>GCash Demo Sandbox (Simulated — No Real Money)</strong>
                      <p className="mt-1 text-xs leading-relaxed">
                        Real online verification requires an authorized GCash merchant integration (Stage 4). Screenshots or manually typed reference numbers are never accepted alone as proof of payment.
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">Customer</label>
                      <select
                        value={gcashCustId}
                        onChange={(e) => {
                          setGcashCustId(e.target.value);
                          const bal = e.target.value
                            ? computeCustomerBalance(e.target.value, storeDebts, storePayments).remainingBalance
                            : 0;
                          setGcashAmt(bal > 0 ? String(bal) : '');
                          setGcashFeedback(null);
                        }}
                        className="w-full h-12 px-3 text-base bg-white border border-[#DFE7E2] rounded-xl"
                      >
                        <option value="">Choose customer...</option>
                        {customersWithBalances
                          .filter((x) => x.balance.remainingBalance > 0)
                          .map(({ customer, balance }) => (
                            <option key={customer.id} value={customer.id}>
                              {customer.fullName} — Bal: {formatPeso(balance.remainingBalance)}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                        Amount to Pay (₱)
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        value={gcashAmt}
                        onChange={(e) => setGcashAmt(e.target.value)}
                        placeholder="0.00"
                        className="w-full h-12 px-4 font-mono text-lg bg-white border border-[#DFE7E2] rounded-xl tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                        Simulated Provider Response
                      </label>
                      <select
                        value={gcashSimStatus}
                        onChange={(e) => setGcashSimStatus(e.target.value as PaymentStatus)}
                        className="w-full h-12 px-3 text-base bg-white border border-[#DFE7E2] rounded-xl"
                      >
                        <option value="verified">Verified (Paid — deducts balance)</option>
                        <option value="pending">Pending (Awaiting provider — keeps balance)</option>
                        <option value="failed">Failed (Declined — keeps balance)</option>
                      </select>
                    </div>

                    {gcashFeedback && (
                      <div
                        className={`p-3.5 rounded-xl text-sm font-medium border ${
                          gcashFeedback.ok
                            ? 'bg-[#EFFAF3] border-[#B2E6C7] text-[#14532D]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                        }`}
                      >
                        {gcashFeedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full h-12 text-base font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] cursor-pointer"
                    >
                      Simulate GCash Provider Check
                    </button>
                  </form>

                  <div className="lg:col-span-6 bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#DFE7E2]">
                      <h3 className="text-lg font-bold text-[#0F2117]">Pending & Failed GCash Attempts</h3>
                      <p className="text-xs text-[#4C6256] mt-0.5">
                        Kept separate from verified payments so balances stay accurate.
                      </p>
                    </div>
                    <div className="divide-y divide-[#DFE7E2]">
                      {storePayments.filter((p) => p.method === 'gcash' && p.status !== 'verified').length === 0 ? (
                        <div className="p-6 text-sm text-[#4C6256]">No pending or failed GCash payments.</div>
                      ) : (
                        storePayments
                          .filter((p) => p.method === 'gcash' && p.status !== 'verified')
                          .map((p) => (
                            <div key={p.id} className="p-5 space-y-2">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <div className="font-semibold text-[#0F2117]">
                                    {customerMap.get(p.customerId)?.fullName || 'Customer'}
                                  </div>
                                  <div className="text-xs font-mono text-[#4C6256]">
                                    {p.providerReference} ·{' '}
                                    <span
                                      className={`font-semibold uppercase ${
                                        p.status === 'pending' ? 'text-[#B45309]' : 'text-[#B91C1C]'
                                      }`}
                                    >
                                      {p.status}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#4C6256] mt-1">{p.providerNote}</p>
                                </div>
                                <div className="font-mono font-bold text-[#0F2117] tabular-nums">
                                  {formatPeso(p.amountAttempted)}
                                </div>
                              </div>
                              {p.status === 'pending' && (
                                <div className="flex gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => onVerifyPendingGcash(p.id, 'verified')}
                                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] cursor-pointer"
                                  >
                                    Simulate Verified Callback
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onVerifyPendingGcash(p.id, 'failed')}
                                    className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                                  >
                                    Mark Failed
                                  </button>
                                </div>
                              )}
                            </div>
                          ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {payMethodTab === 'history' && (
                <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[760px]">
                    <thead>
                      <tr className="border-b border-[#DFE7E2] bg-[#F7FAF8] text-xs font-semibold text-[#4C6256]">
                        <th className="py-3 px-5">Receipt / Date</th>
                        <th className="py-3 px-5">Customer</th>
                        <th className="py-3 px-5">Method</th>
                        <th className="py-3 px-5">Status</th>
                        <th className="py-3 px-5 text-right">Applied</th>
                        <th className="py-3 px-5 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DFE7E2] text-sm">
                      {storePayments.map((p) => (
                        <tr key={p.id} className="hover:bg-[#F7FAF8]/70">
                          <td className="py-3.5 px-5">
                            <div className="font-mono text-xs font-semibold text-[#0F2117]">{p.receiptId}</div>
                            <div className="text-xs text-[#4C6256] tabular-nums">{formatDateTime(p.createdAt)}</div>
                          </td>
                          <td className="py-3.5 px-5 font-medium text-[#0F2117]">
                            {customerMap.get(p.customerId)?.fullName || 'Customer'}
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
                          <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums text-[#0F2117]">
                            {formatPeso(p.status === 'verified' ? p.amountApplied : p.amountAttempted)}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => setReceiptPayment(p)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#EFFAF3] border border-[#B2E6C7] rounded-lg hover:bg-[#D8F3E2] cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* REPORTS */}
          {tab === 'reports' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">Reports</h1>
                  <p className="text-sm text-[#4C6256] mt-1">
                    Daily, weekly, and monthly summaries filtered by date period and customer.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleExportReport}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-lg hover:bg-[#F7FAF8] cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    Print
                  </button>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
                <div className="inline-flex flex-wrap gap-1 p-1 bg-white border border-[#DFE7E2] rounded-xl">
                  {(['daily', 'weekly', 'monthly', 'all'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setReportPeriod(p)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                        reportPeriod === p ? 'bg-[#15803D] text-white' : 'text-[#4C6256] hover:text-[#0F2117]'
                      }`}
                    >
                      {p === 'all' ? 'All Time' : p}
                    </button>
                  ))}
                </div>
                <select
                  value={reportCustomerFilter}
                  onChange={(e) => setReportCustomerFilter(e.target.value)}
                  className="h-11 px-3 text-sm bg-white border border-[#DFE7E2] rounded-xl max-w-xs"
                >
                  <option value="all">All Customers</option>
                  {storeCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[#DFE7E2]">
                <div className="p-5">
                  <div className="text-xs text-[#4C6256]">Debts Recorded</div>
                  <div className="font-mono text-2xl font-bold text-[#0F2117] tabular-nums mt-1">
                    {formatPeso(reportData.debtTotal)}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-[#15803D]">Verified Payments</div>
                  <div className="font-mono text-2xl font-bold text-[#15803D] tabular-nums mt-1">
                    {formatPeso(reportData.collected)}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-[#4C6256]">Cash Report</div>
                  <div className="font-mono text-2xl font-bold text-[#0F2117] tabular-nums mt-1">
                    {formatPeso(reportData.cash)}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-[#1D4ED8]">GCash Verified</div>
                  <div className="font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums mt-1">
                    {formatPeso(reportData.gcash)}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6">
                <h2 className="text-lg font-bold text-[#0F2117] mb-4">Collection Breakdown</h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reportData.chart} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE8" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4C6256' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#4C6256' }} />
                      <Tooltip formatter={(v) => formatPeso(Number(v ?? 0))} />
                      <Bar dataKey="Amount" fill="#15803D" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* QR CODES */}
          {tab === 'qr' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117]">QR Code System</h1>
                <p className="text-sm text-[#4C6256] mt-1">
                  Separate QR codes for connecting customers to your store and for installing StoreLedger.
                </p>
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <QrCodeCard
                  title={`${store.storeName} — Store QR`}
                  subtitle="Display on your counter so customers can register and connect safely."
                  url={storeQrUrl}
                  codeLabel="Store Connection Code"
                  codeValue={store.connectionCode}
                  downloadFileName={`storeledger-store-${store.connectionCode}.png`}
                  helperNote="Scanning this code opens Customer Registration pre-filled with your store only. No private customer records or balances are exposed inside the QR code."
                  accent="green"
                />
                <QrCodeCard
                  title="Official App Download QR"
                  subtitle="Share on flyers and posters so users can install StoreLedger."
                  url={appDownloadUrl}
                  downloadFileName="storeledger-app-download.png"
                  helperNote="Directs visitors to the StoreLedger installation guide using the current published application URL."
                  accent="neutral"
                />
              </div>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {tab === 'notifications' && (
            <NotificationPanel
              notifications={ownerNotifications}
              onMarkRead={onMarkNotificationRead}
              onMarkAllRead={onMarkAllNotificationsRead}
              title="Store Owner Notifications"
            />
          )}

          {/* STORE SETTINGS & AUDIT TRAIL */}
          {tab === 'settings' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-[#0F2117]">Store Profile</h2>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D]">
                      <CheckCircle2 className="w-4 h-4" />
                      Approved
                    </span>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#0F2117] mb-1">Store Name</label>
                    <input
                      type="text"
                      value={sName}
                      onChange={(e) => setSName(e.target.value)}
                      className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#0F2117] mb-1">Address</label>
                    <input
                      type="text"
                      value={sAddress}
                      onChange={(e) => setSAddress(e.target.value)}
                      className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-[#0F2117] mb-1">Contact</label>
                      <input
                        type="text"
                        value={sPhone}
                        onChange={(e) => setSPhone(e.target.value)}
                        className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F2117] mb-1">Email</label>
                      <input
                        type="email"
                        value={sEmail}
                        onChange={(e) => setSEmail(e.target.value)}
                        className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F3FAF6] border border-[#B2E6C7] space-y-1.5">
                    <label className="block text-sm font-semibold text-[#14532D]">
                      Default Utang Coins Limit per Customer (1 coin = ₱1.00)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={sCoinLimit}
                      onChange={(e) => setSCoinLimit(e.target.value)}
                      className="w-full h-11 px-4 font-mono text-base bg-white border border-[#B2E6C7] rounded-xl tabular-nums"
                    />
                    <p className="text-xs text-[#4C6256]">
                      Applies to all customers unless you set a custom limit on an individual customer profile.
                    </p>
                  </div>
                  {sMsg && <p className="text-sm font-medium text-[#15803D]">{sMsg}</p>}
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateStoreSettings({
                        storeName: sName,
                        address: sAddress,
                        contactNumber: sPhone,
                        email: sEmail,
                        defaultUtangCoinLimit: Math.max(0, Number(sCoinLimit) || 0),
                      });
                      setSMsg('Store information and default coins limit saved.');
                    }}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer"
                  >
                    Save Store Details
                  </button>
                </div>

                <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 space-y-4">
                  <h2 className="text-xl font-bold text-[#0F2117]">Account Security</h2>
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
                  <div className="flex flex-wrap gap-3 pt-1">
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
                    <button
                      type="button"
                      onClick={onResetDemoData}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#4C6256] bg-[#F7FAF8] border border-[#DFE7E2] rounded-xl hover:text-[#0F2117] cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Reset Demo Data
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#DFE7E2]">
                  <h2 className="text-lg font-bold text-[#0F2117]">Store Audit Trail</h2>
                </div>
                <div className="divide-y divide-[#DFE7E2] text-sm">
                  {storeAuditLogs.map((log) => (
                    <div key={log.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#0F2117]">{log.summary}</span>
                        {log.details && <span className="text-xs text-[#4C6256] block">{log.details}</span>}
                      </div>
                      <span className="text-xs text-[#667A6F] tabular-nums shrink-0">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Customer Modal */}
      {custModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2117]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveCustomer}
            className="bg-white border border-[#DFE7E2] rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F2117]">
                {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setCustModalOpen(false)}
                className="p-2 text-[#4C6256] rounded-lg hover:bg-[#F7FAF8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">Full Name</label>
              <input
                type="text"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">Contact Number</label>
              <input
                type="text"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">Email (Optional)</label>
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">Address</label>
              <input
                type="text"
                value={cAddress}
                onChange={(e) => setCAddress(e.target.value)}
                className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
              />
            </div>
            {editingCustomer && (
              <>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1">Account Status</label>
                  <select
                    value={cStatus}
                    onChange={(e) => setCStatus(e.target.value as AccountStatus)}
                    className="w-full h-11 px-3 border border-[#DFE7E2] rounded-xl"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1">
                    Custom Utang Coins Limit (Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={cCoinLimit}
                    onChange={(e) => setCCoinLimit(e.target.value)}
                    placeholder={`Leave blank for store default (${store.defaultUtangCoinLimit})`}
                    className="w-full h-11 px-4 font-mono border border-[#DFE7E2] rounded-xl tabular-nums"
                  />
                  <p className="text-xs text-[#4C6256] mt-1">
                    1 coin = ₱1.00 maximum unpaid utang balance.
                  </p>
                </div>
              </>
            )}
            {cError && <p className="text-sm text-[#B91C1C] font-medium">{cError}</p>}
            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                className="flex-1 h-11 text-sm font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer"
              >
                {editingCustomer ? 'Save Changes' : 'Add Customer'}
              </button>
              <button
                type="button"
                onClick={() => setCustModalOpen(false)}
                className="px-4 h-11 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2117]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-[#DFE7E2] rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F2117]">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-2 text-[#4C6256] rounded-lg hover:bg-[#F7FAF8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">Product Name</label>
              <input
                type="text"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="e.g. Cooking Oil (500ml)"
                className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-[#0F2117] mb-1">Category</label>
                <input
                  type="text"
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  placeholder="e.g. Beverages"
                  className="w-full h-11 px-3 border border-[#DFE7E2] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#0F2117] mb-1">Unit</label>
                <input
                  type="text"
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  placeholder="pc, kg, pack"
                  className="w-full h-11 px-3 border border-[#DFE7E2] rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-[#0F2117] mb-1">Price (₱ / Coins)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-11 px-3 font-mono border border-[#DFE7E2] rounded-xl tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#0F2117] mb-1">Stock Qty</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  className="w-full h-11 px-3 font-mono border border-[#DFE7E2] rounded-xl tabular-nums"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F7FAF8] border border-[#DFE7E2] space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-[#0F2117] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pAllowUtang}
                  onChange={(e) => setPAllowUtang(e.target.checked)}
                />
                Allow this product on utang (coins credit)
              </label>
              {pAllowUtang && (
                <div>
                  <label className="block text-xs font-semibold text-[#4C6256] mb-1">
                    Max Qty per Utang Transaction (Optional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={pMaxUtangQty}
                    onChange={(e) => setPMaxUtangQty(e.target.value)}
                    placeholder="No limit"
                    className="w-full h-10 px-3 font-mono text-sm bg-white border border-[#DFE7E2] rounded-lg tabular-nums"
                  />
                </div>
              )}
              {editingProduct && (
                <label className="flex items-center gap-2.5 text-sm text-[#4C6256] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pIsActive}
                    onChange={(e) => setPIsActive(e.target.checked)}
                  />
                  Show in store catalog & product picker
                </label>
              )}
            </div>

            {pError && <p className="text-sm text-[#B91C1C] font-medium">{pError}</p>}
            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                className="flex-1 h-11 text-sm font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer"
              >
                {editingProduct ? 'Save Product' : 'Add Product'}
              </button>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="px-4 h-11 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Debt Modal with Mandatory Audit Reason */}
      {editingDebt && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2117]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleEditDebtSave}
            className="bg-white border border-[#DFE7E2] rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F2117]">
                Edit Debt Record ({editingDebt.transactionId})
              </h3>
              <button
                type="button"
                onClick={() => setEditingDebt(null)}
                className="p-2 text-[#4C6256] rounded-lg hover:bg-[#F7FAF8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">Amount (₱)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={editDebtAmt}
                onChange={(e) => setEditDebtAmt(e.target.value)}
                required
                className="w-full h-11 px-4 font-mono border border-[#DFE7E2] rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">Description</label>
              <textarea
                rows={2}
                value={editDebtDesc}
                onChange={(e) => setEditDebtDesc(e.target.value)}
                required
                className="w-full p-3 border border-[#DFE7E2] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">Date</label>
              <input
                type="date"
                value={editDebtDate}
                onChange={(e) => setEditDebtDate(e.target.value)}
                required
                className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#0F2117] mb-1">
                Reason for Change (Required for Audit Log)
              </label>
              <input
                type="text"
                value={editDebtReason}
                onChange={(e) => setEditDebtReason(e.target.value)}
                placeholder="e.g. Corrected rice quantity from 5 kg to 3 kg"
                required
                className="w-full h-11 px-4 border border-[#DFE7E2] rounded-xl"
              />
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                className="flex-1 h-11 text-sm font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer"
              >
                Save Correction
              </button>
              <button
                type="button"
                onClick={() => setEditingDebt(null)}
                className="px-4 h-11 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Digital Receipt Modal */}
      {receiptPayment && customerMap.get(receiptPayment.customerId) && (
        <ReceiptModal
          payment={receiptPayment}
          store={store}
          customer={customerMap.get(receiptPayment.customerId)!}
          onClose={() => setReceiptPayment(null)}
        />
      )}
    </div>
  );
};

export type UserRole = 'admin' | 'store_owner' | 'customer';

export type StoreStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type AccountStatus = 'active' | 'inactive';

export type PaymentMethod = 'cash' | 'gcash';

export type PaymentStatus = 'verified' | 'pending' | 'failed';

export type ExcessHandling = 'return_change' | 'store_credit';

export interface UserAccount {
  id: string;
  role: UserRole;
  fullName: string;
  email: string;
  username: string;
  contactNumber: string;
  passwordSalt: string;
  passwordHash: string;
  storeId?: string;
  customerId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoreRecord {
  id: string;
  ownerUserId: string;
  ownerName: string;
  storeName: string;
  address: string;
  contactNumber: string;
  email: string;
  connectionCode: string;
  status: StoreStatus;
  rejectionReason?: string;
  defaultUtangCoinLimit: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRecord {
  id: string;
  storeId: string;
  userId?: string;
  fullName: string;
  contactNumber: string;
  email: string;
  address: string;
  status: AccountStatus;
  storeCredit: number;
  utangCoinLimit?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRecord {
  id: string;
  storeId: string;
  name: string;
  category: string;
  unitPrice: number;
  unit: string;
  stockQty: number;
  allowUtang: boolean;
  maxUtangQty?: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DebtLineItem {
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface DebtRecord {
  id: string;
  transactionId: string;
  storeId: string;
  customerId: string;
  amount: number;
  coinsUsed?: number;
  items?: DebtLineItem[];
  description: string;
  transactionDate: string;
  recordedBy: string;
  createdAt: string;
  updatedAt: string;
  editedCount: number;
  lastEditReason?: string;
}

export interface PaymentRecord {
  id: string;
  transactionId: string;
  receiptId: string;
  idempotencyKey: string;
  storeId: string;
  customerId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  balanceBefore: number;
  amountAttempted: number;
  amountApplied: number;
  cashReceived?: number;
  changeGiven?: number;
  excessAmount?: number;
  excessHandling?: ExcessHandling;
  balanceAfter: number;
  providerReference?: string;
  providerNote?: string;
  notes?: string;
  transactionDate: string;
  recordedBy: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  storeId?: string;
  action: string;
  entityType: 'store' | 'customer' | 'product' | 'debt' | 'payment' | 'account' | 'security';
  entityId: string;
  summary: string;
  details?: string;
}

export interface NotificationItem {
  id: string;
  recipientUserId?: string;
  recipientRole: UserRole;
  storeId?: string;
  customerId?: string;
  title: string;
  message: string;
  kind: 'debt' | 'payment' | 'gcash' | 'store' | 'customer' | 'system';
  isRead: boolean;
  createdAt: string;
}

export interface StoreLedgerDatabase {
  schemaVersion: number;
  users: UserAccount[];
  stores: StoreRecord[];
  customers: CustomerRecord[];
  products: ProductRecord[];
  debts: DebtRecord[];
  payments: PaymentRecord[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
}

export interface CustomerBalanceSummary {
  customerId: string;
  totalDebt: number;
  totalVerifiedPayments: number;
  totalCashPayments: number;
  totalGcashPayments: number;
  totalPendingPayments: number;
  remainingBalance: number;
}

export interface SessionState {
  userId: string;
  role: UserRole;
  loginAt: string;
}

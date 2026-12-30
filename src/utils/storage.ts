import type { ProductRecord, SessionState, StoreLedgerDatabase } from '../types/ledger';
import { generateSalt, hashPassword } from './crypto';

const DB_STORAGE_KEY = 'storeledger_demo_db_v1';
const SESSION_STORAGE_KEY = 'storeledger_demo_session_v1';

function daysAgoIso(days: number, hour = 10, minute = 15): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function daysAgoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultProducts(): ProductRecord[] {
  const now = daysAgoIso(20, 9, 0);
  return [
    {
      id: 'prod-rice',
      storeId: 'store-maria',
      name: 'Sinandomeng Rice',
      category: 'Grains & Staples',
      unitPrice: 54,
      unit: 'kg',
      stockQty: 45,
      allowUtang: true,
      maxUtangQty: 10,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-sardines',
      storeId: 'store-maria',
      name: 'Canned Sardines',
      category: 'Canned Goods',
      unitPrice: 25,
      unit: 'can',
      stockQty: 36,
      allowUtang: true,
      maxUtangQty: 6,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-oil',
      storeId: 'store-maria',
      name: 'Cooking Oil (250ml)',
      category: 'Cooking Essentials',
      unitPrice: 38,
      unit: 'bottle',
      stockQty: 20,
      allowUtang: true,
      maxUtangQty: 4,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-eggs',
      storeId: 'store-maria',
      name: 'Fresh Eggs',
      category: 'Daily Basics',
      unitPrice: 9,
      unit: 'pc',
      stockQty: 60,
      allowUtang: true,
      maxUtangQty: 12,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-coffee',
      storeId: 'store-maria',
      name: '3-in-1 Coffee Sachet',
      category: 'Beverages',
      unitPrice: 15,
      unit: 'pack',
      stockQty: 50,
      allowUtang: true,
      maxUtangQty: 10,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-noodles',
      storeId: 'store-maria',
      name: 'Instant Noodles',
      category: 'Quick Meals',
      unitPrice: 16,
      unit: 'pack',
      stockQty: 40,
      allowUtang: true,
      maxUtangQty: 10,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-soap',
      storeId: 'store-maria',
      name: 'Laundry Detergent',
      category: 'Household',
      unitPrice: 14,
      unit: 'sachet',
      stockQty: 48,
      allowUtang: true,
      maxUtangQty: 8,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-soda',
      storeId: 'store-maria',
      name: 'Soft Drink 1.5L',
      category: 'Beverages',
      unitPrice: 70,
      unit: 'bottle',
      stockQty: 18,
      allowUtang: true,
      maxUtangQty: 3,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-load',
      storeId: 'store-maria',
      name: 'Mobile Prepaid Load',
      category: 'Services',
      unitPrice: 50,
      unit: 'promo',
      stockQty: 99,
      allowUtang: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export async function createSeedDatabase(): Promise<StoreLedgerDatabase> {
  const adminSalt = generateSalt();
  const mariaSalt = generateSalt();
  const joseSalt = generateSalt();
  const nenaSalt = generateSalt();
  const benSalt = generateSalt();
  const elenaSalt = generateSalt();
  const robertoSalt = generateSalt();

  const [
    adminHash,
    mariaHash,
    joseHash,
    nenaHash,
    benHash,
    elenaHash,
    robertoHash,
  ] = await Promise.all([
    hashPassword('admin123', adminSalt),
    hashPassword('store123', mariaSalt),
    hashPassword('store123', joseSalt),
    hashPassword('store123', nenaSalt),
    hashPassword('store123', benSalt),
    hashPassword('customer123', elenaSalt),
    hashPassword('customer123', robertoSalt),
  ]);

  return {
    schemaVersion: 1,
    users: [
      {
        id: 'usr-admin-1',
        role: 'admin',
        fullName: 'Arturo Villanueva',
        email: 'admin@storeledger.demo',
        username: 'admin',
        contactNumber: '0917-100-0001',
        passwordSalt: adminSalt,
        passwordHash: adminHash,
        createdAt: daysAgoIso(45, 9, 0),
        updatedAt: daysAgoIso(45, 9, 0),
      },
      {
        id: 'usr-owner-maria',
        role: 'store_owner',
        fullName: 'Maria Santos',
        email: 'maria@storeledger.demo',
        username: 'maria',
        contactNumber: '0918-555-0101',
        passwordSalt: mariaSalt,
        passwordHash: mariaHash,
        storeId: 'store-maria',
        createdAt: daysAgoIso(32, 8, 30),
        updatedAt: daysAgoIso(30, 14, 0),
      },
      {
        id: 'usr-owner-jose',
        role: 'store_owner',
        fullName: 'Jose Mercado',
        email: 'jose@storeledger.demo',
        username: 'jose',
        contactNumber: '0919-555-0202',
        passwordSalt: joseSalt,
        passwordHash: joseHash,
        storeId: 'store-jose',
        createdAt: daysAgoIso(2, 11, 20),
        updatedAt: daysAgoIso(2, 11, 20),
      },
      {
        id: 'usr-owner-nena',
        role: 'store_owner',
        fullName: 'Nena Bautista',
        email: 'nena@storeledger.demo',
        username: 'nena',
        contactNumber: '0920-555-0303',
        passwordSalt: nenaSalt,
        passwordHash: nenaHash,
        storeId: 'store-nena',
        createdAt: daysAgoIso(12, 13, 10),
        updatedAt: daysAgoIso(10, 16, 40),
      },
      {
        id: 'usr-owner-ben',
        role: 'store_owner',
        fullName: 'Benigno Ramos',
        email: 'ben@storeledger.demo',
        username: 'ben',
        contactNumber: '0921-555-0404',
        passwordSalt: benSalt,
        passwordHash: benHash,
        storeId: 'store-ben',
        createdAt: daysAgoIso(28, 10, 0),
        updatedAt: daysAgoIso(4, 15, 0),
      },
      {
        id: 'usr-cust-elena',
        role: 'customer',
        fullName: 'Elena Cruz',
        email: 'elena@storeledger.demo',
        username: 'elena',
        contactNumber: '0917-444-1101',
        passwordSalt: elenaSalt,
        passwordHash: elenaHash,
        storeId: 'store-maria',
        customerId: 'cust-elena',
        createdAt: daysAgoIso(25, 9, 45),
        updatedAt: daysAgoIso(25, 9, 45),
      },
      {
        id: 'usr-cust-roberto',
        role: 'customer',
        fullName: 'Roberto Dela Torre',
        email: 'roberto@storeledger.demo',
        username: 'roberto',
        contactNumber: '0917-444-1102',
        passwordSalt: robertoSalt,
        passwordHash: robertoHash,
        storeId: 'store-maria',
        customerId: 'cust-roberto',
        createdAt: daysAgoIso(22, 14, 15),
        updatedAt: daysAgoIso(22, 14, 15),
      },
    ],
    stores: [
      {
        id: 'store-maria',
        ownerUserId: 'usr-owner-maria',
        ownerName: 'Maria Santos',
        storeName: "Maria's Sari-Sari Store",
        address: '14 Mabini St., Brgy. San Isidro, Quezon City',
        contactNumber: '0918-555-0101',
        email: 'maria@storeledger.demo',
        connectionCode: 'SL-1001',
        status: 'approved',
        defaultUtangCoinLimit: 1000,
        createdAt: daysAgoIso(32, 8, 30),
        updatedAt: daysAgoIso(30, 14, 0),
      },
      {
        id: 'store-jose',
        ownerUserId: 'usr-owner-jose',
        ownerName: 'Jose Mercado',
        storeName: 'Mang Jose Mini-Mart',
        address: '82 Rizal Ave., Brgy. Bagong Pag-asa, Pasig',
        contactNumber: '0919-555-0202',
        email: 'jose@storeledger.demo',
        connectionCode: 'SL-1002',
        status: 'pending',
        defaultUtangCoinLimit: 1000,
        createdAt: daysAgoIso(2, 11, 20),
        updatedAt: daysAgoIso(2, 11, 20),
      },
      {
        id: 'store-nena',
        ownerUserId: 'usr-owner-nena',
        ownerName: 'Nena Bautista',
        storeName: 'Aling Nena Variety Shop',
        address: '5 Sampaguita Rd., Brgy. Maligaya, Marikina',
        contactNumber: '0920-555-0303',
        email: 'nena@storeledger.demo',
        connectionCode: 'SL-1003',
        status: 'rejected',
        rejectionReason: 'Incomplete store address and unreachable contact number. Please re-apply with updated details.',
        defaultUtangCoinLimit: 1000,
        createdAt: daysAgoIso(12, 13, 10),
        updatedAt: daysAgoIso(10, 16, 40),
      },
      {
        id: 'store-ben',
        ownerUserId: 'usr-owner-ben',
        ownerName: 'Benigno Ramos',
        storeName: 'Kuya Ben Corner Store',
        address: '29 Narra St., Brgy. Sta. Lucia, Caloocan',
        contactNumber: '0921-555-0404',
        email: 'ben@storeledger.demo',
        connectionCode: 'SL-1004',
        status: 'suspended',
        rejectionReason: 'Temporarily paused pending owner identity confirmation.',
        defaultUtangCoinLimit: 1000,
        createdAt: daysAgoIso(28, 10, 0),
        updatedAt: daysAgoIso(4, 15, 0),
      },
    ],
    customers: [
      {
        id: 'cust-elena',
        storeId: 'store-maria',
        userId: 'usr-cust-elena',
        fullName: 'Elena Cruz',
        contactNumber: '0917-444-1101',
        email: 'elena@storeledger.demo',
        address: '19 Mabini St., Brgy. San Isidro',
        status: 'active',
        storeCredit: 0,
        createdAt: daysAgoIso(25, 9, 45),
        updatedAt: daysAgoIso(1, 16, 20),
      },
      {
        id: 'cust-roberto',
        storeId: 'store-maria',
        userId: 'usr-cust-roberto',
        fullName: 'Roberto Dela Torre',
        contactNumber: '0917-444-1102',
        email: 'roberto@storeledger.demo',
        address: '27 Mabini St., Brgy. San Isidro',
        status: 'active',
        storeCredit: 0,
        createdAt: daysAgoIso(22, 14, 15),
        updatedAt: daysAgoIso(3, 11, 5),
      },
      {
        id: 'cust-lorna',
        storeId: 'store-maria',
        fullName: 'Lorna Reyes',
        contactNumber: '0917-444-1103',
        email: 'lorna.reyes@example.com',
        address: '7 Kalye Uno, Brgy. San Isidro',
        status: 'active',
        storeCredit: 0,
        createdAt: daysAgoIso(20, 8, 50),
        updatedAt: daysAgoIso(0, 9, 10),
      },
      {
        id: 'cust-carlo',
        storeId: 'store-maria',
        fullName: 'Carlo Mendoza',
        contactNumber: '0917-444-1104',
        email: 'carlo.m@example.com',
        address: '33 Katipunan Ext., Brgy. San Isidro',
        status: 'active',
        storeCredit: 0,
        createdAt: daysAgoIso(18, 17, 10),
        updatedAt: daysAgoIso(5, 19, 30),
      },
      {
        id: 'cust-fe',
        storeId: 'store-maria',
        fullName: 'Fe Villanueva',
        contactNumber: '0917-444-1105',
        email: 'fe.v@example.com',
        address: '11 Sampaguita Alley, Brgy. San Isidro',
        status: 'active',
        storeCredit: 0,
        createdAt: daysAgoIso(15, 7, 30),
        updatedAt: daysAgoIso(6, 8, 15),
      },
    ],
    products: createDefaultProducts(),
    debts: [
      {
        id: 'debt-1',
        transactionId: 'DBT-1001A',
        storeId: 'store-maria',
        customerId: 'cust-elena',
        amount: 320,
        description: '5 kg Sinandomeng rice, 2 cans sardines, 1 small cooking oil',
        transactionDate: daysAgoDate(12),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(12, 9, 10),
        updatedAt: daysAgoIso(12, 9, 10),
        editedCount: 0,
      },
      {
        id: 'debt-2',
        transactionId: 'DBT-1002B',
        storeId: 'store-maria',
        customerId: 'cust-elena',
        amount: 180,
        description: '1 dozen eggs, 6 pcs 3-in-1 coffee, sugar 1/2 kg',
        transactionDate: daysAgoDate(3),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(3, 15, 25),
        updatedAt: daysAgoIso(3, 15, 25),
        editedCount: 0,
      },
      {
        id: 'debt-3',
        transactionId: 'DBT-1003C',
        storeId: 'store-maria',
        customerId: 'cust-roberto',
        amount: 450,
        description: 'Laundry detergent bundle, bath soap (3), soy sauce, vinegar',
        transactionDate: daysAgoDate(9),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(9, 11, 40),
        updatedAt: daysAgoIso(9, 11, 40),
        editedCount: 0,
      },
      {
        id: 'debt-4',
        transactionId: 'DBT-1004D',
        storeId: 'store-maria',
        customerId: 'cust-roberto',
        amount: 210,
        description: 'Instant noodles (5), canned tuna (2), bread loaf',
        transactionDate: daysAgoDate(1),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(1, 18, 5),
        updatedAt: daysAgoIso(1, 18, 5),
        editedCount: 0,
      },
      {
        id: 'debt-5',
        transactionId: 'DBT-1005E',
        storeId: 'store-maria',
        customerId: 'cust-lorna',
        amount: 500,
        description: 'Weekly grocery basket (rice, oil, milk powder, biscuits)',
        transactionDate: daysAgoDate(4),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(4, 10, 0),
        updatedAt: daysAgoIso(4, 10, 0),
        editedCount: 0,
      },
      {
        id: 'debt-6',
        transactionId: 'DBT-1006F',
        storeId: 'store-maria',
        customerId: 'cust-carlo',
        amount: 275,
        description: 'Soft drinks 1.5L (2), ice, crackers, canned corned beef',
        transactionDate: daysAgoDate(6),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(6, 17, 45),
        updatedAt: daysAgoIso(6, 17, 45),
        editedCount: 0,
      },
      {
        id: 'debt-7',
        transactionId: 'DBT-1007G',
        storeId: 'store-maria',
        customerId: 'cust-fe',
        amount: 165,
        description: 'Dishwashing liquid, toothpaste, 3 pcs shampoo sachets',
        transactionDate: daysAgoDate(0),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(0, 8, 20),
        updatedAt: daysAgoIso(0, 8, 20),
        editedCount: 0,
      },
    ],
    payments: [
      {
        id: 'pay-1',
        transactionId: 'PAY-2001A',
        receiptId: 'RCP-2026-0001',
        idempotencyKey: 'seed-pay-1',
        storeId: 'store-maria',
        customerId: 'cust-elena',
        method: 'cash',
        status: 'verified',
        balanceBefore: 320,
        amountAttempted: 200,
        amountApplied: 200,
        cashReceived: 200,
        changeGiven: 0,
        excessAmount: 0,
        balanceAfter: 120,
        notes: 'Partial cash payment at store counter.',
        transactionDate: daysAgoDate(8),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(8, 16, 10),
      },
      {
        id: 'pay-2',
        transactionId: 'PAY-2002B',
        receiptId: 'RCP-2026-0002',
        idempotencyKey: 'seed-pay-2',
        storeId: 'store-maria',
        customerId: 'cust-roberto',
        method: 'gcash',
        status: 'verified',
        balanceBefore: 450,
        amountAttempted: 300,
        amountApplied: 300,
        balanceAfter: 150,
        providerReference: 'GC-DEMO-88412093',
        providerNote: 'Simulated provider verification completed (Stage 1 demo).',
        transactionDate: daysAgoDate(5),
        recordedBy: 'GCash Demo Gateway',
        createdAt: daysAgoIso(5, 13, 35),
      },
      {
        id: 'pay-3',
        transactionId: 'PAY-2003C',
        receiptId: 'RCP-2026-0003',
        idempotencyKey: 'seed-pay-3',
        storeId: 'store-maria',
        customerId: 'cust-carlo',
        method: 'cash',
        status: 'verified',
        balanceBefore: 275,
        amountAttempted: 275,
        amountApplied: 275,
        cashReceived: 300,
        changeGiven: 25,
        excessAmount: 25,
        excessHandling: 'return_change',
        balanceAfter: 0,
        notes: 'Settled full balance in cash with ₱25 change returned.',
        transactionDate: daysAgoDate(2),
        recordedBy: 'Maria Santos',
        createdAt: daysAgoIso(2, 18, 0),
      },
      {
        id: 'pay-4',
        transactionId: 'PAY-2004D',
        receiptId: 'RCP-2026-0004',
        idempotencyKey: 'seed-pay-4',
        storeId: 'store-maria',
        customerId: 'cust-elena',
        method: 'gcash',
        status: 'pending',
        balanceBefore: 300,
        amountAttempted: 150,
        amountApplied: 0,
        balanceAfter: 300,
        providerReference: 'GC-DEMO-PEND-9102',
        providerNote: 'Waiting for provider confirmation. Not yet deducted from balance.',
        transactionDate: daysAgoDate(0),
        recordedBy: 'GCash Demo Gateway',
        createdAt: daysAgoIso(0, 11, 5),
      },
      {
        id: 'pay-5',
        transactionId: 'PAY-2005E',
        receiptId: 'RCP-2026-0005',
        idempotencyKey: 'seed-pay-5',
        storeId: 'store-maria',
        customerId: 'cust-lorna',
        method: 'gcash',
        status: 'failed',
        balanceBefore: 500,
        amountAttempted: 500,
        amountApplied: 0,
        balanceAfter: 500,
        providerReference: 'GC-DEMO-FAIL-7721',
        providerNote: 'Simulated insufficient wallet balance. Balance unchanged.',
        transactionDate: daysAgoDate(1),
        recordedBy: 'GCash Demo Gateway',
        createdAt: daysAgoIso(1, 14, 15),
      },
    ],
    auditLogs: [
      {
        id: 'aud-1',
        timestamp: daysAgoIso(30, 14, 0),
        actorId: 'usr-admin-1',
        actorName: 'Arturo Villanueva',
        actorRole: 'admin',
        storeId: 'store-maria',
        action: 'STORE_APPROVED',
        entityType: 'store',
        entityId: 'store-maria',
        summary: "Approved Maria's Sari-Sari Store (SL-1001).",
      },
      {
        id: 'aud-2',
        timestamp: daysAgoIso(10, 16, 40),
        actorId: 'usr-admin-1',
        actorName: 'Arturo Villanueva',
        actorRole: 'admin',
        storeId: 'store-nena',
        action: 'STORE_REJECTED',
        entityType: 'store',
        entityId: 'store-nena',
        summary: 'Rejected Aling Nena Variety Shop registration.',
        details: 'Incomplete store address and unreachable contact number.',
      },
      {
        id: 'aud-3',
        timestamp: daysAgoIso(4, 15, 0),
        actorId: 'usr-admin-1',
        actorName: 'Arturo Villanueva',
        actorRole: 'admin',
        storeId: 'store-ben',
        action: 'STORE_SUSPENDED',
        entityType: 'store',
        entityId: 'store-ben',
        summary: 'Suspended Kuya Ben Corner Store account.',
      },
      {
        id: 'aud-4',
        timestamp: daysAgoIso(2, 18, 0),
        actorId: 'usr-owner-maria',
        actorName: 'Maria Santos',
        actorRole: 'store_owner',
        storeId: 'store-maria',
        action: 'CASH_PAYMENT_RECORDED',
        entityType: 'payment',
        entityId: 'pay-3',
        summary: 'Recorded cash payment of ₱275.00 for Carlo Mendoza (Change ₱25.00).',
      },
    ],
    notifications: [
      {
        id: 'notif-1',
        recipientRole: 'admin',
        recipientUserId: 'usr-admin-1',
        storeId: 'store-jose',
        title: 'Pending Store Registration',
        message: 'Mang Jose Mini-Mart (Jose Mercado) is waiting for administrator review.',
        kind: 'store',
        isRead: false,
        createdAt: daysAgoIso(2, 11, 20),
      },
      {
        id: 'notif-2',
        recipientRole: 'store_owner',
        recipientUserId: 'usr-owner-maria',
        storeId: 'store-maria',
        title: 'Store Account Approved',
        message: "Maria's Sari-Sari Store is approved and ready to record customer utang and payments.",
        kind: 'store',
        isRead: true,
        createdAt: daysAgoIso(30, 14, 0),
      },
      {
        id: 'notif-3',
        recipientRole: 'store_owner',
        recipientUserId: 'usr-owner-maria',
        storeId: 'store-maria',
        customerId: 'cust-roberto',
        title: 'GCash Demo Payment Verified',
        message: 'Roberto Dela Torre paid ₱300.00 via GCash Demo Sandbox (Ref: GC-DEMO-88412093).',
        kind: 'gcash',
        isRead: false,
        createdAt: daysAgoIso(5, 13, 35),
      },
      {
        id: 'notif-4',
        recipientRole: 'customer',
        recipientUserId: 'usr-cust-elena',
        storeId: 'store-maria',
        customerId: 'cust-elena',
        title: 'New Debt Recorded',
        message: "Maria's Sari-Sari Store recorded ₱180.00 (eggs, coffee, sugar). Remaining balance: ₱300.00.",
        kind: 'debt',
        isRead: false,
        createdAt: daysAgoIso(3, 15, 25),
      },
      {
        id: 'notif-5',
        recipientRole: 'customer',
        recipientUserId: 'usr-cust-elena',
        storeId: 'store-maria',
        customerId: 'cust-elena',
        title: 'GCash Payment Pending',
        message: 'Your ₱150.00 GCash demo payment is awaiting confirmation. Your balance has not changed yet.',
        kind: 'gcash',
        isRead: false,
        createdAt: daysAgoIso(0, 11, 5),
      },
      {
        id: 'notif-6',
        recipientRole: 'customer',
        recipientUserId: 'usr-cust-roberto',
        storeId: 'store-maria',
        customerId: 'cust-roberto',
        title: 'Payment Receipt Ready',
        message: 'Receipt RCP-2026-0002 for your ₱300.00 GCash demo payment is available to view and print.',
        kind: 'payment',
        isRead: false,
        createdAt: daysAgoIso(5, 13, 36),
      },
    ],
  };
}

export async function loadDatabase(): Promise<StoreLedgerDatabase> {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoreLedgerDatabase;
      if (parsed && parsed.schemaVersion === 1 && Array.isArray(parsed.users)) {
        // Safely migrate older saved demos to include products and default utang coin limits
        const migrated: StoreLedgerDatabase = {
          ...parsed,
          stores: parsed.stores.map((s) => ({
            ...s,
            defaultUtangCoinLimit:
              typeof s.defaultUtangCoinLimit === 'number' && s.defaultUtangCoinLimit >= 0
                ? s.defaultUtangCoinLimit
                : 1000,
          })),
          products: Array.isArray(parsed.products) ? parsed.products : createDefaultProducts(),
        };
        saveDatabase(migrated);
        return migrated;
      }
    }
  } catch {
    // Corrupted localStorage falls back cleanly to fresh seed data
  }
  const seeded = await createSeedDatabase();
  saveDatabase(seeded);
  return seeded;
}

export function saveDatabase(db: StoreLedgerDatabase): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Storage quota error safely ignored in demo mode
  }
}

export function loadSession(): SessionState | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionState;
  } catch {
    return null;
  }
}

export function saveSession(session: SessionState | null): void {
  try {
    if (session) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

export async function resetDemoDatabase(): Promise<StoreLedgerDatabase> {
  const seeded = await createSeedDatabase();
  saveDatabase(seeded);
  saveSession(null);
  return seeded;
}

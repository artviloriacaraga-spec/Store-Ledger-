import type {
  CustomerBalanceSummary,
  DebtRecord,
  PaymentRecord,
} from '../types/ledger';

/**
 * Authoritative balance formula:
 * Remaining Balance = Total Debt - Total Verified Payments
 * Pending and failed payments are strictly excluded from verified payments.
 */
export function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export function computeCustomerBalance(
  customerId: string,
  debts: DebtRecord[],
  payments: PaymentRecord[]
): CustomerBalanceSummary {
  const customerDebts = debts.filter((d) => d.customerId === customerId);
  const customerPayments = payments.filter((p) => p.customerId === customerId);

  const totalDebt = roundMoney(customerDebts.reduce((sum, d) => sum + d.amount, 0));
  const verified = customerPayments.filter((p) => p.status === 'verified');
  const pending = customerPayments.filter((p) => p.status === 'pending');

  const totalCashPayments = roundMoney(
    verified.filter((p) => p.method === 'cash').reduce((sum, p) => sum + p.amountApplied, 0)
  );
  const totalGcashPayments = roundMoney(
    verified.filter((p) => p.method === 'gcash').reduce((sum, p) => sum + p.amountApplied, 0)
  );
  const totalVerifiedPayments = roundMoney(totalCashPayments + totalGcashPayments);
  const totalPendingPayments = roundMoney(
    pending.reduce((sum, p) => sum + p.amountAttempted, 0)
  );

  // Never allow silently negative debt balance from overpayments
  const remainingBalance = roundMoney(Math.max(0, totalDebt - totalVerifiedPayments));

  return {
    customerId,
    totalDebt,
    totalVerifiedPayments,
    totalCashPayments,
    totalGcashPayments,
    totalPendingPayments,
    remainingBalance,
  };
}

export function computeStoreTotals(
  storeId: string,
  debts: DebtRecord[],
  payments: PaymentRecord[]
) {
  const storeDebts = debts.filter((d) => d.storeId === storeId);
  const storePayments = payments.filter((p) => p.storeId === storeId);

  const totalDebt = roundMoney(storeDebts.reduce((sum, d) => sum + d.amount, 0));
  const verified = storePayments.filter((p) => p.status === 'verified');
  const pending = storePayments.filter((p) => p.status === 'pending');
  const failed = storePayments.filter((p) => p.status === 'failed');

  const cashCollected = roundMoney(
    verified.filter((p) => p.method === 'cash').reduce((sum, p) => sum + p.amountApplied, 0)
  );
  const gcashCollected = roundMoney(
    verified.filter((p) => p.method === 'gcash').reduce((sum, p) => sum + p.amountApplied, 0)
  );
  const totalCollected = roundMoney(cashCollected + gcashCollected);
  const outstanding = roundMoney(Math.max(0, totalDebt - totalCollected));

  return {
    totalDebt,
    totalCollected,
    cashCollected,
    gcashCollected,
    outstanding,
    pendingCount: pending.length,
    failedCount: failed.length,
    verifiedCount: verified.length,
  };
}

export interface CashCalculation {
  amountOwed: number;
  cashReceived: number;
  paymentApplied: number;
  excessAmount: number;
  changeGiven: number;
  remainingDebt: number;
  isShortfall: boolean;
  isOverpayment: boolean;
}

export function calculateCashPayment(
  outstandingDebt: number,
  amountToPayInput: number,
  cashReceivedInput: number
): CashCalculation {
  const safeOutstanding = Math.max(0, roundMoney(outstandingDebt));
  const amountOwed = Math.min(safeOutstanding, Math.max(0, roundMoney(amountToPayInput)));
  const cashReceived = Math.max(0, roundMoney(cashReceivedInput));

  // Payment applied cannot exceed outstanding debt
  const paymentApplied = roundMoney(Math.min(safeOutstanding, Math.min(amountOwed > 0 ? amountOwed : safeOutstanding, cashReceived)));
  const excessAmount = roundMoney(Math.max(0, cashReceived - safeOutstanding));
  const changeFromPartial = roundMoney(Math.max(0, cashReceived - (amountOwed > 0 ? amountOwed : safeOutstanding)));
  const changeGiven = excessAmount > 0 ? excessAmount : changeFromPartial;
  const remainingDebt = roundMoney(Math.max(0, safeOutstanding - paymentApplied));

  return {
    amountOwed: amountOwed > 0 ? amountOwed : safeOutstanding,
    cashReceived,
    paymentApplied,
    excessAmount,
    changeGiven,
    remainingDebt,
    isShortfall: cashReceived > 0 && cashReceived < amountOwed,
    isOverpayment: excessAmount > 0,
  };
}

export interface CoinLimitSummary {
  effectiveLimit: number;
  coinsUsed: number;
  coinsAvailable: number;
  percentUsed: number;
  isCustomLimit: boolean;
  isAtLimit: boolean;
}

/**
 * 1 Utang Coin = ₱1.00 of outstanding utang balance.
 * Customers use store defaultUtangCoinLimit unless a custom per-customer limit is set.
 */
export function computeCoinLimitSummary(
  remainingBalance: number,
  storeDefaultLimit: number,
  customerCustomLimit?: number
): CoinLimitSummary {
  const isCustomLimit =
    typeof customerCustomLimit === 'number' && Number.isFinite(customerCustomLimit) && customerCustomLimit >= 0;
  const effectiveLimit = Math.max(
    0,
    roundMoney(isCustomLimit ? customerCustomLimit! : storeDefaultLimit || 0)
  );
  const coinsUsed = Math.max(0, roundMoney(remainingBalance));
  const coinsAvailable = roundMoney(Math.max(0, effectiveLimit - coinsUsed));
  const percentUsed =
    effectiveLimit > 0 ? Math.min(100, Math.round((coinsUsed / effectiveLimit) * 100)) : coinsUsed > 0 ? 100 : 0;

  return {
    effectiveLimit,
    coinsUsed,
    coinsAvailable,
    percentUsed,
    isCustomLimit,
    isAtLimit: coinsAvailable <= 0 && effectiveLimit >= 0,
  };
}

export function formatCoins(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  return `${new Intl.NumberFormat('en-PH', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe)} ${safe === 1 ? 'coin' : 'coins'}`;
}

import React from 'react';
import { Printer, X, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import type { CustomerRecord, PaymentRecord, StoreRecord } from '../types/ledger';
import { formatDateTime, formatPeso } from '../utils/crypto';

interface ReceiptModalProps {
  payment: PaymentRecord;
  store: StoreRecord;
  customer: CustomerRecord;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  payment,
  store,
  customer,
  onClose,
}) => {
  const statusDisplay =
    payment.status === 'verified'
      ? { label: 'Verified Payment', color: 'text-[#15803D]', Icon: CheckCircle2 }
      : payment.status === 'pending'
      ? { label: 'Pending Confirmation', color: 'text-[#B45309]', Icon: Clock }
      : { label: 'Payment Failed', color: 'text-[#B91C1C]', Icon: AlertCircle };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F2117]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Digital Payment Receipt"
    >
      <div className="bg-white border border-[#DFE7E2] rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto print-only-area">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFE7E2] no-print">
          <h3 className="text-base font-bold text-[#0F2117]">Digital Receipt</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#4C6256] hover:bg-[#F7FAF8] hover:text-[#0F2117] transition-colors cursor-pointer"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="text-center space-y-1 pb-4 border-b border-dashed border-[#CBD5CF]">
            <div className="text-xs font-semibold text-[#15803D]">StoreLedger Digital Receipt</div>
            <h2 className="text-xl font-bold text-[#0F2117]">{store.storeName}</h2>
            <p className="text-xs text-[#4C6256]">{store.address}</p>
            <p className="text-xs text-[#4C6256] font-mono tabular-nums">{store.contactNumber}</p>
          </div>

          <div className={`flex items-center justify-center gap-2 text-sm font-semibold ${statusDisplay.color}`}>
            <statusDisplay.Icon className="w-4 h-4" />
            <span>{statusDisplay.label}</span>
          </div>

          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#4C6256]">Receipt ID</dt>
              <dd className="font-mono font-medium text-[#0F2117] tabular-nums">{payment.receiptId}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#4C6256]">Transaction ID</dt>
              <dd className="font-mono text-[#0F2117] tabular-nums">{payment.transactionId}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#4C6256]">Date & Time</dt>
              <dd className="text-[#0F2117] text-right">{formatDateTime(payment.createdAt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#4C6256]">Customer</dt>
              <dd className="font-medium text-[#0F2117] text-right">{customer.fullName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#4C6256]">Payment Method</dt>
              <dd className="font-medium text-[#0F2117]">
                {payment.method === 'gcash' ? 'GCash (Demo Sandbox)' : 'Cash Payment'}
              </dd>
            </div>
            {payment.providerReference && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#4C6256]">Provider Ref</dt>
                <dd className="font-mono text-xs text-[#0F2117] text-right tabular-nums">
                  {payment.providerReference}
                </dd>
              </div>
            )}
          </dl>

          <div className="border-t border-b border-dashed border-[#CBD5CF] py-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#4C6256]">Balance Before Payment</span>
              <span className="font-mono tabular-nums text-[#0F2117]">
                {formatPeso(payment.balanceBefore)}
              </span>
            </div>
            {payment.method === 'cash' && typeof payment.cashReceived === 'number' && (
              <div className="flex justify-between">
                <span className="text-[#4C6256]">Cash Received</span>
                <span className="font-mono tabular-nums text-[#0F2117]">
                  {formatPeso(payment.cashReceived)}
                </span>
              </div>
            )}
            <div className="flex justify-between font-semibold text-[#0F2117]">
              <span>Applied to Debt</span>
              <span className="font-mono tabular-nums text-[#15803D]">
                {formatPeso(payment.amountApplied)}
              </span>
            </div>
            {payment.method === 'cash' && (payment.changeGiven ?? 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-[#4C6256]">
                  {payment.excessHandling === 'store_credit'
                    ? 'Added to Store Credit'
                    : 'Change Returned'}
                </span>
                <span className="font-mono tabular-nums text-[#0F2117]">
                  {formatPeso(payment.changeGiven ?? 0)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#DFE7E2] text-base font-bold text-[#0F2117]">
              <span>Remaining Debt</span>
              <span className="font-mono tabular-nums">{formatPeso(payment.balanceAfter)}</span>
            </div>
          </div>

          {payment.method === 'gcash' && (
            <p className="text-xs text-[#4C6256] bg-[#F7FAF8] border border-[#DFE7E2] rounded-lg p-3 leading-relaxed">
              Stage 1 Demo Notice: GCash verification shown here is simulated. Real online payments require an authorized merchant gateway integration (Stage 4).
            </p>
          )}
          {payment.notes && (
            <p className="text-xs text-[#4C6256]">Note: {payment.notes}</p>
          )}

          <p className="text-center text-xs text-[#4C6256]">
            Recorded by {payment.recordedBy} · Thank you for supporting local stores.
          </p>
        </div>

        <div className="flex items-center gap-3 px-6 py-4 border-t border-[#DFE7E2] bg-[#F7FAF8] rounded-b-2xl no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print Receipt
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-lg hover:bg-[#EFFAF3] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

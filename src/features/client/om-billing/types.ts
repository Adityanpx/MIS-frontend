/* ------------------------------------------------------------------ Bill */
export interface OmBill {
  id: string;
  plantId: string;
  serviceMonth: string;
  submissionDate: string;
  dueDate: string;
  fixedCharge: number;
  variableCharge: number;
  beforeGst: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  penaltyDeduction: number;
  sdDeduction: number;
  withholdDeduction: number;
  withholdReleased: number;
  statutoryDeduction: number;
  otherDeduction: number;
  certifiedAmount: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/* ------------------------------------------------------------------ Payment */
export interface OmPayment {
  id: string;
  plantId: string;
  paymentDate: string;
  amount: number;
  reference: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/* ------------------------------------------------------------------ Summary */
export interface OmSummary {
  selectedPeriod: {
    openingBalance: number;
    billed: number;
    received: number;
    closingBalance: number;
  };
  upToDate: {
    totalBilled: number;
    totalPenalty: number;
    totalReceived: number;
    balanceBeforeRefundable: number;
    sdHeld: number;
    withholdHeld: number;
    balanceIncludingRefundable: number;
  };
  aging: {
    due: number;
    notDue: number;
    notSubmitted: number;
    overdue_0_90: number;
    overdue_91_180: number;
    overdue_181_270: number;
    overdue_271_365: number;
    overdue_beyond_365: number;
  };
  plantBreakdown: Array<{
    plantId: string;
    plantName: string;
    plantCode: string;
    totalBilled: number;
    totalReceived: number;
    balance: number;
    due: number;
    overdue: number;
  }>;
}

/* ------------------------------------------------------------------ Ledger */
export interface OmLedgerRow {
  type: 'bill' | 'payment';
  date: string;
  description: string;
  billed: number | null;
  received: number | null;
  balance: number;
  plantName: string;
}

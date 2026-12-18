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

/* ------------------------------------------------------------------ Summary (the two cards + 8 aging blocks) */
export interface OmAging {
  due: number;
  notDue: number;
  notSubmitted: number;
  overdue_0_90: number;
  overdue_91_180: number;
  overdue_181_270: number;
  overdue_271_365: number;
  overdue_beyond_365: number;
}

export interface OmSummary {
  /** The date aging is measured at: the period end. */
  asOf: string;
  from: string | null;
  /** Distinct GST rates of the bills counted, in percent, e.g. [18]. */
  gstRates: number[];
  selectedPeriod: {
    totalBilled: number;
    gstAmount: number;
    certified: number;
    afterDeduction: number;
    received: number;
    openingBalance: number;
    closingBalance: number;
    billCount: number;
    receiptCount: number;
  };
  upToDate: {
    from: string | null;
    totalBilled: number;
    gstAmount: number;
    received: number;
    afterDeduction: number;
    balanceBeforeRefundable: number;
    sdHeld: number;
    withholdHeld: number;
    balanceIncludingRefundable: number;
    billCount: number;
    receiptCount: number;
  };
  aging: OmAging;
}

/* ------------------------------------------------------------------ Plant-wise detail (the popups) */
export type OmBillFields = Omit<OmBill, 'createdAt' | 'updatedAt'>;
export type OmPaymentFields = Omit<OmPayment, 'createdAt' | 'updatedAt'>;

export interface OmDetailLedgerRow {
  kind: 'bill' | 'payment';
  id: string;
  date: string;
  description: string;
  billed: number | null;
  received: number | null;
  balance: number;
}

export interface OmDetailBill extends OmBillFields {
  beforeGst: number;
  serviceFrom: string;
  serviceTo: string;
  serial: number;
  trackerBalance: number;
}

export interface OmDetailPayment extends OmPaymentFields {
  serial: number;
  trackerBalance: number;
}

export interface OmOutstandingRow {
  billId: string;
  serial: number;
  serviceMonth: string;
  submissionDate: string;
  dueDate: string;
  certifiedAmount: number;
  outstanding: number;
  /** Days past the due date at the period end; negative = not yet due. */
  daysOverdue: number;
}

export interface OmUnbilledRow {
  month: string;
  from: string;
  to: string;
  beforeGst: number;
  gstAmount: number;
  total: number;
}

export interface OmPlantDetail {
  plantId: string;
  plantName: string;
  plantCode: string;
  plantType: string;
  capacityMld: number;
  ledger: OmDetailLedgerRow[];
  bills: OmDetailBill[];
  payments: OmDetailPayment[];
  outstanding: OmOutstandingRow[];
  unbilled: OmUnbilledRow[];
  billTotals: {
    fixedCharge: number;
    variableCharge: number;
    beforeGst: number;
    gstAmount: number;
    totalAmount: number;
    sdDeduction: number;
    penaltyDeduction: number;
    withholdDeduction: number;
    withholdReleased: number;
    statutoryDeduction: number;
    otherDeduction: number;
    certifiedAmount: number;
    balance: number;
  };
  paymentTotals: { amount: number; balance: number };
}

export interface OmDetail {
  asOf: string;
  from: string | null;
  plants: OmPlantDetail[];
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

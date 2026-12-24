/* ------------------------------------------------------------------ Bill */
export type OmCategory = 'O&M' | 'PV' | 'SD-CLAIM';
export const OM_CATEGORIES: OmCategory[] = ['O&M', 'PV', 'SD-CLAIM'];

export interface OmBill {
  id: string;
  plantId: string;
  category: OmCategory;
  /** YYYY-MM of serviceFrom. */
  serviceMonth: string;
  serviceFrom: string;
  serviceTo: string;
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
  /** Net payable the client did not certify. */
  shortCertified: number;
  certifiedAmount: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/* ------------------------------------------------------------------ Payment */
export interface OmPayment {
  id: string;
  plantId: string;
  category: OmCategory;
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
    netPayable: number;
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
    netPayable: number;
    balanceBeforeRefundable: number;
    refundableHeld: number;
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

/** One row of the ACCOUNT LEDGER worksheet. Bill-only fields are null on payment rows. */
export interface OmLedgerSheetRow {
  id: string;
  kind: 'bill' | 'payment';
  /** Submission date (bill) or payment date (payment): what the period filter looks at. */
  date: string;
  entry: 'Billing' | 'Payment';
  category: OmCategory;
  submission: string | null;
  month: string | null;
  from: string | null;
  to: string | null;
  fixed: number | null;
  variable: number | null;
  before: number | null;
  rate: number | null;
  gst: number | null;
  afterGst: number | null;
  statutory: number | null;
  sd: number | null;
  penalty: number | null;
  withhold: number | null;
  deductions: number | null;
  released: number | null;
  net: number | null;
  certified: number | null;
  short: number | null;
  paid: number | null;
  paymentDate: string | null;
  /** Running figures after this row. */
  balance: number;
  retention: number;
  hold: number;
  after: number;
}

export interface OmBillingRegisterRow {
  id: string;
  date: string;
  entry: 'Billing';
  category: OmCategory;
  submission: string;
  month: string;
  from: string;
  to: string;
  fixed: number;
  variable: number;
  before: number;
  rate: number;
  gst: number;
  afterGst: number;
  balance: number;
}

export interface OmPaymentRegisterRow {
  id: string;
  date: string;
  entry: 'Payment';
  paymentDate: string;
  paid: number;
  total: number;
}

export interface OmDetailBill extends OmBillFields {
  serial: number;
  netPayable: number;
}

export interface OmDetailPayment extends OmPaymentFields {
  serial: number;
}

export interface OmOutstandingRow {
  billId: string;
  serial: number;
  serviceMonth: string;
  submissionDate: string;
  dueDate: string;
  certifiedAmount: number | null;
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
  totals: { period: OmSummary['selectedPeriod'] };
  /** Everything up to the period end, oldest first; the screen hides rows before the period start. */
  ledger: OmLedgerSheetRow[];
  billingRegister: OmBillingRegisterRow[];
  paymentRegister: OmPaymentRegisterRow[];
  bills: OmDetailBill[];
  payments: OmDetailPayment[];
  outstanding: OmOutstandingRow[];
  unbilled: OmUnbilledRow[];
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

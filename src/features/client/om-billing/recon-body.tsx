'use client';

import { cn } from '@/lib/utils';
import { billDate, monthName, percentOf, rupee } from './money';
import type { OmDetail, OmLedgerSheetRow, OmPlantDetail } from './types';

/* The card tiles that open a reconciliation: the numbers on the two big cards, each explained entry by entry. */

export type ReconKey =
  | 'p-billed'
  | 'p-gst'
  | 'p-certified'
  | 'p-debits'
  | 'p-credits'
  | 'p-opening'
  | 'p-closing'
  | 'billed'
  | 'gst'
  | 'credits'
  | 'debits'
  | 'before'
  | 'retention'
  | 'hold'
  | 'balance';

type View = 'billed' | 'gst' | 'certified' | 'debits' | 'credits' | 'before' | 'retention' | 'hold' | 'balance';

export const RECON_DEFS: Record<ReconKey, { label: string; formula: string }> = {
  billed: { label: 'Total Bill Amount Including GST', formula: 'Sum of bill amounts including GST' },
  gst: { label: 'GST Amount', formula: 'Sum of GST amounts on bills' },
  credits: { label: 'Total Payment Received From Client', formula: 'Sum of client payments received' },
  debits: {
    label: 'Net Payable Amount After Total Deductions',
    formula: 'Bill amount including GST − total deductions + withhold released',
  },
  before: { label: 'Balance Amount Without Refundable', formula: 'Net payable amounts − client payments' },
  retention: {
    label: 'Total Refundable Amount Pending With Client',
    formula: 'Sum of SD/Retain Deduction Amounts',
  },
  hold: {
    label: 'Total Refundable Hold Amount Pending With Client',
    formula: 'Withhold deductions − withhold releases',
  },
  balance: {
    label: 'Total Balance Amount With Total Refundable Amount',
    formula: 'Balance without refundable + refundable retention + refundable hold',
  },
  'p-billed': { label: 'Total Bill Amount Including GST', formula: 'Selected-period sum of bill amounts including GST' },
  'p-gst': { label: 'GST Amount', formula: 'Selected-period sum of GST amounts on bills' },
  'p-credits': { label: 'Total Payment Received From Client', formula: 'Selected-period sum of client payments received' },
  'p-debits': {
    label: 'Net Payable Amount After Total Deductions',
    formula: 'Selected-period bill amount including GST − total deductions + withhold released',
  },
  'p-certified': { label: 'Certified Amount', formula: 'Selected-period sum of client certified amounts' },
  'p-opening': {
    label: 'Opening Balance at Period Start',
    formula: 'Net payable amounts − payments before the selected period',
  },
  'p-closing': {
    label: 'Balance at Period End',
    formula: 'Opening balance + selected-period net payable amounts − selected-period payments',
  },
};

const VIEW_OF: Record<ReconKey, View> = {
  billed: 'billed',
  gst: 'gst',
  credits: 'credits',
  debits: 'debits',
  before: 'before',
  retention: 'retention',
  hold: 'hold',
  balance: 'balance',
  'p-billed': 'billed',
  'p-gst': 'gst',
  'p-credits': 'credits',
  'p-debits': 'debits',
  'p-certified': 'certified',
  'p-opening': 'before',
  'p-closing': 'before',
};

/* ------------------------------------------------------------------ rows */

interface RRow {
  date: string;
  ref: string;
  type: 'Bill' | 'Payment' | 'Opening';
  before: number;
  rate: number;
  gst: number;
  billed: number;
  stat: number;
  sd: number;
  penalty: number;
  withhold: number;
  released: number;
  other: number;
  deductions: number;
  net: number;
  certified: number;
  paid: number;
  holdNet: number;
}

const n = (v: number | null | undefined) => v ?? 0;

function toRow(l: OmLedgerSheetRow, p: OmPlantDetail, multi: boolean): RRow {
  const prefix = multi ? `${p.plantCode} · ` : '';
  if (l.kind === 'bill') {
    const bill = p.bills.find((b) => b.id === l.id);
    const deductions = n(l.deductions);
    return {
      date: l.date,
      ref: `${prefix}${l.month ? monthName(l.month.slice(0, 7)) : 'Bill'}${bill ? ` · Bill ${bill.serial}` : ''}`,
      type: 'Bill',
      before: n(l.before),
      rate: n(l.rate),
      gst: n(l.gst),
      billed: n(l.afterGst),
      stat: n(l.statutory),
      sd: n(l.sd),
      penalty: n(l.penalty),
      withhold: n(l.withhold),
      released: n(l.released),
      other: deductions - n(l.statutory) - n(l.sd) - n(l.penalty) - n(l.withhold),
      deductions,
      net: n(l.net),
      certified: n(l.certified),
      paid: 0,
      holdNet: n(l.withhold) - n(l.released),
    };
  }
  const pay = p.payments.find((x) => x.id === l.id);
  return {
    date: l.date,
    ref: `${prefix}${pay?.reference?.trim() || 'Client payment'}`,
    type: 'Payment',
    before: 0,
    rate: 0,
    gst: 0,
    billed: 0,
    stat: 0,
    sd: 0,
    penalty: 0,
    withhold: 0,
    released: 0,
    other: 0,
    deductions: 0,
    net: 0,
    certified: 0,
    paid: n(l.paid),
    holdNet: 0,
  };
}

const contributionOf = (view: View, r: RRow): number => {
  switch (view) {
    case 'billed':
      return r.billed;
    case 'gst':
      return r.gst;
    case 'credits':
      return r.paid;
    case 'debits':
      return r.net;
    case 'certified':
      return r.certified;
    case 'retention':
      return r.sd;
    case 'hold':
      return r.holdNet;
    case 'before':
      return r.net - r.paid;
    case 'balance':
      return r.net - r.paid + r.sd + r.holdNet;
  }
};

/* ------------------------------------------------------------------ columns */

interface RCol {
  label: string;
  get: (r: RRow) => number;
  rate?: boolean;
}
const money = (label: string, get: (r: RRow) => number): RCol => ({ label, get });

const COLS: Record<View, RCol[]> = {
  billed: [money('Before GST', (r) => r.before), money('GST Amount', (r) => r.gst), money('Bill Including GST', (r) => r.billed)],
  gst: [money('Taxable Amount', (r) => r.before), { label: 'GST Rate', get: (r) => r.rate, rate: true }, money('GST Amount', (r) => r.gst)],
  certified: [money('Net Payable', (r) => r.net), money('Certified Amount', (r) => r.certified)],
  credits: [money('Payment Received', (r) => r.paid)],
  debits: [
    money('Bill Including GST', (r) => r.billed),
    money('Statutory Deduction', (r) => r.stat),
    money('SD Deduction', (r) => r.sd),
    money('Penalty', (r) => r.penalty),
    money('Withhold', (r) => r.withhold),
    money('Released', (r) => r.released),
    money('Other Deductions', (r) => r.other),
    money('Total Deductions', (r) => r.deductions),
    money('Net Payable', (r) => r.net),
  ],
  retention: [money('SD/Retain Deduction', (r) => r.sd)],
  hold: [money('Withhold Deduction', (r) => r.withhold), money('Released', (r) => r.released), money('Net Hold', (r) => r.holdNet)],
  before: [money('Net Payable', (r) => r.net), money('Payment Received', (r) => r.paid)],
  balance: [
    money('Net Payable', (r) => r.net),
    money('Payment Received', (r) => r.paid),
    money('Refundable Retention', (r) => r.sd),
    money('Refundable Hold', (r) => r.holdNet),
  ],
};

/* ------------------------------------------------------------------ component */

const TH = 'bg-brand-50 text-ink-500 sticky top-0 z-[1] whitespace-nowrap px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide';
const TD = 'text-ink-700 whitespace-nowrap px-3 py-2 text-xs';

export function reconCounts(data: OmDetail, key: ReconKey, from: string | null) {
  const rows = buildRows(data, key, from);
  return { bills: rows.filter((r) => r.type === 'Bill').length, payments: rows.filter((r) => r.type === 'Payment').length };
}

function buildRows(data: OmDetail, key: ReconKey, from: string | null): RRow[] {
  const view = VIEW_OF[key];
  const period = key.startsWith('p-');
  const multi = data.plants.length > 1;
  const all = data.plants
    .flatMap((p) => p.ledger.filter((l) => l.date <= data.asOf).map((l) => toRow(l, p, multi)))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.type === b.type ? 0 : a.type === 'Bill' ? -1 : 1));

  let rows: RRow[];
  if (key === 'p-opening') rows = from ? all.filter((r) => r.date < from) : [];
  else if (period) rows = from ? all.filter((r) => r.date >= from) : all;
  else rows = all;

  if (['billed', 'gst', 'debits', 'certified'].includes(view)) rows = rows.filter((r) => r.type === 'Bill');
  else if (view === 'credits') rows = rows.filter((r) => r.type === 'Payment');
  else if (view === 'retention') rows = rows.filter((r) => r.type === 'Bill' && r.sd !== 0);
  else if (view === 'hold') rows = rows.filter((r) => r.type === 'Bill' && (r.withhold !== 0 || r.released !== 0));
  return rows;
}

export function ReconBody({
  data,
  recon,
  amount,
}: {
  data: OmDetail;
  recon: ReconKey;
  /** The number on the card, to tie the entries back to. */
  amount: number;
}) {
  const def = RECON_DEFS[recon];
  const view = VIEW_OF[recon];
  const from = data.from;
  const rows = buildRows(data, recon, from);
  const cols = COLS[view];

  /** Contribution and running total per row. "Balance at period end" starts from the balance brought forward. */
  let running = 0;
  const lines: Array<{ row: RRow; contribution: number; running: number }> = [];
  if (recon === 'p-closing') {
    const opening = data.plants
      .flatMap((p) => p.ledger.filter((l) => from && l.date < from).map((l) => toRow(l, p, false)))
      .reduce((s, r) => s + r.net - r.paid, 0);
    running = opening;
    lines.push({
      row: { ...EMPTY, date: from ?? '', ref: 'Balance brought forward', type: 'Opening' },
      contribution: opening,
      running,
    });
  }
  for (const r of rows) {
    const c = contributionOf(view, r);
    running += c;
    lines.push({ row: r, contribution: c, running });
  }
  const reconciled = running;
  const diff = amount - reconciled;
  const cell = (r: RRow, c: RCol) => (r.type === 'Opening' ? '—' : c.rate ? `${percentOf(c.get(r))}%` : rupee(c.get(r)));

  return (
    <section className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="Card Amount" value={rupee(amount)} />
        <Tile label="Reconciled Total" value={rupee(reconciled)} />
        <Tile label="Difference" value={rupee(Math.abs(diff) < 0.005 ? 0 : diff)} />
      </div>
      <p className="text-ink-500 text-xs">
        <b className="text-ink-700">Calculation</b> · {def.formula}
      </p>
      <div className="border-line scrollbar-thin overflow-x-auto rounded-xl border">
        <table className="w-full border-separate border-spacing-0" style={{ minWidth: 560 + cols.length * 130 }}>
          <thead>
            <tr>
              <th className={cn(TH, 'text-left')}>Date</th>
              <th className={cn(TH, 'text-left')}>Reference</th>
              <th className={cn(TH, 'text-left')}>Entry Type</th>
              {cols.map((c) => (
                <th key={c.label} className={cn(TH, 'text-right')}>
                  {c.label}
                </th>
              ))}
              <th className={cn(TH, 'text-right')}>Contribution</th>
              <th className={cn(TH, 'text-right')}>Running Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && (
              <tr>
                <td colSpan={cols.length + 5} className={cn(TD, 'text-ink-400 py-6 text-center')}>
                  No contributing entries through this date.
                </td>
              </tr>
            )}
            {lines.map((l, i) => (
              <tr key={i} className="border-line even:bg-canvas hover:bg-brand-50 border-b border-dashed last:border-b-0">
                <td className={TD}>{billDate(l.row.date)}</td>
                <td className={TD}>{l.row.ref}</td>
                <td className={TD}>{l.row.type}</td>
                {cols.map((c) => (
                  <td key={c.label} className={cn(TD, 'tabular text-right')}>
                    {cell(l.row, c)}
                  </td>
                ))}
                <td className={cn(TD, 'tabular text-right')}>{rupee(l.contribution)}</td>
                <td className={cn(TD, 'tabular bg-brand-50 text-brand-700 text-right font-semibold')}>{rupee(l.running)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={cols.length + 3} className="bg-brand-50 text-ink-900 px-3 py-2.5 text-left text-xs font-semibold">
                Reconciled Total
              </th>
              <th className="bg-brand-50 text-ink-900 tabular px-3 py-2.5 text-right text-xs font-semibold">{rupee(reconciled)}</th>
              <th className="bg-brand-50 text-ink-900 tabular px-3 py-2.5 text-right text-xs font-semibold">{rupee(reconciled)}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

const EMPTY: RRow = {
  date: '',
  ref: '',
  type: 'Opening',
  before: 0,
  rate: 0,
  gst: 0,
  billed: 0,
  stat: 0,
  sd: 0,
  penalty: 0,
  withhold: 0,
  released: 0,
  other: 0,
  deductions: 0,
  net: 0,
  certified: 0,
  paid: 0,
  holdNet: 0,
};

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-brand-100 bg-brand-50/50 rounded-xl border p-3.5">
      <span className="text-ink-500 block text-xs font-medium">{label}</span>
      <b className="text-brand-700 tabular mt-1 block text-lg font-semibold">{value}</b>
    </div>
  );
}

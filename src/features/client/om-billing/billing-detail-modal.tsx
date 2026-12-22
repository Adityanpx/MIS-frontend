'use client';

import * as D from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Download, Factory, FileDown, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRef, type ReactNode } from 'react';
import { EASE_OUT } from '@/components/motion/primitives';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BillForm } from './bill-form';
import { useCreateOmBill, useCreateOmPayment, useOmDetail, usePatchOmBill, usePatchOmPayment } from './hooks';
import { billDate, billMonth, monthName, percentOf, rupee } from './money';
import { PaymentForm } from './payment-form';
import type { OmBillFields, OmDetail, OmPaymentFields, OmPlantDetail } from './types';

/* ------------------------------------------------------------------ modes */

export type AgingBucket =
  | 'due'
  | 'notDue'
  | 'notSubmitted'
  | 'overdue_0_90'
  | 'overdue_91_180'
  | 'overdue_181_270'
  | 'overdue_271_365'
  | 'overdue_beyond_365';

/** 'period' = only the selected reporting period (with an opening-balance row); 'upto' = everything up to the end date. */
export type LedgerScope = 'period' | 'upto';

/** What the popup shows: a plant-wise ledger, one aging block, or the bill / payment entry form. */
export type DetailMode =
  | { kind: 'ledger'; scope: LedgerScope }
  | { kind: 'aging'; bucket: AgingBucket }
  | { kind: 'bill'; bill: OmBillFields | null }
  | { kind: 'payment'; payment: OmPaymentFields | null }
  | null;

export const BUCKET_LABELS: Record<AgingBucket, string> = {
  due: 'Total Due Payment Value',
  notDue: 'Total Not Due Payments Value',
  notSubmitted: 'Total Bill Not Submitted Value',
  overdue_0_90: 'Overdue Value 0 to 90 Days',
  overdue_91_180: 'Overdue Value 91 to 180 Days',
  overdue_181_270: 'Overdue Value 181 to 270 Days',
  overdue_271_365: 'Overdue Value 271 to 365 Days',
  overdue_beyond_365: 'Overdue Value beyond 365 Days',
};

/** Which bills (by days past the due date at the period end) belong to each block. */
const IN_BUCKET: Record<AgingBucket, (days: number) => boolean> = {
  due: (d) => d >= 0,
  notDue: (d) => d < 0,
  notSubmitted: () => false,
  overdue_0_90: (d) => d >= 0 && d <= 90,
  overdue_91_180: (d) => d >= 91 && d <= 180,
  overdue_181_270: (d) => d >= 181 && d <= 270,
  overdue_271_365: (d) => d >= 271 && d <= 365,
  overdue_beyond_365: (d) => d >= 366,
};

/* ------------------------------------------------------------------ table pieces */

const TH =
  'bg-brand-50 text-ink-500 sticky top-0 z-[1] whitespace-nowrap px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide';
const TD = 'text-ink-700 whitespace-nowrap px-3 py-2 text-xs';
const ROW = 'border-line even:bg-canvas hover:bg-brand-50 border-b border-dashed last:border-b-0';

function Th({ children, right }: { children?: ReactNode; right?: boolean }) {
  return <th className={cn(TH, right ? 'text-right' : 'text-left')}>{children}</th>;
}
function Td({
  children,
  right,
  className,
  colSpan,
}: {
  children?: ReactNode;
  right?: boolean;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td colSpan={colSpan} className={cn(TD, right && 'tabular text-right', className)}>
      {children}
    </td>
  );
}

function TableBox({ children }: { children: ReactNode }) {
  return (
    <div className="border-line scrollbar-thin overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[680px] border-separate border-spacing-0">{children}</table>
    </div>
  );
}

function Total({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th className={cn('bg-brand-50 text-ink-900 px-3 py-2.5 text-xs font-semibold whitespace-nowrap', className)}>
      {children}
    </th>
  );
}

function PlantSection({ plant, children }: { plant: OmPlantDetail; children: ReactNode }) {
  return (
    <section className="border-line bg-surface rounded-2xl border p-4">
      <h3 className="text-ink-900 mb-3 text-base font-semibold">
        {plant.plantCode} · {fmtNum(plant.capacityMld)} MLD
      </h3>
      {children}
    </section>
  );
}

const EditButton = ({ onClick }: { onClick: () => void }) => (
  <Button variant="secondary" size="sm" data-no-export onClick={onClick}>
    Edit
  </Button>
);

/* ------------------------------------------------------------------ ledger popup: the client's three worksheets */

type Kind = 'entry' | 'text' | 'date' | 'month' | 'money' | 'rate' | 'balance' | 'spacer';
interface Col {
  label: string;
  key: string;
  kind: Kind;
}
const col = (label: string, key: string, kind: Kind): Col => ({ label, key, kind });
const SPACER: Col = col('', 'spacer', 'spacer');

// Headings are the client's own, typos included ("Befor", "Penaly", "Withold", "Relesed").
const LEDGER_COLS: Col[] = [
  col('Entry Type', 'entry', 'entry'),
  col('Bill Category', 'category', 'text'),
  col('Bill Submission Date', 'submission', 'date'),
  col('Bill Month', 'month', 'month'),
  col('Bill From Date', 'from', 'date'),
  col('Bill Up To Date', 'to', 'date'),
  col('Bill Fixed Amount', 'fixed', 'money'),
  col('Bill Variable Amount', 'variable', 'money'),
  col('Bill Amount Befor GST', 'before', 'money'),
  col('Bill GST %', 'rate', 'rate'),
  col('Bill GST Amount', 'gst', 'money'),
  col('Bill Amount After GST', 'afterGst', 'money'),
  col('Statutory Deduction Amount', 'statutory', 'money'),
  col('SD/Retain Deduction Amount', 'sd', 'money'),
  col('Penaly Deduction Amount', 'penalty', 'money'),
  col('Withold Deduction Amount', 'withhold', 'money'),
  col('Total Deduction Amount', 'deductions', 'money'),
  col('Withold Relesed Amount', 'released', 'money'),
  col('Net Payable Amount', 'net', 'money'),
  col('Client Certified Amount', 'certified', 'money'),
  col('Short Certified Amount', 'short', 'money'),
  col('Client Paid Amount', 'paid', 'money'),
  col('Client Payment Date', 'paymentDate', 'date'),
  col('Balance Before Refundable', 'balance', 'balance'),
  SPACER,
  col('SD/Retain Refundable Amount', 'retention', 'balance'),
  col('Withold Refundable Amount', 'hold', 'balance'),
  col('Balance After Refundable', 'after', 'balance'),
];

const BILLING_COLS: Col[] = [
  col('Entry Type', 'entry', 'entry'),
  col('Bill Category', 'category', 'text'),
  col('Bill Submission Date', 'submission', 'date'),
  col('Bill Month', 'month', 'month'),
  col('Bill From Date', 'from', 'date'),
  col('Bill Up To Date', 'to', 'date'),
  col('Bill Fixed Amount', 'fixed', 'money'),
  col('Bill Variable Amount', 'variable', 'money'),
  col('Bill Amount Befor GST', 'before', 'money'),
  col('Bill GST %', 'rate', 'rate'),
  col('Bill GST Amount', 'gst', 'money'),
  col('Bill Amount After GST', 'afterGst', 'money'),
  col('Balance Before Refundable', 'balance', 'balance'),
];

const PAYMENT_COLS: Col[] = [
  col('Entry Type', 'entry', 'entry'),
  col('Client Payment Date', 'paymentDate', 'date'),
  col('Client Paid Amount', 'paid', 'money'),
  col('Total Paid Amount', 'total', 'balance'),
];

function cellText(kind: Kind, v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  switch (kind) {
    case 'date':
      return billDate(String(v));
    case 'month':
      return billMonth(String(v));
    case 'money':
    case 'balance':
      return rupee(Number(v));
    case 'rate':
      return `${percentOf(Number(v))}%`;
    default:
      return String(v);
  }
}

const BALANCE_TD = 'bg-brand-50 text-brand-700 font-semibold';

/** One worksheet: the client's columns, an opening-balance row, the entries, left/right scroll arrows. */
function Sheet<R extends { id: string; entry: string }>({
  title,
  cols,
  rows,
  opening,
  openingDate,
  onEdit,
}: {
  title: string;
  cols: Col[];
  rows: R[];
  /** Amounts shown in the Opening Balance row, by column key. */
  opening: Record<string, number>;
  /** Period start, shown beside "Opening Balance" in period view. */
  openingDate: string | null;
  onEdit: (row: R) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (dir: -1 | 1) =>
    scroller.current?.scrollBy({ left: dir * Math.max(240, scroller.current.clientWidth * 0.75), behavior: 'smooth' });
  return (
    <section className="border-line bg-surface rounded-2xl border p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-ink-900 text-sm font-bold tracking-wide uppercase">{title}</h3>
        <div className="text-ink-500 flex items-center gap-2 text-xs" data-no-export>
          <span>{cols.length} worksheet columns</span>
          <Button variant="secondary" size="sm" aria-label={`Scroll ${title} left`} onClick={() => scroll(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="secondary" size="sm" aria-label={`Scroll ${title} right`} onClick={() => scroll(1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div
        ref={scroller}
        tabIndex={0}
        role="region"
        aria-label={`${title} columns, scroll horizontally`}
        className="border-line scrollbar-thin overflow-x-auto rounded-xl border"
      >
        <table className="w-max min-w-full border-separate border-spacing-0">
          <thead>
            <tr>
              {cols.map((c, i) =>
                c.kind === 'spacer' ? (
                  <th key={`${c.key}-${i}`} className="bg-canvas w-4 min-w-4 p-0" aria-hidden />
                ) : (
                  <Th key={c.key}>{c.label}</Th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-brand-50/60">
              <th scope="row" className="text-ink-700 px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap">
                Opening Balance
                {openingDate && <small className="text-ink-500 ml-1 font-normal">· {billDate(openingDate)}</small>}
              </th>
              {cols.slice(1).map((c, i) =>
                c.kind === 'spacer' ? (
                  <td key={`${c.key}-${i}`} className="bg-canvas w-4 min-w-4 p-0" />
                ) : (
                  <Td key={c.key} right className={cn(c.key in opening && BALANCE_TD)}>
                    {c.key in opening ? rupee(opening[c.key]) : ''}
                  </Td>
                ),
              )}
            </tr>
            {rows.length === 0 && (
              <tr>
                <Td colSpan={cols.length} className="text-ink-400 py-6 text-center">
                  No entries in this period.
                </Td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className={ROW}>
                {cols.map((c, i) => {
                  if (c.kind === 'spacer') return <td key={`${c.key}-${i}`} className="bg-canvas w-4 min-w-4 p-0" />;
                  const v = (r as unknown as Record<string, unknown>)[c.key];
                  if (c.kind === 'entry')
                    return (
                      <Td key={c.key}>
                        <Button variant="secondary" size="sm" title={`Edit ${r.entry}`} onClick={() => onEdit(r)}>
                          {r.entry}
                        </Button>
                      </Td>
                    );
                  const numeric = c.kind === 'money' || c.kind === 'balance' || c.kind === 'rate';
                  return (
                    <Td key={c.key} right={numeric} className={cn(c.kind === 'balance' && BALANCE_TD)}>
                      {cellText(c.kind, v)}
                    </Td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PeriodTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="border-line bg-surface rounded-xl border p-4">
      <span className="text-ink-500 block text-xs font-medium">{label}</span>
      <b className="text-ink-900 tabular mt-1 block text-lg font-semibold">{rupee(value)}</b>
    </div>
  );
}

function LedgerBody({
  data,
  scope,
  onMode,
}: {
  data: OmDetail;
  scope: LedgerScope;
  onMode: (m: DetailMode) => void;
}) {
  const from = scope === 'period' ? data.from : null;
  const inPeriod = <R extends { date: string }>(rows: R[]) => (from ? rows.filter((r) => r.date >= from) : rows);
  /** The last row before the period start carries the running figures at the start of the period. */
  const before = <R extends { date: string }>(rows: R[]): R | undefined =>
    from ? [...rows].reverse().find((r) => r.date < from) : undefined;

  return (
    <div className="space-y-4">
      {data.plants.map((p) => {
        const l = before(p.ledger);
        const b = before(p.billingRegister);
        const y = before(p.paymentRegister);
        const editBill = (id: string) => {
          const bill = p.bills.find((x) => x.id === id);
          if (bill) onMode({ kind: 'bill', bill });
        };
        const editPayment = (id: string) => {
          const payment = p.payments.find((x) => x.id === id);
          if (payment) onMode({ kind: 'payment', payment });
        };
        return (
          <PlantSection key={p.plantId} plant={p}>
            {scope === 'period' && (
              <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <PeriodTile label="Opening Balance" value={p.totals.period.openingBalance} />
                <PeriodTile label="Bill Amount After GST" value={p.totals.period.totalBilled} />
                <PeriodTile label="Client Paid Amount" value={p.totals.period.received} />
                <PeriodTile label="Closing Balance Before Refundable" value={p.totals.period.closingBalance} />
              </div>
            )}
            <div className="space-y-4">
              <Sheet
                title="Account Ledger"
                cols={LEDGER_COLS}
                rows={inPeriod(p.ledger)}
                opening={{
                  balance: l?.balance ?? 0,
                  retention: l?.retention ?? 0,
                  hold: l?.hold ?? 0,
                  after: l?.after ?? 0,
                }}
                openingDate={from}
                onEdit={(r) => (r.kind === 'bill' ? editBill(r.id) : editPayment(r.id))}
              />
              <Sheet
                title="Billing Register"
                cols={BILLING_COLS}
                rows={inPeriod(p.billingRegister)}
                opening={{ balance: b?.balance ?? 0 }}
                openingDate={from}
                onEdit={(r) => editBill(r.id)}
              />
              <Sheet
                title="Payments Register"
                cols={PAYMENT_COLS}
                rows={inPeriod(p.paymentRegister)}
                opening={{ total: y?.total ?? 0 }}
                openingDate={from}
                onEdit={(r) => editPayment(r.id)}
              />
            </div>
          </PlantSection>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ aging popup */

function AgingBody({
  data,
  bucket,
  onMode,
}: {
  data: OmDetail;
  bucket: AgingBucket;
  onMode: (m: DetailMode) => void;
}) {
  return (
    <div className="space-y-4">
      {data.plants.map((p) => (
        <PlantSection key={p.plantId} plant={p}>
          {bucket === 'notSubmitted' ? (
            <TableBox>
              <thead>
                <tr>
                  <Th>Unbilled Month</Th>
                  <Th>Service Period</Th>
                  <Th right>Estimated Before GST</Th>
                  <Th right>Estimated GST</Th>
                  <Th right>Estimated Bill Amount Including GST</Th>
                </tr>
              </thead>
              <tbody>
                {p.unbilled.length === 0 && (
                  <tr>
                    <Td colSpan={5} className="text-ink-400 py-6 text-center">No unbilled months are available for this period.</Td>
                  </tr>
                )}
                {p.unbilled.map((u) => (
                  <tr key={u.month} className={ROW}>
                    <Td>{monthName(u.month)}</Td>
                    <Td>
                      {billDate(u.from)} to {billDate(u.to)}
                    </Td>
                    <Td right>{rupee(u.beforeGst)}</Td>
                    <Td right>{rupee(u.gstAmount)}</Td>
                    <Td right>{rupee(u.total)}</Td>
                  </tr>
                ))}
                <tr>
                  <Total className="text-left">Estimated total</Total>
                  <Total />
                  <Total />
                  <Total />
                  <Total className="text-right">{rupee(p.unbilled.reduce((n, u) => n + u.total, 0))}</Total>
                </tr>
              </tbody>
            </TableBox>
          ) : (
            <AgingTable plant={p} bucket={bucket} onMode={onMode} />
          )}
        </PlantSection>
      ))}
    </div>
  );
}

function AgingTable({
  plant: p,
  bucket,
  onMode,
}: {
  plant: OmPlantDetail;
  bucket: AgingBucket;
  onMode: (m: DetailMode) => void;
}) {
  const rows = p.outstanding.filter((r) => IN_BUCKET[bucket](r.daysOverdue));
  const total = rows.reduce((n, r) => n + r.outstanding, 0);
  return (
    <TableBox>
      <thead>
        <tr>
          <Th>Plant · Bill No</Th>
          <Th>Billing Month</Th>
          <Th>Submission Date</Th>
          <Th>Due Date</Th>
          <Th right>Certified Amount</Th>
          <Th right>Outstanding Amount</Th>
          <Th>Age</Th>
          <Th>Action</Th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <Td colSpan={8} className="text-ink-400 py-6 text-center">No outstanding bills match this block.</Td>
          </tr>
        )}
        {rows.map((r) => (
          <tr key={r.billId} className={ROW}>
            <Td>
              {p.plantCode} · {r.serial}
            </Td>
            <Td>{monthName(r.serviceMonth)}</Td>
            <Td>{billDate(r.submissionDate)}</Td>
            <Td>{billDate(r.dueDate)}</Td>
            <Td right>{rupee(r.certifiedAmount)}</Td>
            <Td right>{rupee(r.outstanding)}</Td>
            <Td>{r.daysOverdue < 0 ? 'Not due' : `${r.daysOverdue} days`}</Td>
            <Td>
              <EditButton
                onClick={() => {
                  const bill = p.bills.find((b) => b.id === r.billId);
                  if (bill) onMode({ kind: 'bill', bill });
                }}
              />
            </Td>
          </tr>
        ))}
        <tr>
          <Total className="text-left">Outstanding total</Total>
          <Total />
          <Total />
          <Total />
          <Total />
          <Total className="text-right">{rupee(total)}</Total>
          <Total />
          <Total />
        </tr>
      </tbody>
    </TableBox>
  );
}

/* ------------------------------------------------------------------ entry forms (inside the popup) */

function EntryForm({ mode, onDone }: { mode: Extract<DetailMode, { kind: 'bill' | 'payment' }>; onDone: () => void }) {
  const createBill = useCreateOmBill();
  const patchBill = usePatchOmBill();
  const createPayment = useCreateOmPayment();
  const patchPayment = usePatchOmPayment();
  return mode.kind === 'bill' ? (
    <BillForm
      editing={mode.bill}
      onSuccess={onDone}
      onCancel={onDone}
      createMutation={createBill}
      patchMutation={patchBill}
    />
  ) : (
    <PaymentForm
      editing={mode.payment}
      onSuccess={onDone}
      onCancel={onDone}
      createMutation={createPayment}
      patchMutation={patchPayment}
    />
  );
}

/* ------------------------------------------------------------------ popup shell */

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function BillingDetailModal({
  mode,
  onMode,
  query,
}: {
  mode: DetailMode;
  onMode: (m: DetailMode) => void;
  query: { plantId?: string; plantIds?: string; from?: string; to?: string };
}) {
  const open = mode !== null;
  const isForm = mode?.kind === 'bill' || mode?.kind === 'payment';
  const q = useOmDetail(query, mode?.kind === 'ledger' || mode?.kind === 'aging');
  const data = q.data;
  const body = useRef<HTMLDivElement>(null);
  const plants = data?.plants.length ?? 0;
  const through = data ? billDate(data.asOf) : '…';
  const selected = `${plants} selected ${plants === 1 ? 'plant' : 'plants'}`;

  let title = '';
  let subtitle = '';
  let fileName = 'Billing_Payment';
  if (mode?.kind === 'ledger') {
    const period = mode.scope === 'period';
    title = period ? 'Selected Period Billing & Payment' : 'Up-to-date Billing & Payment';
    subtitle = `${period ? (data?.from ? billDate(data.from) : 'First entry') : 'First recorded transaction'} to ${through} · Select an entry type to edit its record.${plants > 1 ? ` · ${selected}` : ''}`;
    fileName = period ? 'Selected_Period_Billing_Payment' : 'Up_to_date_Billing_Payment';
  } else if (mode?.kind === 'aging') {
    const unbilled = mode.bucket === 'notSubmitted';
    title = `${BUCKET_LABELS[mode.bucket]} · Plant-wise`;
    subtitle = `${unbilled ? 'Estimated unsubmitted months through' : 'Outstanding bills as of'} ${through}${
      unbilled ? ' · estimate based on the latest submitted bill' : ' · receipts applied to oldest bills first'
    } · ${selected}`;
    fileName = `Billing_${mode.bucket}_Plant_Wise`;
  } else if (mode?.kind === 'bill') {
    title = `${mode.bill ? 'Edit' : 'Add'} Monthly Bill`;
    subtitle = 'GST is calculated from the selected rate · due date is 45 days after submission';
  } else if (mode?.kind === 'payment') {
    title = `${mode.payment ? 'Edit' : 'Add'} Client Payment`;
    subtitle = 'Consolidated account receipt · not allocated bill by bill';
  }

  /** Excel opens an HTML table saved as .xls: the popup's tables, minus the Edit buttons. */
  const exportExcel = () => {
    const root = body.current;
    if (!root) return;
    const copy = root.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[data-no-export]').forEach((el) => el.remove());
    const html = `<html><head><meta charset="utf-8"><style>table{border-collapse:collapse}th,td{border:1px solid #999;padding:4px 8px;text-align:left}h3{margin:16px 0 6px}</style></head><body><h2>${esc(title)}</h2><p>${esc(subtitle)}</p>${copy.innerHTML}</body></html>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', html], { type: 'application/vnd.ms-excel' }));
    a.download = `${fileName}.xls`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <D.Root open={open} onOpenChange={(o) => !o && onMode(null)}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div
                className="bg-ink-900/25 fixed inset-0 z-50 backdrop-blur-[6px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              />
            </D.Overlay>
            <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
              <D.Content asChild forceMount>
                <motion.div
                  className="border-line bg-surface shadow-float relative flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border focus:outline-none"
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: 8 }}
                  transition={{ duration: 0.28, ease: EASE_OUT }}
                >
                  <div className="border-line flex flex-wrap items-start justify-between gap-3 border-b px-6 py-5">
                    <div className="min-w-0">
                      <D.Title className="text-ink-900 text-xl font-semibold tracking-tight">{title}</D.Title>
                      <D.Description className="border-line text-ink-500 mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium">
                        <span className="bg-success-500 inline-block size-2 shrink-0 rounded-full" />
                        {subtitle}
                      </D.Description>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isForm && (
                        <>
                          <Button variant="secondary" size="sm" disabled={!data} onClick={exportExcel}>
                            <Download />
                            Export Excel
                          </Button>
                          <Button variant="secondary" size="sm" disabled={!data} onClick={() => window.print()}>
                            <FileDown />
                            Export PDF
                          </Button>
                        </>
                      )}
                      <D.Close asChild>
                        <Button variant="secondary" size="sm">
                          <X />
                          Close
                        </Button>
                      </D.Close>
                    </div>
                  </div>

                  <div ref={body} className="bg-canvas min-h-0 flex-1 overflow-y-auto px-6 py-5">
                    {isForm ? (
                      <EntryForm mode={mode} onDone={() => onMode({ kind: 'ledger', scope: 'upto' })} />
                    ) : q.isLoading ? (
                      <div className="space-y-3">
                        <Skeleton className="rounded-card h-40" />
                        <Skeleton className="rounded-card h-40" />
                      </div>
                    ) : q.isError ? (
                      <EmptyState
                        icon={<Factory />}
                        title="Could not load the billing details"
                        description={errorMessage(q.error)}
                      />
                    ) : !data || data.plants.length === 0 ? (
                      <EmptyState icon={<Factory />} title="No plants are selected." />
                    ) : mode?.kind === 'aging' ? (
                      <AgingBody data={data} bucket={mode.bucket} onMode={onMode} />
                    ) : (
                      <LedgerBody data={data} scope={mode?.kind === 'ledger' ? mode.scope : 'upto'} onMode={onMode} />
                    )}
                  </div>
                </motion.div>
              </D.Content>
            </div>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}

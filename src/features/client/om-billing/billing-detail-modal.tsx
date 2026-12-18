'use client';

import * as D from '@radix-ui/react-dialog';
import { Download, Factory, FileDown, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRef, type ReactNode } from 'react';
import { EASE_OUT } from '@/components/motion/primitives';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BillForm } from './bill-form';
import { useCreateOmBill, useCreateOmPayment, useOmDetail, usePatchOmBill, usePatchOmPayment } from './hooks';
import { monthName, percentOf, rupee } from './money';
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

/** What the popup shows: a plant-wise ledger, one aging block, or the bill / payment entry form. */
export type DetailMode =
  | { kind: 'ledger' }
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

function SubHead({ children }: { children: ReactNode }) {
  return <h3 className="text-brand-600 mt-5 mb-2 text-sm font-semibold first:mt-0">{children}</h3>;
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

/* ------------------------------------------------------------------ ledger popup */

function LedgerBody({
  data,
  onMode,
}: {
  data: OmDetail;
  onMode: (m: DetailMode) => void;
}) {
  return (
    <div className="space-y-4">
      {data.plants.map((p) => (
        <PlantSection key={p.plantId} plant={p}>
          <SubHead>Account statement · Credit, Debit &amp; Balance</SubHead>
          <TableBox>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Description</Th>
                <Th right>Billing Done</Th>
                <Th right>Payment Received</Th>
                <Th right>Balance</Th>
              </tr>
            </thead>
            <tbody>
              <tr className={ROW}>
                <Td>—</Td>
                <Td>Opening balance</Td>
                <Td />
                <Td />
                <Td right>{rupee(0)}</Td>
              </tr>
              {p.ledger.map((r) => (
                <tr key={`${r.kind}-${r.id}`} className={ROW}>
                  <Td>{fmtDate(r.date)}</Td>
                  <Td>{r.description}</Td>
                  <Td right>{r.billed === null ? '—' : rupee(r.billed)}</Td>
                  <Td right>{r.received === null ? '—' : rupee(r.received)}</Td>
                  <Td right>{rupee(r.balance)}</Td>
                </tr>
              ))}
            </tbody>
          </TableBox>

          <SubHead>Monthly bill register</SubHead>
          <TableBox>
            <thead>
              <tr>
                <Th>Plant · Bill No</Th>
                <Th>Billing Month</Th>
                <Th>Service Period</Th>
                <Th>Submission Date</Th>
                <Th right>Fixed</Th>
                <Th right>Variable</Th>
                <Th right>Before GST</Th>
                <Th right>GST Rate</Th>
                <Th right>GST Amount</Th>
                <Th right>Total Bill Amount Including GST</Th>
                <Th right>SD Deduction</Th>
                <Th right>Penalty</Th>
                <Th right>Withhold</Th>
                <Th right>Withhold Released</Th>
                <Th right>Statutory Deduction</Th>
                <Th right>Other Deduction</Th>
                <Th right>Certified Amount</Th>
                <Th>Due Date</Th>
                <Th right>Tracker Balance</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {p.bills.length === 0 && (
                <tr>
                  <Td colSpan={20} className="text-ink-400 py-6 text-center">
                    No bill entries through selected period end.
                  </Td>
                </tr>
              )}
              {p.bills.map((b) => (
                <tr key={b.id} className={ROW}>
                  <Td>
                    {p.plantCode} · {b.serial}
                  </Td>
                  <Td>{monthName(b.serviceMonth)}</Td>
                  <Td>
                    {fmtDate(b.serviceFrom)} to {fmtDate(b.serviceTo)}
                  </Td>
                  <Td>{fmtDate(b.submissionDate)}</Td>
                  <Td right>{rupee(b.fixedCharge)}</Td>
                  <Td right>{rupee(b.variableCharge)}</Td>
                  <Td right>{rupee(b.beforeGst)}</Td>
                  <Td right>{percentOf(b.gstRate)}%</Td>
                  <Td right>{rupee(b.gstAmount)}</Td>
                  <Td right>{rupee(b.totalAmount)}</Td>
                  <Td right>{rupee(b.sdDeduction)}</Td>
                  <Td right>{rupee(b.penaltyDeduction)}</Td>
                  <Td right>{rupee(b.withholdDeduction)}</Td>
                  <Td right>{rupee(b.withholdReleased)}</Td>
                  <Td right>{rupee(b.statutoryDeduction)}</Td>
                  <Td right>{rupee(b.otherDeduction)}</Td>
                  <Td right>{rupee(b.certifiedAmount)}</Td>
                  <Td>{fmtDate(b.dueDate)}</Td>
                  <Td right>{rupee(b.trackerBalance)}</Td>
                  <Td>
                    <EditButton onClick={() => onMode({ kind: 'bill', bill: b })} />
                  </Td>
                </tr>
              ))}
              {p.bills.length > 0 && (
                <tr>
                  <Total className="text-left">Project-to-date totals</Total>
                  <Total />
                  <Total />
                  <Total />
                  <Total className="text-right">{rupee(p.billTotals.fixedCharge)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.variableCharge)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.beforeGst)}</Total>
                  <Total />
                  <Total className="text-right">{rupee(p.billTotals.gstAmount)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.totalAmount)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.sdDeduction)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.penaltyDeduction)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.withholdDeduction)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.withholdReleased)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.statutoryDeduction)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.otherDeduction)}</Total>
                  <Total className="text-right">{rupee(p.billTotals.certifiedAmount)}</Total>
                  <Total />
                  <Total className="text-right">{rupee(p.billTotals.balance)}</Total>
                  <Total />
                </tr>
              )}
            </tbody>
          </TableBox>

          <SubHead>Client payment register</SubHead>
          <TableBox>
            <thead>
              <tr>
                <Th>Plant · Receipt No</Th>
                <Th>Payment Date</Th>
                <Th right>Amount Received</Th>
                <Th>Reference</Th>
                <Th right>Tracker Balance</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {p.payments.length === 0 && (
                <tr>
                  <Td colSpan={6} className="text-ink-400 py-6 text-center">No receipts through selected period end.</Td>
                </tr>
              )}
              {p.payments.map((y) => (
                <tr key={y.id} className={ROW}>
                  <Td>
                    {p.plantCode} · {y.serial}
                  </Td>
                  <Td>{fmtDate(y.paymentDate)}</Td>
                  <Td right>{rupee(y.amount)}</Td>
                  <Td>{y.reference || '—'}</Td>
                  <Td right>{rupee(y.trackerBalance)}</Td>
                  <Td>
                    <EditButton onClick={() => onMode({ kind: 'payment', payment: y })} />
                  </Td>
                </tr>
              ))}
              {p.payments.length > 0 && (
                <tr>
                  <Total className="text-left">Project-to-date receipts</Total>
                  <Total />
                  <Total className="text-right">{rupee(p.paymentTotals.amount)}</Total>
                  <Total />
                  <Total className="text-right">{rupee(p.paymentTotals.balance)}</Total>
                  <Total />
                </tr>
              )}
            </tbody>
          </TableBox>
        </PlantSection>
      ))}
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
                      {fmtDate(u.from)} to {fmtDate(u.to)}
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
            <Td>{fmtDate(r.submissionDate)}</Td>
            <Td>{fmtDate(r.dueDate)}</Td>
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
  const through = data ? fmtDate(data.asOf) : '…';
  const selected = `${plants} selected ${plants === 1 ? 'plant' : 'plants'}`;

  let title = '';
  let subtitle = '';
  let fileName = 'Billing_Payment';
  if (mode?.kind === 'ledger') {
    title = 'Billing & Payment · Source Tracker Ledger · Plant-wise';
    subtitle = `Selected-period and cumulative figures through ${through} · source: O&M billing & payment records · ${selected}`;
    fileName = 'OM_Billing_Payment_Plant_Wise';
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
                      <EntryForm mode={mode} onDone={() => onMode({ kind: 'ledger' })} />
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
                      <LedgerBody data={data} onMode={onMode} />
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

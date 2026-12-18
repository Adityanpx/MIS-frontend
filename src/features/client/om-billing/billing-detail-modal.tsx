'use client';

import { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { EASE_OUT } from '@/components/motion/primitives';
import { Skeleton } from '@/components/ui/misc';
import { fmtDate, fmtMoney0, fmtMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useOmBills, useOmLedger, useOmPayments } from './hooks';
import type { OmBill, OmPayment } from './types';

/* ------------------------------------------------------------------ types */

export type AgingBucket =
  | 'due' | 'notDue' | 'notSubmitted'
  | 'overdue_0_90' | 'overdue_91_180' | 'overdue_181_270'
  | 'overdue_271_365' | 'overdue_beyond_365';

export type DetailMode = { kind: 'aging'; bucket: AgingBucket } | { kind: 'ledger' } | null;

const BUCKET_LABELS: Record<AgingBucket, string> = {
  due: 'Total Due Payment Value',
  notDue: 'Total Not Due Payments Value',
  notSubmitted: 'Total Bill Not Submitted Value',
  overdue_0_90: 'Overdue Value 0 to 90 Days',
  overdue_91_180: 'Overdue Value 91 to 180 Days',
  overdue_181_270: 'Overdue Value 181 to 270 Days',
  overdue_271_365: 'Overdue Value 271 to 365 Days',
  overdue_beyond_365: 'Overdue Value beyond 365 Days',
};

/* ------------------------------------------------------------------ FIFO */

interface AgingRow {
  serviceMonth: string;
  submissionDate: string;
  dueDate: string;
  certifiedAmount: number;
  outstanding: number;
  daysOverdue: number;
}

function computeAgingRows(bills: OmBill[], payments: OmPayment[], bucket: AgingBucket): AgingRow[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  const sorted = [...bills].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.submissionDate.localeCompare(b.submissionDate));

  const payByPlant = new Map<string, number>();
  for (const p of [...payments].sort((a, b) => a.paymentDate.localeCompare(b.paymentDate))) {
    payByPlant.set(p.plantId, (payByPlant.get(p.plantId) ?? 0) + p.amount);
  }

  const remaining = new Map(payByPlant);
  const rows: AgingRow[] = [];

  for (const b of sorted) {
    const debit = b.totalAmount - b.penaltyDeduction;
    const rem = remaining.get(b.plantId) ?? 0;
    let pending: number;
    if (rem >= debit) {
      pending = 0;
      remaining.set(b.plantId, rem - debit);
    } else {
      pending = debit - rem;
      remaining.set(b.plantId, 0);
    }
    if (pending <= 0) continue;

    const dueMs = new Date(b.dueDate + 'T00:00:00').getTime();
    const days = Math.floor((todayMs - dueMs) / 86_400_000);

    let matches = false;
    switch (bucket) {
      case 'due': matches = days >= 0; break;
      case 'notDue': matches = days < 0; break;
      case 'overdue_0_90': matches = days >= 0 && days <= 90; break;
      case 'overdue_91_180': matches = days >= 91 && days <= 180; break;
      case 'overdue_181_270': matches = days >= 181 && days <= 270; break;
      case 'overdue_271_365': matches = days >= 271 && days <= 365; break;
      case 'overdue_beyond_365': matches = days > 365; break;
      case 'notSubmitted': matches = false; break;
    }

    if (matches) {
      rows.push({
        serviceMonth: b.serviceMonth,
        submissionDate: b.submissionDate,
        dueDate: b.dueDate,
        certifiedAmount: b.certifiedAmount,
        outstanding: pending,
        daysOverdue: days,
      });
    }
  }

  return rows;
}

/* ------------------------------------------------------------------ aging modal body */

function AgingDetailBody({ bucket, query }: {
  bucket: AgingBucket;
  query: { plantId?: string };
}) {
  const billsQ = useOmBills({ ...query, page: 1, pageSize: 200 });
  const paymentsQ = useOmPayments({ ...query, page: 1, pageSize: 200 });

  const loading = billsQ.isLoading || paymentsQ.isLoading;

  const rows = useMemo(
    () => (loading ? [] : computeAgingRows(billsQ.data?.items ?? [], paymentsQ.data?.items ?? [], bucket)),
    [loading, billsQ.data, paymentsQ.data, bucket],
  );
  const total = rows.reduce((s, r) => s + r.outstanding, 0);

  if (loading) {
    return (
      <div className="space-y-2 py-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
      </div>
    );
  }

  return (
    <div className="scrollbar-thin -mx-6 overflow-x-auto px-6">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-line border-b">
            <th className="text-ink-400 px-3 py-2.5 text-left font-medium">Billing Month</th>
            <th className="text-ink-400 px-3 py-2.5 text-left font-medium">Submission Date</th>
            <th className="text-ink-400 px-3 py-2.5 text-left font-medium">Due Date</th>
            <th className="text-ink-400 px-3 py-2.5 text-right font-medium">Certified Amount</th>
            <th className="text-ink-400 px-3 py-2.5 text-right font-medium">Outstanding Amount</th>
            <th className="text-ink-400 px-3 py-2.5 text-left font-medium">Age</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={6} className="text-ink-400 px-3 py-6 text-center">No outstanding bills match this block.</td></tr>
          )}
          {rows.map((r, i) => (
            <motion.tr
              key={i}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(i, 15) * 0.03 }}
              className="border-line border-b border-dashed last:border-b-0"
            >
              <td className="text-ink-700 px-3 py-2.5">{fmtMonth(r.serviceMonth)}</td>
              <td className="text-ink-700 px-3 py-2.5">{fmtDate(r.submissionDate)}</td>
              <td className="text-ink-700 px-3 py-2.5">{fmtDate(r.dueDate)}</td>
              <td className="text-ink-700 tabular px-3 py-2.5 text-right">{fmtMoney0(r.certifiedAmount)}</td>
              <td className="text-danger-600 tabular px-3 py-2.5 text-right font-medium">{fmtMoney0(r.outstanding)}</td>
              <td className="text-ink-500 px-3 py-2.5">
                {r.daysOverdue < 0 ? 'Not due' : `${r.daysOverdue} days`}
              </td>
            </motion.tr>
          ))}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="border-line border-t bg-canvas">
              <td colSpan={4} className="text-ink-700 px-3 py-2.5 text-xs font-semibold">Outstanding Total</td>
              <td className="text-danger-600 tabular px-3 py-2.5 text-right text-xs font-bold">{fmtMoney0(total)}</td>
              <td />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ ledger modal body */

function LedgerDetailBody({ query }: {
  query: { plantId?: string; from?: string; to?: string };
}) {
  const ledgerQ = useOmLedger(query);
  const loading = ledgerQ.isLoading;
  const rows = ledgerQ.data ?? [];

  if (loading) {
    return (
      <div className="space-y-2 py-4">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
      </div>
    );
  }

  return (
    <div className="scrollbar-thin -mx-6 overflow-x-auto px-6">
      <h3 className="text-ink-700 mb-3 text-xs font-semibold">Account statement &middot; Credit, Debit &amp; Balance</h3>
      <table className="w-full text-xs">
        <thead>
          <tr className="border-line border-b">
            <th className="text-ink-400 px-3 py-2.5 text-left font-medium">Date</th>
            <th className="text-ink-400 px-3 py-2.5 text-left font-medium">Description</th>
            <th className="text-ink-400 px-3 py-2.5 text-right font-medium">Billing Done</th>
            <th className="text-ink-400 px-3 py-2.5 text-right font-medium">Payment Received</th>
            <th className="text-ink-400 px-3 py-2.5 text-right font-medium">Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-line border-b border-dashed">
            <td className="text-ink-400 px-3 py-2.5">&mdash;</td>
            <td className="text-ink-500 px-3 py-2.5">Opening balance</td>
            <td className="px-3 py-2.5" />
            <td className="px-3 py-2.5" />
            <td className="text-ink-700 tabular px-3 py-2.5 text-right font-medium">{fmtMoney0(0)}</td>
          </tr>
          {rows.map((r, i) => (
            <motion.tr
              key={i}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(i, 20) * 0.025 }}
              className="border-line border-b border-dashed last:border-b-0"
            >
              <td className="text-ink-700 px-3 py-2.5">{fmtDate(r.date)}</td>
              <td className="text-ink-700 px-3 py-2.5">{r.description}</td>
              <td className="tabular px-3 py-2.5 text-right">
                {r.billed ? <span className="text-warning-600">{fmtMoney0(r.billed)}</span> : <span className="text-ink-300">&mdash;</span>}
              </td>
              <td className="tabular px-3 py-2.5 text-right">
                {r.received ? <span className="text-success-600">{fmtMoney0(r.received)}</span> : <span className="text-ink-300">&mdash;</span>}
              </td>
              <td className={cn('tabular px-3 py-2.5 text-right font-medium', r.balance > 0 ? 'text-danger-600' : 'text-success-600')}>
                {fmtMoney0(r.balance)}
              </td>
            </motion.tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={5} className="text-ink-400 px-3 py-6 text-center">No ledger entries found.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ shared modal shell */

export function BillingDetailModal({ mode, onClose, query }: {
  mode: DetailMode;
  onClose: () => void;
  query: { plantId?: string; from?: string; to?: string };
}) {
  const open = mode !== null;
  const title = mode?.kind === 'aging' ? BUCKET_LABELS[mode.bucket]
    : mode?.kind === 'ledger' ? 'Billing & Payment · Source Tracker Ledger'
    : '';

  const subtitle = mode?.kind === 'aging'
    ? 'Outstanding bills as of today · receipts applied to oldest bills first'
    : mode?.kind === 'ledger'
    ? 'Selected-period and cumulative figures'
    : '';

  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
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
                  className="border-line bg-surface shadow-float relative w-full max-w-4xl rounded-3xl border p-6 focus:outline-none"
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: 8 }}
                  transition={{ duration: 0.28, ease: EASE_OUT }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <D.Title className="text-ink-900 text-lg font-semibold tracking-tight">{title}</D.Title>
                      <D.Description className="text-ink-500 mt-1 flex items-center gap-1.5 text-xs">
                        <span className="bg-success-500 inline-block size-2 rounded-full" />
                        {subtitle}
                      </D.Description>
                    </div>
                    <D.Close
                      className="border-line text-ink-500 hover:bg-canvas hover:text-ink-900 grid size-9 shrink-0 place-items-center rounded-full border transition-colors"
                      aria-label="Close"
                    >
                      <X className="size-4" />
                    </D.Close>
                  </div>

                  <div className="mt-5 max-h-[60vh] overflow-y-auto">
                    {mode?.kind === 'aging' && <AgingDetailBody bucket={mode.bucket} query={query} />}
                    {mode?.kind === 'ledger' && <LedgerDetailBody query={query} />}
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

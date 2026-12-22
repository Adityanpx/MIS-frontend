'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { CountUp } from '@/components/motion/count-up';
import { FadeUp, Stagger, StaggerItem } from '@/components/motion/primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { BillingDetailModal, type AgingBucket, type DetailMode } from './billing-detail-modal';
import { billDate, rupee } from './money';
import type { OmSummary } from './types';

/* ------------------------------------------------------------------ aging blocks (all open a plant-wise popup) */

const TOP: Array<{ key: AgingBucket; label: string }> = [
  { key: 'due', label: 'Total Due Payment Value' },
  { key: 'notDue', label: 'Total Not Due Payments Value' },
  { key: 'notSubmitted', label: 'Total Bill Not Submitted Value' },
];

const OVERDUE: Array<{ key: AgingBucket; label: string }> = [
  { key: 'overdue_0_90', label: 'Overdue Value 0 to 90 Days' },
  { key: 'overdue_91_180', label: 'Overdue Value 91 to 180 Days' },
  { key: 'overdue_181_270', label: 'Overdue Value 181 to 270 Days' },
  { key: 'overdue_271_365', label: 'Overdue Value 271 to 365 Days' },
  { key: 'overdue_beyond_365', label: 'Overdue Value beyond 365 Days' },
];

function AgingBlock({ label, value, onOpen }: { label: string; value: number; onOpen: () => void }) {
  return (
    <Card
      className="hover:border-brand-300 cursor-pointer p-4 transition-[border-color,box-shadow] duration-200 active:scale-[0.98]"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      aria-label={`Open ${label} details`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <span className="text-ink-500 block text-xs font-medium">{label}</span>
      <p className="text-brand-600 tabular mt-2 text-xl font-bold tracking-tight">
        <CountUp value={value} format={rupee} />
      </p>
    </Card>
  );
}

/* ------------------------------------------------------------------ the two big cards (each opens the plant-wise ledger) */

interface Stat {
  label: string;
  value: number;
  highlight?: boolean;
}

function BillingCard({
  title,
  subtitle,
  gst,
  total,
  stats,
  foot,
  onOpen,
}: {
  title: string;
  subtitle: string;
  gst: string;
  total: number;
  stats: Stat[];
  foot: string;
  onOpen: () => void;
}) {
  return (
    <Card
      className="hover:border-brand-300 cursor-pointer p-5 transition-[border-color,box-shadow] duration-200"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      aria-label={`Open ${title} details`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-warning-600 text-sm font-semibold">{title}</h3>
          <p className="text-ink-400 mt-1 text-[11px]">{subtitle}</p>
        </div>
        <Badge tone="warning" size="sm" className="shrink-0">
          {gst}
        </Badge>
      </div>

      <p className="text-brand-600 tabular mt-3 text-3xl font-bold tracking-tight">
        <CountUp value={total} format={rupee} />
      </p>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {stats.map((s) => (
          <div
            key={s.label}
            className={cn(
              'rounded-lg border px-3 py-2.5',
              s.highlight ? 'border-success-200 bg-success-50' : 'border-line bg-canvas',
            )}
          >
            <span className="text-ink-500 block text-[11px] font-medium">{s.label}</span>
            <b className={cn('tabular mt-1 block text-sm font-semibold', s.highlight ? 'text-success-700' : 'text-ink-900')}>
              {rupee(s.value)}
            </b>
          </div>
        ))}
      </div>

      <div className="border-line text-ink-400 mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[11px]">
        <span>{foot}</span>
        <span>Open ledger and registers</span>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ loading */

function SummarySkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="rounded-card h-[88px]" />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Skeleton className="rounded-card h-[360px]" />
        <Skeleton className="rounded-card h-[360px]" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ main */

export function BillingSummarySection({
  summary,
  loading,
  error,
  query,
}: {
  summary: OmSummary | undefined;
  loading?: boolean;
  error?: boolean;
  query?: { plantId?: string; plantIds?: string; from?: string; to?: string };
}) {
  const [mode, setMode] = useState<DetailMode>(null);

  const modal = <BillingDetailModal mode={mode} onMode={setMode} query={query ?? {}} />;

  if (loading) return <SummarySkeleton />;
  if (!summary) {
    return (
      <Card className="py-10 text-center">
        <p className="text-ink-400 text-sm">
          {error ? 'Could not load billing data.' : 'No billing data yet. Create a bill to get started.'}
        </p>
        <div className="mt-4 flex justify-center">
          <Button size="sm" onClick={() => setMode({ kind: 'bill', bill: null })}>
            <Plus /> New Bill
          </Button>
        </div>
        {modal}
      </Card>
    );
  }

  const { aging, selectedPeriod: sp, upToDate: utd } = summary;
  const gst = summary.gstRates.length ? `${summary.gstRates.map((v) => `${v}%`).join(' / ')} GST` : 'GST';
  const gstAmount = `GST Amount · ${gst}`;
  const end = billDate(summary.asOf);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={() => setMode({ kind: 'bill', bill: null })}>
          <Plus /> New Bill
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setMode({ kind: 'payment', payment: null })}>
          <Plus /> Payment Entry
        </Button>
      </div>

      {/* aging: 3 blocks, then 5 overdue buckets */}
      <Stagger className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {TOP.map((b) => (
          <StaggerItem key={b.key}>
            <AgingBlock
              label={b.label}
              value={aging[b.key]}
              onOpen={() => setMode({ kind: 'aging', bucket: b.key })}
            />
          </StaggerItem>
        ))}
      </Stagger>
      <Stagger className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {OVERDUE.map((b) => (
          <StaggerItem key={b.key}>
            <AgingBlock
              label={b.label}
              value={aging[b.key]}
              onOpen={() => setMode({ kind: 'aging', bucket: b.key })}
            />
          </StaggerItem>
        ))}
      </Stagger>

      {/* the two cards */}
      <FadeUp delay={0.3}>
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <BillingCard
            title="Selected Period Billing & Payment"
            subtitle={`Reporting period · ${summary.from ? `${billDate(summary.from)} to ` : ''}${end}`}
            gst={gst}
            total={sp.totalBilled}
            stats={[
              { label: 'Total Bill Amount Including GST', value: sp.totalBilled },
              { label: gstAmount, value: sp.gstAmount },
              { label: 'Certified amount', value: sp.certified },
              { label: 'Net Payable Amount After Total Deductions', value: sp.netPayable },
              { label: 'Total Payment Received From Client', value: sp.received },
              { label: 'Opening balance at period start', value: sp.openingBalance },
              { label: 'Balance at period end', value: sp.closingBalance },
            ]}
            foot={`${sp.billCount} bills · ${sp.receiptCount} receipts`}
            onOpen={() => setMode({ kind: 'ledger', scope: 'period' })}
          />
          <BillingCard
            title="Up-to-date Billing & Payment"
            subtitle={`From ${billDate(utd.from)} to ${end}`}
            gst={gst}
            total={utd.totalBilled}
            stats={[
              { label: 'Total Bill Amount Including GST', value: utd.totalBilled },
              { label: gstAmount, value: utd.gstAmount },
              { label: 'Total Payment Received From Client', value: utd.received },
              { label: 'Net Payable Amount After Total Deductions', value: utd.netPayable },
              { label: 'Balance Amount Without Refundable', value: utd.balanceBeforeRefundable, highlight: true },
              { label: 'Total Refundable Amount Pending With Client', value: utd.refundableHeld },
              { label: 'Total Refundable Hold Amount Pending With Client', value: utd.withholdHeld },
              { label: 'Total Balance Amount With Total Refundable Amount', value: utd.balanceIncludingRefundable },
            ]}
            foot={`${utd.billCount} bills · ${utd.receiptCount} receipts`}
            onOpen={() => setMode({ kind: 'ledger', scope: 'upto' })}
          />
        </div>
      </FadeUp>

      {modal}
    </div>
  );
}

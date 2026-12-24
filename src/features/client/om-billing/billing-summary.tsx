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
import type { ReconKey } from './recon-body';
import type { OmSummary } from './types';

/* ------------------------------------------------------------------ aging blocks (all open a plant-wise popup) */

/** Card tint by meaning: blue = to collect, green = not yet due, red = not billed; overdue deepens with age. */
const TONE = {
  blue: 'bg-brand-50 border-brand-200 hover:border-brand-400',
  green: 'bg-success-50 border-success-100 hover:border-success-400',
  yellow: 'bg-caution-50 border-caution-200 hover:border-warning-500',
  orange: 'bg-warning-50 border-warning-100 hover:border-warning-500',
  deepOrange: 'bg-warning-100 border-warning-100 hover:border-warning-600',
  red: 'bg-danger-50 border-danger-100 hover:border-danger-500',
  deepRed: 'bg-danger-100 border-danger-100 hover:border-danger-600',
};

interface AgingCard {
  key: AgingBucket;
  label: string;
  tone: keyof typeof TONE;
}

const TOP: AgingCard[] = [
  { key: 'due', label: 'Total Due Payment Value', tone: 'blue' },
  { key: 'notDue', label: 'Total Not Due Payments Value', tone: 'green' },
  { key: 'notSubmitted', label: 'Total Bill Not Submitted Value', tone: 'red' },
];

const OVERDUE: AgingCard[] = [
  { key: 'overdue_0_90', label: 'Overdue Value 0 to 90 Days', tone: 'yellow' },
  { key: 'overdue_91_180', label: 'Overdue Value 91 to 180 Days', tone: 'orange' },
  { key: 'overdue_181_270', label: 'Overdue Value 181 to 270 Days', tone: 'deepOrange' },
  { key: 'overdue_271_365', label: 'Overdue Value 271 to 365 Days', tone: 'red' },
  { key: 'overdue_beyond_365', label: 'Overdue Value beyond 365 Days', tone: 'deepRed' },
];

function AgingBlock({ label, tone, value, onOpen }: { label: string; tone: AgingCard['tone']; value: number; onOpen: () => void }) {
  return (
    <Card
      className={cn(
        'h-full cursor-pointer p-4 transition-[border-color,box-shadow] duration-200 active:scale-[0.98]',
        TONE[tone],
      )}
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
      <span className="text-warning-600 block text-xs font-semibold">{label}</span>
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
  recon: ReconKey;
}

function BillingCard({
  title,
  subtitle,
  gst,
  total,
  stats,
  foot,
  onOpen,
  onRecon,
}: {
  title: string;
  subtitle: string;
  gst: string;
  total: number;
  stats: Stat[];
  foot: string;
  onOpen: () => void;
  onRecon: (recon: ReconKey, amount: number) => void;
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
          <button
            key={s.label}
            type="button"
            aria-label={`Reconcile ${s.label}`}
            className="border-line bg-canvas hover:border-brand-400 hover:bg-brand-50 focus-visible:ring-brand-300 cursor-pointer rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
            onClick={(e) => {
              e.stopPropagation();
              onRecon(s.recon, s.value);
            }}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <span className="text-ink-500 block text-[11px] font-medium">{s.label}</span>
            <b className="text-ink-900 tabular mt-1 block text-sm font-semibold">{rupee(s.value)}</b>
          </button>
        ))}
      </div>

      <div className="border-line text-ink-400 mt-4 border-t pt-3 text-[11px]">
        <span>{foot}</span>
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
              tone={b.tone}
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
              tone={b.tone}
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
              { label: 'Total Bill Amount Including GST', value: sp.totalBilled, recon: 'p-billed' },
              { label: gstAmount, value: sp.gstAmount, recon: 'p-gst' },
              { label: 'Certified amount', value: sp.certified, recon: 'p-certified' },
              { label: 'Net Payable Amount After Total Deductions', value: sp.netPayable, recon: 'p-debits' },
              { label: 'Total Payment Received From Client', value: sp.received, recon: 'p-credits' },
              { label: 'Opening balance at period start', value: sp.openingBalance, recon: 'p-opening' },
              { label: 'Balance at period end', value: sp.closingBalance, recon: 'p-closing' },
            ]}
            foot={`${sp.billCount} bills · ${sp.receiptCount} receipts`}
            onOpen={() => setMode({ kind: 'ledger', scope: 'period' })}
            onRecon={(recon, amount) => setMode({ kind: 'recon', recon, amount })}
          />
          <BillingCard
            title="Up-to-date Billing & Payment"
            subtitle={`From ${billDate(utd.from)} to ${end}`}
            gst={gst}
            total={utd.totalBilled}
            stats={[
              { label: 'Total Bill Amount Including GST', value: utd.totalBilled, recon: 'billed' },
              { label: gstAmount, value: utd.gstAmount, recon: 'gst' },
              { label: 'Total Payment Received From Client', value: utd.received, recon: 'credits' },
              { label: 'Net Payable Amount After Total Deductions', value: utd.netPayable, recon: 'debits' },
              { label: 'Balance Amount Without Refundable', value: utd.balanceBeforeRefundable, recon: 'before' },
              { label: 'Total Refundable Amount Pending With Client', value: utd.refundableHeld, recon: 'retention' },
              { label: 'Total Refundable Hold Amount Pending With Client', value: utd.withholdHeld, recon: 'hold' },
              { label: 'Total Balance Amount With Total Refundable Amount', value: utd.balanceIncludingRefundable, recon: 'balance' },
            ]}
            foot={`${utd.billCount} bills · ${utd.receiptCount} receipts`}
            onOpen={() => setMode({ kind: 'ledger', scope: 'upto' })}
            onRecon={(recon, amount) => setMode({ kind: 'recon', recon, amount })}
          />
        </div>
      </FadeUp>

      {modal}
    </div>
  );
}

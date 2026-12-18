'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowRight, Clock, FileText, IndianRupee, TrendingDown } from 'lucide-react';
import { motion } from 'motion/react';
import { CountUp } from '@/components/motion/count-up';
import { FadeUp, Stagger, StaggerItem } from '@/components/motion/primitives';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { fmtMoney0 } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OmSummary } from './types';
import { BillingDetailModal, type AgingBucket, type DetailMode } from './billing-detail-modal';

/* ------------------------------------------------------------------ aging block */

const BLOCK_CFG = [
  { key: 'due' as AgingBucket, label: 'Total Due', icon: IndianRupee, tone: 'danger' as const, gradient: 'stat-red' },
  { key: 'notDue' as AgingBucket, label: 'Not Yet Due', icon: Clock, tone: 'brand' as const, gradient: 'stat-blue' },
  { key: 'notSubmitted' as AgingBucket, label: 'Not Submitted', icon: FileText, tone: 'warning' as const, gradient: 'stat-orange' },
  { key: 'overdue_0_90' as AgingBucket, label: '0–90 Days', icon: AlertTriangle, tone: 'warning' as const, gradient: 'stat-orange' },
  { key: 'overdue_91_180' as AgingBucket, label: '91–180 Days', icon: AlertTriangle, tone: 'warning' as const, gradient: 'stat-orange' },
  { key: 'overdue_181_270' as AgingBucket, label: '181–270 Days', icon: AlertTriangle, tone: 'danger' as const, gradient: 'stat-red' },
  { key: 'overdue_271_365' as AgingBucket, label: '271–365 Days', icon: AlertTriangle, tone: 'danger' as const, gradient: 'stat-red' },
  { key: 'overdue_beyond_365' as AgingBucket, label: 'Beyond 365 Days', icon: TrendingDown, tone: 'danger' as const, gradient: 'stat-red' },
] as const;

const TONE_COLORS = {
  brand: { icon: 'text-brand-500', border: 'hover:border-brand-300' },
  success: { icon: 'text-success-600', border: 'hover:border-success-300' },
  warning: { icon: 'text-warning-500', border: 'hover:border-warning-300' },
  danger: { icon: 'text-danger-500', border: 'hover:border-danger-300' },
  purple: { icon: 'text-purple-500', border: 'hover:border-purple-300' },
} as const;

function AgingBlock({ label, icon: Icon, tone, gradient, value, onClick }: {
  label: string; icon: typeof IndianRupee; tone: keyof typeof TONE_COLORS; gradient: string; value: number; onClick?: () => void;
}) {
  const c = TONE_COLORS[tone];
  return (
    <Card
      className={cn(
        'relative overflow-hidden p-4 transition-[border-color,box-shadow] duration-200',
        c.border,
        onClick && 'cursor-pointer active:scale-[0.98]',
      )}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
    >
      <div className={cn('pointer-events-none absolute inset-0', gradient)} />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <span className="text-ink-500 text-xs font-medium">{label}</span>
          <Icon className={cn('size-4 shrink-0', c.icon)} />
        </div>
        <p className="mt-2">
          <span className="text-ink-900 text-xl font-bold tracking-tight">
            <CountUp value={value} format={fmtMoney0} />
          </span>
        </p>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ period card */

function PeriodCard({ title, rows, linkText, onLinkClick }: {
  title: string;
  rows: Array<{ label: string; value: number; bold?: boolean; tone?: 'success' | 'danger' | 'warning' }>;
  linkText?: string;
  onLinkClick?: () => void;
}) {
  return (
    <Card className="p-5">
      <h3 className="text-ink-900 text-sm font-semibold">{title}</h3>
      <div className="mt-3 space-y-2.5">
        {rows.map((r) => (
          <div key={r.label} className={cn(
            'flex items-center justify-between gap-3 rounded-lg px-3 py-2',
            r.bold ? 'bg-brand-50' : 'bg-canvas',
          )}>
            <span className={cn('text-xs font-medium', r.bold ? 'text-ink-900 font-semibold' : 'text-ink-500')}>
              {r.label}
            </span>
            <span className={cn(
              'tabular text-sm font-semibold',
              r.tone === 'success' ? 'text-success-600' : r.tone === 'danger' ? 'text-danger-600' : r.tone === 'warning' ? 'text-warning-600' : 'text-ink-900',
            )}>
              <CountUp value={r.value} format={fmtMoney0} />
            </span>
          </div>
        ))}
      </div>
      {linkText && (
        <button
          type="button"
          onClick={onLinkClick}
          className="text-brand-500 hover:text-brand-600 mt-3 inline-flex items-center gap-1 text-xs font-medium"
        >
          {linkText} <ArrowRight className="size-3.5" />
        </button>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ plant breakdown */

function PlantBreakdownTable({ plants }: { plants: OmSummary['plantBreakdown'] }) {
  if (plants.length === 0) return null;
  return (
    <Card className="mt-3 overflow-hidden p-0">
      <div className="p-4 pb-2">
        <h3 className="text-ink-900 text-sm font-semibold">Plant-wise Breakdown</h3>
      </div>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-line border-b">
              <th className="text-ink-400 px-4 py-2 text-left font-medium">Plant</th>
              <th className="text-ink-400 px-4 py-2 text-right font-medium">Billed</th>
              <th className="text-ink-400 px-4 py-2 text-right font-medium">Received</th>
              <th className="text-ink-400 px-4 py-2 text-right font-medium">Balance</th>
              <th className="text-ink-400 px-4 py-2 text-right font-medium">Overdue</th>
            </tr>
          </thead>
          <tbody>
            {plants.map((p, i) => (
              <motion.tr
                key={p.plantId}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(i, 12) * 0.04 }}
                className="border-line border-b border-dashed last:border-b-0"
              >
                <td className="px-4 py-2.5">
                  <span className="text-ink-900 font-medium">{p.plantName}</span>
                  <Badge tone="outline" size="sm" className="ml-1.5">{p.plantCode}</Badge>
                </td>
                <td className="text-ink-700 tabular px-4 py-2.5 text-right">{fmtMoney0(p.totalBilled)}</td>
                <td className="text-success-600 tabular px-4 py-2.5 text-right">{fmtMoney0(p.totalReceived)}</td>
                <td className="text-ink-900 tabular px-4 py-2.5 text-right font-medium">{fmtMoney0(p.balance)}</td>
                <td className={cn('tabular px-4 py-2.5 text-right font-medium', p.overdue > 0 ? 'text-danger-600' : 'text-success-600')}>
                  {fmtMoney0(p.overdue)}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ loading */

function SummarySkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="rounded-card h-[88px]" />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="rounded-card h-[220px]" />
        <Skeleton className="rounded-card h-[220px]" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ main */

export function BillingSummarySection({
  summary,
  loading,
  error,
  showPlantBreakdown,
  query,
}: {
  summary: OmSummary | undefined;
  loading?: boolean;
  error?: boolean;
  showPlantBreakdown?: boolean;
  query?: { plantId?: string; from?: string; to?: string };
}) {
  const [detailMode, setDetailMode] = useState<DetailMode>(null);

  if (loading) return <SummarySkeleton />;
  if (!summary) {
    return (
      <Card className="py-10 text-center">
        <p className="text-ink-400 text-sm">
          {error ? 'Could not load billing data.' : 'No billing data yet. Create a bill to get started.'}
        </p>
      </Card>
    );
  }
  const { aging, selectedPeriod: sp, upToDate: utd } = summary;

  return (
    <div className="space-y-4">
      {/* 8 aging blocks */}
      <Stagger className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {BLOCK_CFG.map((b) => (
          <StaggerItem key={b.key}>
            <AgingBlock
              label={b.label}
              icon={b.icon}
              tone={b.tone}
              gradient={b.gradient}
              value={aging[b.key]}
              onClick={() => setDetailMode({ kind: 'aging', bucket: b.key })}
            />
          </StaggerItem>
        ))}
      </Stagger>

      {/* 2 big cards */}
      <FadeUp delay={0.3}>
        <div className="grid gap-3 sm:grid-cols-2">
          <PeriodCard
            title="Selected Period"
            linkText="View full ledger"
            onLinkClick={() => setDetailMode({ kind: 'ledger' })}
            rows={[
              { label: 'Opening Balance', value: sp.openingBalance },
              { label: '+ Billed (after penalty)', value: sp.billed, tone: 'warning' },
              { label: '− Received', value: sp.received, tone: 'success' },
              { label: 'Closing Balance', value: sp.closingBalance, bold: true, tone: sp.closingBalance > 0 ? 'danger' : 'success' },
            ]}
          />
          <PeriodCard
            title="Up-to-date"
            linkText="View full ledger"
            onLinkClick={() => setDetailMode({ kind: 'ledger' })}
            rows={[
              { label: 'Total Billed', value: utd.totalBilled },
              { label: '− Penalty', value: utd.totalPenalty, tone: 'danger' },
              { label: '− Received', value: utd.totalReceived, tone: 'success' },
              { label: 'Balance (before refundable)', value: utd.balanceBeforeRefundable, tone: utd.balanceBeforeRefundable > 0 ? 'warning' : 'success' },
              { label: 'SD Held by Owner', value: utd.sdHeld },
              { label: 'Withholding Held', value: utd.withholdHeld },
              { label: 'Balance (incl. refundable)', value: utd.balanceIncludingRefundable, bold: true, tone: utd.balanceIncludingRefundable > 0 ? 'danger' : 'success' },
            ]}
          />
        </div>
      </FadeUp>

      {/* Plant breakdown (Client Admin only) */}
      {showPlantBreakdown && summary.plantBreakdown.length > 0 && (
        <FadeUp delay={0.45}>
          <PlantBreakdownTable plants={summary.plantBreakdown} />
        </FadeUp>
      )}

      {/* Detail modal */}
      <BillingDetailModal
        mode={detailMode}
        onClose={() => setDetailMode(null)}
        query={query ?? {}}
      />
    </div>
  );
}

'use client';

// The overview's card design. Both the plant-operator page and the Client Admin page draw their cards from here.
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { PlantStatCard } from './plant-analytics';

const TITLE = 'text-brand-500 text-xl font-bold tracking-tight';
export const grid = 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4';

/** One overview group: a full-width card holding the group's title, its action buttons and its cards. */
export function Section({
  title,
  text,
  actions,
  children,
}: {
  title: string;
  text: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="mt-6 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h2 className={TITLE}>{title}</h2>
          <p className="text-ink-500 mt-0.5 text-xs">{text}</p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </Card>
  );
}

/** The big headline figure on a card. */
export function Big({ value, unit }: { value: ReactNode; unit: string }) {
  return (
    <p className="mt-1 flex items-baseline gap-1">
      <span className="text-brand-600 tabular text-3xl font-extrabold tracking-tight">{value}</span>
      {unit && <span className="text-brand-600/70 text-sm font-semibold">({unit})</span>}
    </p>
  );
}

/** One labelled sub-figure box inside a card (Standard / Average / …). */
export function StatBox({
  label,
  value,
  unit,
  wide,
  danger,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  wide?: boolean;
  danger?: boolean;
}) {
  return (
    <div className={cn('bg-canvas rounded-lg px-2.5 py-1.5', wide && 'col-span-2')}>
      <div className={cn('text-[10px] font-medium', danger ? 'text-danger-600' : 'text-ink-500')}>{label}</div>
      <div className="flex items-baseline justify-between gap-1">
        <b className={cn('tabular min-w-0 truncate text-[13px]', danger ? 'text-danger-600' : 'text-ink-900')}>{value}</b>
        {unit && <span className="text-ink-400 shrink-0 text-[10px]">({unit})</span>}
      </div>
    </div>
  );
}

export function LimitBox({ days }: { days: number }) {
  const bad = days > 0;
  return (
    <div
      className={cn(
        'col-span-2 flex items-center justify-between rounded-lg px-2.5 py-2',
        bad ? 'bg-danger-50' : 'bg-success-50',
      )}
    >
      <span className={cn('text-[11px] font-medium', bad ? 'text-danger-700' : 'text-success-700')}>
        Limit Reached / Exceeded
      </span>
      <b className={cn('tabular text-sm', bad ? 'text-danger-600' : 'text-success-700')}>{days} (days)</b>
    </div>
  );
}

/**
 * "EB power" -> "EB Power", "Third party" -> "Third Party": each word starts with a capital. Words that already
 * carry a capital after their first letter (EB, BOD, pH) are left exactly as they are.
 */
export const titleCase = (text: string) =>
  text.replace(/\S+/g, (w) => (/[A-Z]/.test(w.slice(1)) ? w : w.charAt(0).toUpperCase() + w.slice(1)));

/** Clickable card shell: opens the day-by-day detail popup. */
export function ClickCard({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-card border-line bg-surface hover:border-brand-300 hover:shadow-card block w-full cursor-pointer border p-4 text-left transition-[border-color,box-shadow]"
    >
      <h3 className="text-[13px] font-bold tracking-[.01em] text-[#E97132]">{titleCase(title)}</h3>
      {children}
    </button>
  );
}

export function StatCardView({ c, onOpen }: { c: PlantStatCard; onOpen: () => void }) {
  const d = c.decimals;
  const u = c.unit === 'value' ? '' : c.unit;
  const f = (v: number | null) => (v === null ? '—' : fmtNum(v, d));
  return (
    <ClickCard title={c.name} onClick={onOpen}>
      <Big value={(c.code === 'treated' || c.code.toUpperCase() === 'INFLOW') && c.value !== null ? fmtNum(c.value, 0) : f(c.value)} unit={u} />
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <StatBox label="Standard" value={f(c.standard)} unit={u} />
        <StatBox label="Average" value={f(c.avg)} unit={u} />
        <StatBox label="Minimum" value={f(c.min)} unit={u} />
        <StatBox label="Maximum" value={f(c.max)} unit={u} />
        <LimitBox days={c.exceedDays} />
      </div>
    </ClickCard>
  );
}

export function Subtitle({ children }: { children: ReactNode }) {
  return <h3 className="text-ink-700 mt-4 mb-2 px-1 text-sm font-bold first:mt-0">{children}</h3>;
}

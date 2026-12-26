'use client';

// The two filter cards shared by the plant-operator overview and the Client Admin overview.
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { PERIOD_KINDS, type PeriodKind } from './analytics';

const TITLE = 'text-brand-500 text-base font-bold tracking-tight';

/** Period kind as tabs on the left; the matching date controls and Apply (children) on the right. */
export function PeriodCard({
  kind,
  onKind,
  children,
}: {
  kind: PeriodKind;
  onKind: (kind: PeriodKind) => void;
  children: ReactNode;
}) {
  return (
    <Card padded={false} className="filter-bar no-print p-4">
      <h2 className={TITLE}>Reporting Period</h2>
      <p className="text-ink-500 mt-0.5 text-xs">Select the period to view the dashboard report</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="max-w-full overflow-x-auto">
          <Segmented items={PERIOD_KINDS} value={kind} onChange={onKind} />
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">{children}</div>
      </div>
    </Card>
  );
}

/** Which modules the dashboard shows, with Select All / Clear / Apply. */
export function ModuleCard<T extends string>({
  options,
  selected,
  onChange,
  onApply,
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  selected: T[];
  onChange: (ids: T[]) => void;
  onApply: () => void;
}) {
  const none = selected.length === 0;
  return (
    <Card padded={false} className="filter-bar no-print mt-3 p-4">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className={TITLE}>Module Selection</h2>
        <p className="text-ink-500 text-xs">Choose which modules to display</p>
      </div>
      <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center">
        {/* the checkboxes wrap among themselves; the buttons stay beside them on wide screens */}
        <div className="flex min-w-0 flex-1 flex-wrap gap-2">
          {options.map((o) => {
            const on = selected.includes(o.id);
            return (
              <motion.label
                key={o.id}
                whileTap={{ scale: 0.96 }}
                className={cn(
                  'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] whitespace-nowrap transition-[background-color,border-color,color,box-shadow]',
                  on
                    ? 'border-brand-500 bg-brand-50 text-brand-700 ring-brand-500/15 font-semibold ring-2'
                    : 'border-line bg-surface text-ink-500 hover:border-ink-300 hover:text-ink-900',
                )}
              >
                <Checkbox
                  checked={on}
                  aria-label={o.label}
                  onCheckedChange={(v) => onChange(v ? [...selected, o.id] : selected.filter((x) => x !== o.id))}
                />
                {o.label}
              </motion.label>
            );
          })}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={() => onChange(options.map((o) => o.id))}>
            Select All
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onChange([])}>
            Clear
          </Button>
          <Button size="sm" className="min-w-[96px]" disabled={none} onClick={onApply}>
            Apply
          </Button>
        </div>
      </div>
      {none && (
        <p role="alert" className="text-danger-600 mt-2 text-xs font-medium">
          Select at least one module.
        </p>
      )}
    </Card>
  );
}

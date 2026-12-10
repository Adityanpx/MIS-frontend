'use client';

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Droplets,
  FlaskConical,
  LayoutList,
  RotateCcw,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { DateNav } from '@/components/date/date-nav';
import { DateRangePicker } from '@/components/date/date-range-picker';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { FilterField } from '../company-filter';
import {
  lastDay,
  MONTH_NAMES,
  PERIOD_KINDS,
  periodParams,
  SECTIONS,
  weeksIn,
  type OverviewFilters,
  type PeriodSel,
  type SectionId,
} from './analytics';

export interface PlantOption {
  plantId: string;
  name: string;
  type: string;
}

const SECTION_ICON: Record<SectionId, LucideIcon> = {
  treated: Droplets,
  power: Zap,
  chemicals: FlaskConical,
  inlet: ArrowDownToLine,
  outlet: ArrowUpFromLine,
};

const Divider = () => <span aria-hidden className="bg-line mx-1 hidden h-11 w-px self-end xl:block" />;

/** Apply, with a soft pulsing ring while there is something to apply. */
function ApplyButton({ pending, onClick }: { pending: boolean; onClick: () => void }) {
  return (
    <motion.div
      className="rounded-sm"
      whileHover={pending ? { y: -1 } : undefined}
      whileTap={pending ? { scale: 0.96 } : undefined}
      animate={{
        boxShadow: pending
          ? ['0 0 0 0 rgba(59,106,246,0.45)', '0 0 0 7px rgba(59,106,246,0)']
          : '0 0 0 0 rgba(59,106,246,0)',
      }}
      transition={pending ? { boxShadow: { duration: 1.4, repeat: Infinity } } : { duration: 0.2 }}
    >
      <Button className="min-w-[120px]" onClick={onClick} disabled={!pending}>
        <Check />
        Apply
      </Button>
    </motion.div>
  );
}

/**
 * Reporting period, plants and dashboard sections in one bar. Nothing changes until Apply is pressed; Apply writes
 * the choice to the URL (shareable, and the card drill-downs read the same filters).
 */
export function OverviewFilterBar({
  filters,
  plants,
  minDate,
  apply,
}: {
  filters: OverviewFilters;
  plants: PlantOption[];
  minDate: string;
  apply: (patch: Record<string, string | null>) => void;
}) {
  const last = lastDay();
  const [p, setP] = useState<PeriodSel>(filters.period);
  const [type, setType] = useState(filters.type);
  const [plant, setPlant] = useState(filters.plant);
  const [sections, setSections] = useState<SectionId[]>(filters.sections);
  const upd = (patch: Partial<PeriodSel>) => setP((x) => ({ ...x, ...patch }));
  const applied = JSON.stringify(filters);
  const [seen, setSeen] = useState(applied);
  if (seen !== applied) {
    setSeen(applied);
    setP(filters.period);
    setType(filters.type);
    setPlant(filters.plant);
    setSections(filters.sections);
  }

  // month / year choices stay between the first MIS start and the last reportable day
  const minKey = minDate.slice(0, 7);
  const lastKey = last.slice(0, 7);
  const firstYear = Number(minDate.slice(0, 4));
  const years = Array.from({ length: Number(last.slice(0, 4)) - firstYear + 1 }, (_, i) => ({
    value: String(firstYear + i),
    label: String(firstYear + i),
  }));
  const months = MONTH_NAMES.map((n, i) => {
    const k = `${p.year}-${String(i + 1).padStart(2, '0')}`;
    return { value: String(i + 1).padStart(2, '0'), label: n, disabled: k < minKey || k > lastKey };
  });
  const weeks = Array.from({ length: weeksIn(p.year, p.month) }, (_, i) => ({
    value: String(i + 1),
    label: `Week ${i + 1}`,
  }));

  const types = [...new Set(plants.map((x) => x.type))].sort();
  const plantChoices = plants.filter((x) => type === 'all' || x.type === type);

  const sectionKey = (ids: SectionId[]) =>
    SECTIONS.filter((s) => ids.includes(s.id))
      .map((s) => s.id)
      .join(',');
  const changed =
    JSON.stringify(periodParams(p)) !== JSON.stringify(periodParams(filters.period)) ||
    type !== filters.type ||
    plant !== filters.plant ||
    sectionKey(sections) !== sectionKey(filters.sections);
  const narrowed = filters.type !== 'all' || filters.plant !== 'all' || filters.sections.length !== SECTIONS.length;

  const submit = () =>
    apply({
      ...periodParams(p),
      type: type === 'all' ? null : type,
      plant: plant === 'all' ? null : plant,
      sections: sections.length === SECTIONS.length ? null : sectionKey(sections) || 'none',
    });
  const reset = () => {
    setType('all');
    setPlant('all');
    setSections(SECTIONS.map((s) => s.id));
    apply({ type: null, plant: null, sections: null });
  };

  const monthSelect = (onChange: (month: string) => void) => (
    <FilterField label="Month" className="w-[160px]">
      <Select size="sm" aria-label="Month" value={p.month} onValueChange={onChange} options={months} />
    </FilterField>
  );
  const yearSelect = (
    <FilterField label="Year" className="w-[115px]">
      <Select size="sm" aria-label="Year" value={p.year} onValueChange={(year) => upd({ year })} options={years} />
    </FilterField>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <Card padded={false} className="filter-bar no-print overflow-hidden rounded-md!">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <FilterField label="Reporting period" className="w-[180px]">
            <Select
              size="sm"
              aria-label="Reporting period"
              value={p.kind}
              onValueChange={(kind) => upd({ kind: kind as PeriodSel['kind'] })}
              options={PERIOD_KINDS.map((k) => ({ value: k.value, label: k.label }))}
            />
          </FilterField>
          {/* keyed by the period kind: its date controls slide in when the kind changes */}
          <motion.div
            key={p.kind}
            className="flex flex-wrap items-end gap-3"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            {p.kind === 'daily' && (
              <FilterField label="Date">
                <DateNav value={p.date} onChange={(date) => upd({ date })} min={minDate} max={last} />
              </FilterField>
            )}
            {p.kind === 'weekly' && (
              <>
                {monthSelect((month) => upd({ month, week: '1' }))}
                {yearSelect}
                <FilterField label="Week" className="w-[135px]">
                  <Select
                    size="sm"
                    aria-label="Week of month"
                    value={String(Math.min(Number(p.week), weeks.length))}
                    onValueChange={(week) => upd({ week })}
                    options={weeks}
                  />
                </FilterField>
              </>
            )}
            {p.kind === 'monthly' && (
              <>
                {monthSelect((month) => upd({ month }))}
                {yearSelect}
              </>
            )}
            {p.kind === 'yearly' && yearSelect}
            {p.kind === 'custom' && (
              <FilterField label="Dates">
                <DateRangePicker
                  value={{ from: p.from, to: p.to }}
                  onChange={(r) => upd({ from: r.from, to: r.to })}
                  min={minDate}
                  max={last}
                />
              </FilterField>
            )}
          </motion.div>

          <Divider />

          <FilterField label="Plant type" className="w-[180px]">
            <Select
              size="sm"
              aria-label="Plant type"
              value={type}
              onValueChange={(v) => {
                setType(v);
                setPlant('all');
              }}
              options={[{ value: 'all', label: 'All types' }, ...types.map((t) => ({ value: t, label: t }))]}
            />
          </FilterField>
          <FilterField label="Plant" className="w-[230px]">
            <Select
              size="sm"
              aria-label="Plant"
              value={plant}
              onValueChange={setPlant}
              options={[
                { value: 'all', label: 'All plants' },
                ...plantChoices.map((x) => ({ value: x.plantId, label: x.name })),
              ]}
            />
          </FilterField>

          <div className="ml-auto flex items-center gap-2">
            {narrowed && (
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
                <Button variant="secondary" onClick={reset}>
                  <RotateCcw />
                  Reset
                </Button>
              </motion.div>
            )}
            <ApplyButton pending={changed} onClick={submit} />
          </div>
        </div>

        <div className="border-line bg-canvas/60 flex flex-wrap items-end gap-x-5 gap-y-3 border-t p-4">
          <div className="flex shrink-0 items-center gap-2.5 self-start pt-1.5">
            <span className="bg-brand-50 text-brand-500 grid size-8 place-items-center rounded-sm">
              <LayoutList className="size-4" />
            </span>
            <div>
              <p className="text-ink-900 text-sm leading-tight font-semibold">Dashboard sections</p>
              <button
                type="button"
                className="text-brand-600 text-xs font-medium hover:underline"
                style={{ minHeight: 0 }}
                onClick={() => setSections(sections.length === SECTIONS.length ? [] : SECTIONS.map((s) => s.id))}
              >
                {sections.length === SECTIONS.length ? 'Clear all' : 'Select all'}
              </button>
            </div>
          </div>

          {/* four to a row, so the fifth (outlet quality) sits under the first (treated volume) */}
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {SECTIONS.map((s, i) => {
              const on = sections.includes(s.id);
              const Icon = SECTION_ICON[s.id];
              return (
                <motion.label
                  key={s.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + i * 0.05 }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  className={cn(
                    'flex h-11 cursor-pointer items-center gap-2.5 rounded-sm border px-3 text-[13px] font-medium transition-[background-color,border-color,color,box-shadow] hover:shadow-sm',
                    on
                      ? 'border-brand-500 bg-brand-50 text-brand-700'
                      : 'border-line bg-surface text-ink-700 hover:border-ink-300',
                  )}
                >
                  <Checkbox
                    checked={on}
                    aria-label={s.label}
                    onCheckedChange={(v) => setSections((x) => (v ? [...x, s.id] : x.filter((y) => y !== s.id)))}
                  />
                  <Icon className={cn('size-4 shrink-0', on ? 'text-brand-500' : 'text-ink-400')} />
                  <span className="whitespace-nowrap">{s.label}</span>
                </motion.label>
              );
            })}
          </div>

          <div className="ml-auto">
            <ApplyButton pending={changed} onClick={submit} />
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

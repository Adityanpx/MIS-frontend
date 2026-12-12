'use client';

import { RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { DateNav } from '@/components/date/date-nav';
import { DateRangePicker } from '@/components/date/date-range-picker';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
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
    <Select
      size="sm"
      className="w-[160px]"
      aria-label="Month"
      value={p.month}
      onValueChange={onChange}
      options={months}
    />
  );
  const yearSelect = (
    <Select
      size="sm"
      className="w-[115px]"
      aria-label="Year"
      value={p.year}
      onValueChange={(year) => upd({ year })}
      options={years}
    />
  );
  const applyButton = (
    <Button size="sm" className="min-w-[96px]" onClick={submit}>
      Apply
    </Button>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <Card padded={false} className="filter-bar no-print">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <Select
            size="sm"
            className="w-[180px]"
            aria-label="Reporting period"
            value={p.kind}
            onValueChange={(kind) => upd({ kind: kind as PeriodSel['kind'] })}
            options={PERIOD_KINDS.map((k) => ({ value: k.value, label: k.label }))}
          />
          {/* keyed by the period kind: its date controls slide in when the kind changes */}
          <motion.div
            key={p.kind}
            className="flex flex-wrap items-center gap-3"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {p.kind === 'daily' && (
              <DateNav value={p.date} onChange={(date) => upd({ date })} min={minDate} max={last} />
            )}
            {p.kind === 'weekly' && (
              <>
                {monthSelect((month) => upd({ month, week: '1' }))}
                {yearSelect}
                <Select
                  size="sm"
                  className="w-[135px]"
                  aria-label="Week of month"
                  value={String(Math.min(Number(p.week), weeks.length))}
                  onValueChange={(week) => upd({ week })}
                  options={weeks}
                />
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
              <DateRangePicker
                value={{ from: p.from, to: p.to }}
                onChange={(r) => upd({ from: r.from, to: r.to })}
                min={minDate}
                max={last}
              />
            )}
          </motion.div>

          {(types.length > 1 || plants.length > 1) && (
            <span aria-hidden className="bg-line mx-1 hidden h-6 w-px lg:block" />
          )}

          {/* With one plant type (or none to pick from), the type filter has nothing to do — hide it. */}
          {types.length > 1 && (
            <Select
              size="sm"
              className="w-[180px]"
              aria-label="Plant type"
              value={type}
              onValueChange={(v) => {
                setType(v);
                setPlant('all');
              }}
              options={[{ value: 'all', label: 'All types' }, ...types.map((t) => ({ value: t, label: t }))]}
            />
          )}
          {/* With a single plant in scope, there is nothing to switch between — hide the picker. */}
          {plants.length > 1 && (
            <Select
              size="sm"
              className="w-[230px]"
              aria-label="Plant"
              value={plant}
              onValueChange={setPlant}
              options={[
                { value: 'all', label: 'All plants' },
                ...plantChoices.map((x) => ({ value: x.plantId, label: x.name })),
              ]}
            />
          )}

          <div className="ml-auto flex items-center gap-2">
            {narrowed && (
              <Button size="sm" variant="secondary" onClick={reset}>
                <RotateCcw />
                Reset
              </Button>
            )}
            {applyButton}
          </div>
        </div>

        <div className="border-line flex items-center gap-3 border-t px-4 py-3">
          <span className="text-ink-900 shrink-0 text-[13px] font-semibold">Sections</span>
          {/* the checkboxes wrap among themselves on small screens; Apply stays beside them */}
          <div className="flex min-w-0 flex-1 flex-wrap gap-2">
            {SECTIONS.map((s) => {
              const on = sections.includes(s.id);
              return (
                <motion.label
                  key={s.id}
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
                    aria-label={s.label}
                    onCheckedChange={(v) => setSections((x) => (v ? [...x, s.id] : x.filter((y) => y !== s.id)))}
                  />
                  {s.label}
                </motion.label>
              );
            })}
          </div>
          <div className="shrink-0">{applyButton}</div>
        </div>
      </Card>
    </motion.div>
  );
}

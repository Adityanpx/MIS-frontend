'use client';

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

const TITLE = 'text-brand-500 text-lg font-bold tracking-tight';

export interface PlantOption {
  plantId: string;
  name: string;
  type: string;
}

/**
 * Reporting period, plant selection and dashboard sections, one card each. Nothing changes until Apply; Apply writes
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
  const submit = () =>
    apply({
      ...periodParams(p),
      type: type === 'all' ? null : type,
      plant: plant === 'all' ? null : plant,
      sections: sections.length === SECTIONS.length ? null : sectionKey(sections) || 'none',
    });
  const clearPlants = () => {
    setType('all');
    setPlant('all');
    apply({ type: null, plant: null });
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
    <motion.div
      className="filter-bar no-print space-y-4"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <Card padded={false} className="p-4 sm:px-5">
        <h2 className={TITLE}>Reporting Period</h2>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Reporting period">
            {PERIOD_KINDS.map((k) => (
              <Button
                key={k.value}
                size="sm"
                variant={p.kind === k.value ? 'primary' : 'secondary'}
                aria-pressed={p.kind === k.value}
                onClick={() => upd({ kind: k.value })}
              >
                {k.label}
              </Button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-3">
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
            {applyButton}
          </div>
        </div>
      </Card>

      <Card padded={false} className="p-4 sm:px-5">
        <h2 className={TITLE}>Plant Selection</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-ink-500 mb-1 block text-xs font-medium">Plant type</span>
            <Select
              size="sm"
              className="w-[220px]"
              aria-label="Plant type"
              value={type}
              onValueChange={(v) => {
                setType(v);
                setPlant('all');
              }}
              options={[{ value: 'all', label: 'All types' }, ...types.map((t) => ({ value: t, label: t }))]}
            />
          </label>
          <label className="block">
            <span className="text-ink-500 mb-1 block text-xs font-medium">Plant</span>
            <Select
              size="sm"
              className="w-[260px]"
              aria-label="Plant"
              value={plant}
              onValueChange={setPlant}
              options={[
                { value: 'all', label: 'All plants' },
                ...plantChoices.map((x) => ({ value: x.plantId, label: x.name })),
              ]}
            />
          </label>
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={clearPlants}>
              Clear
            </Button>
            {applyButton}
          </div>
        </div>
      </Card>

      <Card padded={false} className="p-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className={TITLE}>Dashboard Sections</h2>
            <p className="text-ink-500 mt-0.5 text-xs">Select the metric groups to display</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setSections(SECTIONS.map((x) => x.id))}>
              Select all
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setSections([])}>
              Clear
            </Button>
            {applyButton}
          </div>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SECTIONS.map((x) => {
            const on = sections.includes(x.id);
            return (
              <motion.label
                key={x.id}
                whileTap={{ scale: 0.98 }}
                className={cn(
                  'rounded-inner flex min-h-11 cursor-pointer items-center gap-2.5 border px-3 py-2 text-[13px] transition-colors',
                  on
                    ? 'border-brand-500 bg-brand-50 text-brand-700 font-semibold'
                    : 'border-line bg-surface text-ink-500 hover:border-ink-300 hover:text-ink-900',
                )}
              >
                <Checkbox
                  checked={on}
                  aria-label={x.label}
                  onCheckedChange={(v) => setSections((l) => (v ? [...l, x.id] : l.filter((y) => y !== x.id)))}
                />
                {x.label}
              </motion.label>
            );
          })}
        </div>
      </Card>
    </motion.div>
  );
}

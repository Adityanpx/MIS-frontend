'use client';

import { RotateCcw } from 'lucide-react';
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

const Divider = () => <span aria-hidden className="bg-line mx-1 hidden h-6 w-px lg:block" />;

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

  return (
    <Card padded={false} className="filter-bar no-print p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select
          size="sm"
          className="w-[180px]"
          aria-label="Reporting period"
          value={p.kind}
          onValueChange={(kind) => upd({ kind: kind as PeriodSel['kind'] })}
          options={PERIOD_KINDS.map((k) => ({ value: k.value, label: k.label }))}
        />
        {p.kind === 'daily' && <DateNav value={p.date} onChange={(date) => upd({ date })} min={minDate} max={last} />}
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

        <Divider />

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
      </div>

      <div className="border-line mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
        <span className="text-ink-900 mr-1 text-sm font-semibold">Dashboard sections</span>
        {SECTIONS.map((s) => {
          const on = sections.includes(s.id);
          return (
            <label
              key={s.id}
              className={cn(
                'flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-[13px] transition-colors',
                on ? 'border-brand-200 bg-brand-50 text-brand-700' : 'border-line bg-surface text-ink-700',
              )}
            >
              <Checkbox
                checked={on}
                aria-label={s.label}
                onCheckedChange={(v) => setSections((x) => (v ? [...x, s.id] : x.filter((y) => y !== s.id)))}
              />
              {s.label}
            </label>
          );
        })}
        <button
          type="button"
          className="text-brand-600 px-2 text-xs font-medium"
          onClick={() => setSections(sections.length === SECTIONS.length ? [] : SECTIONS.map((s) => s.id))}
        >
          {sections.length === SECTIONS.length ? 'Clear all' : 'Select all'}
        </button>
        <div className="ml-auto flex items-center gap-2">
          {narrowed && (
            <Button variant="secondary" onClick={reset}>
              <RotateCcw />
              Reset
            </Button>
          )}
          <Button className="min-w-[110px]" onClick={submit} disabled={!changed}>
            Apply
          </Button>
        </div>
      </div>
    </Card>
  );
}

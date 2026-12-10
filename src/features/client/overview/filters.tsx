'use client';

import { useState } from 'react';
import { DateNav } from '@/components/date/date-nav';
import { DateRangePicker } from '@/components/date/date-range-picker';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Segmented } from '@/components/ui/tabs';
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

function Bar({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <Card padded={false} className="no-print p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="text-ink-900 shrink-0 text-sm font-semibold lg:w-[150px] lg:pb-2">{title}</div>
        <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">{children}</div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </Card>
  );
}

/**
 * Reporting period + plant selection + dashboard sections. Nothing changes until the group's Apply is pressed;
 * Apply writes the choice to the URL (shareable, and the card drill-downs read the same filters).
 */
export function OverviewFilterBars({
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

  return (
    <div className="no-print space-y-3">
      <Bar
        title="Reporting period"
        actions={
          <Button size="sm" onClick={() => apply({ ...periodParams(p) })}>
            Apply
          </Button>
        }
      >
        <Segmented
          size="sm"
          value={p.kind}
          onChange={(kind) => upd({ kind })}
          items={PERIOD_KINDS.map((k) => ({ value: k.value, label: k.label }))}
        />
        {p.kind === 'daily' && (
          <FilterField label="Date">
            <DateNav value={p.date} onChange={(date) => upd({ date })} min={minDate} max={last} />
          </FilterField>
        )}
        {p.kind === 'weekly' && (
          <>
            <FilterField label="Month" className="w-[150px]">
              <Select
                size="sm"
                aria-label="Month"
                value={p.month}
                onValueChange={(month) => upd({ month, week: '1' })}
                options={months}
              />
            </FilterField>
            <FilterField label="Year" className="w-[100px]">
              <Select
                size="sm"
                aria-label="Year"
                value={p.year}
                onValueChange={(year) => upd({ year })}
                options={years}
              />
            </FilterField>
            <FilterField label="Week of month" className="w-[130px]">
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
            <FilterField label="Month" className="w-[150px]">
              <Select
                size="sm"
                aria-label="Month"
                value={p.month}
                onValueChange={(month) => upd({ month })}
                options={months}
              />
            </FilterField>
            <FilterField label="Year" className="w-[100px]">
              <Select
                size="sm"
                aria-label="Year"
                value={p.year}
                onValueChange={(year) => upd({ year })}
                options={years}
              />
            </FilterField>
          </>
        )}
        {p.kind === 'yearly' && (
          <FilterField label="Year" className="w-[110px]">
            <Select
              size="sm"
              aria-label="Year"
              value={p.year}
              onValueChange={(year) => upd({ year })}
              options={years}
            />
          </FilterField>
        )}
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
      </Bar>

      <Bar
        title="Plant selection"
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setType('all');
                setPlant('all');
                apply({ type: null, plant: null });
              }}
            >
              Clear
            </Button>
            <Button
              size="sm"
              onClick={() => apply({ type: type === 'all' ? null : type, plant: plant === 'all' ? null : plant })}
            >
              Apply
            </Button>
          </>
        }
      >
        <FilterField label="Plant type" className="w-[170px]">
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
        <FilterField label="Plant" className="w-[220px]">
          <Select
            size="sm"
            aria-label="Plant"
            value={plant}
            disabled={type === 'all'}
            onValueChange={setPlant}
            options={[
              { value: 'all', label: 'All plants' },
              ...plantChoices.map((x) => ({ value: x.plantId, label: x.name })),
            ]}
          />
        </FilterField>
      </Bar>

      <Bar
        title="Dashboard sections"
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setSections(SECTIONS.map((s) => s.id))}>
              Select all
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setSections([])}>
              Clear
            </Button>
            <Button
              size="sm"
              onClick={() =>
                apply({
                  sections: sections.length === SECTIONS.length ? null : sections.length ? sections.join(',') : 'none',
                })
              }
            >
              Apply
            </Button>
          </>
        }
      >
        {SECTIONS.map((s) => {
          const on = sections.includes(s.id);
          return (
            <label
              key={s.id}
              className={cn(
                'rounded-inner flex h-9 cursor-pointer items-center gap-2 border px-3 text-[13px] transition-colors',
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
      </Bar>
    </div>
  );
}

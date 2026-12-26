'use client';

import { motion } from 'motion/react';
import { useState } from 'react';
import { DateNav } from '@/components/date/date-nav';
import { DateRangePicker } from '@/components/date/date-range-picker';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { lastDay, MONTH_NAMES, PERIOD_KINDS, periodParams, weeksIn, type PeriodSel } from './analytics';
import { ModuleCard, PeriodCard } from './filter-parts';
import { groupsParam, USER_GROUPS, type PlantOverviewOption, type UserGroupId } from './plant-analytics';

/**
 * Plant-operator overview controls: reporting period, which plant (only when the user has more than one), and
 * which dashboard groups to show. Nothing changes until Apply — Apply writes the choice to the URL.
 */
export function UserOverviewFilterBar({
  period,
  plant,
  groups,
  plants,
  minDate,
  apply,
}: {
  period: PeriodSel;
  plant: string;
  groups: UserGroupId[];
  plants: PlantOverviewOption[];
  minDate: string;
  apply: (patch: Record<string, string | null>) => void;
}) {
  const last = lastDay();
  const [p, setP] = useState<PeriodSel>(period);
  const [pl, setPl] = useState(plant);
  const [gs, setGs] = useState<UserGroupId[]>(groups);
  const upd = (patch: Partial<PeriodSel>) => setP((x) => ({ ...x, ...patch }));

  const applied = JSON.stringify({ period, plant, groups });
  const [seen, setSeen] = useState(applied);
  if (seen !== applied) {
    setSeen(applied);
    setP(period);
    setPl(plant);
    setGs(groups);
  }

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

  // with nothing ticked, the period Apply leaves the modules on screen as they are
  const submit = () =>
    apply({ ...periodParams(p), plant: pl || null, ...(gs.length && { groups: groupsParam(gs) }) });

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
      <PeriodCard action={applyButton}>
        <Select
          size="sm"
          className="w-[180px]"
          aria-label="Reporting period"
          value={p.kind}
          onValueChange={(kind) => upd({ kind: kind as PeriodSel['kind'] })}
          options={PERIOD_KINDS.map((k) => ({ value: k.value, label: k.label }))}
        />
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

        {/* The plant picker only earns its place when the operator has more than one plant. */}
        {plants.length > 1 && (
          <>
            <span aria-hidden className="bg-line mx-1 hidden h-6 w-px lg:block" />
            <Select
              size="sm"
              className="w-[230px]"
              aria-label="Plant"
              value={pl || plants[0]!.plantId}
              onValueChange={setPl}
              options={plants.map((x) => ({ value: x.plantId, label: x.name }))}
            />
          </>
        )}
      </PeriodCard>

      <ModuleCard options={USER_GROUPS} selected={gs} onChange={setGs} onApply={submit} />
    </motion.div>
  );
}

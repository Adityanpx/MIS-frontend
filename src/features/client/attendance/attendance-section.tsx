'use client';

import { ClipboardList } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { fmtNum, fmtPct } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Big, ClickCard, grid, Section, StatBox } from '../overview/cards';
import { useAttendanceSummary } from './hooks';
import { ATTENDANCE_STATUSES, CATEGORY_TITLE } from './logic';
import { AttendanceRegisterDialog } from './register-dialog';
import type { AttendanceStatus, CategorySummary, StaffCategory } from './types';

const CATEGORIES: StaffCategory[] = ['Payroll', 'FTC', 'TP'];
const n0 = (v: number) => fmtNum(v, 0);

/** The selected plants added up, one block per category. */
function combine(plants: Array<{ categories: Record<StaffCategory, CategorySummary> }>, category: StaffCategory) {
  const totals = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, 0])) as Record<AttendanceStatus, number>;
  let total = 0;
  let vacant = 0;
  let recorded = 0;
  let period = 0;
  for (const p of plants) {
    const c = p.categories[category];
    total += c.total;
    vacant += c.vacantPositions;
    recorded = Math.max(recorded, c.daysRecorded);
    period = Math.max(period, c.periodDays);
    for (const s of ATTENDANCE_STATUSES) totals[s] += c.totals[s];
  }
  return { total, vacant, staff: total - vacant, totals, recorded, period };
}

/**
 * Staff Attendance on the overview: the three staff categories drawn from the daily attendance register
 * (one status per person per day). A card opens the register for marking, replacements and salary.
 */
export function AttendanceSection({
  from,
  to,
  plantIds,
  text = 'Marked attendance of the selected plants',
}: {
  from: string;
  to: string;
  plantIds?: string[];
  text?: string;
}) {
  const q = useAttendanceSummary(from, to, plantIds);
  const plants = useMemo(() => q.data?.plants ?? [], [q.data]);
  const [open, setOpen] = useState<StaffCategory | null>(null);
  const [lastOpen, setLastOpen] = useState<StaffCategory>('Payroll');

  const blocks = useMemo(() => CATEGORIES.map((c) => [c, combine(plants, c)] as const), [plants]);
  const staff = blocks.reduce((s, [, b]) => s + b.staff, 0);
  const present = blocks.reduce((s, [, b]) => s + b.totals.Present, 0);
  const absent = blocks.reduce((s, [, b]) => s + b.totals.Absent, 0);
  const manDays = blocks.reduce((s, [, b]) => s + b.totals.Present + b.totals.Absent + b.totals['On-Leave'] + b.totals['Week-Off'], 0);
  const rate = present + absent ? (100 * present) / (present + absent) : null;

  const openRegister = (c: StaffCategory) => {
    setLastOpen(c);
    setOpen(c);
  };

  return (
    <Section title="Staff Attendance" text={text}>
      {q.isLoading && !q.data ? (
        <Skeleton className="rounded-card h-48" />
      ) : q.isError && !q.data ? (
        <EmptyState
          icon={<ClipboardList />}
          title="Attendance could not be loaded"
          description={errorMessage(q.error)}
          action={<Button onClick={() => void q.refetch()}>Try again</Button>}
        />
      ) : plants.length === 0 ? (
        <p className="text-ink-500 px-1 text-sm">No live plants are selected.</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2 px-1">
            {[
              ['Total Staff', `${n0(staff)} Nos`],
              ['Total Man-days', n0(manDays)],
              ['Attendance Rate', rate === null ? '—' : fmtPct(rate, 1)],
            ].map(([label, value]) => (
              <span key={label} className="bg-brand-50 text-brand-600 rounded-full px-3.5 py-1.5 text-[13px]">
                <b className="font-semibold">{label}</b> <span className="tabular">{value}</span>
              </span>
            ))}
          </div>
          <div className={cn(grid, 'xl:grid-cols-3')}>
            {blocks.map(([category, b]) => (
              <ClickCard key={category} title={CATEGORY_TITLE[category]} onClick={() => openRegister(category)}>
                <Big value={n0(b.staff)} unit="Nos" />
                <p className="text-ink-500 mt-0.5 text-[11px]">Staff count · period end</p>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  <StatBox label="Total Staff Counts" value={n0(b.staff)} unit="Nos" />
                  <StatBox label="Vacant Positions" value={n0(b.vacant)} unit="Nos" />
                  <StatBox label="Present" value={n0(b.totals.Present)} unit="man-days" />
                  <StatBox label="Absent" value={n0(b.totals.Absent)} unit="man-days" danger={b.totals.Absent > 0} />
                  <StatBox label="On-Leave" value={n0(b.totals['On-Leave'])} unit="man-days" />
                  <StatBox label="Week-Off" value={n0(b.totals['Week-Off'])} unit="man-days" />
                </div>
                <p className="text-ink-500 mt-2 text-[11px]">
                  {b.recorded ? `${b.recorded} of ${b.period} days recorded` : 'No attendance recorded in this period'}
                </p>
                <p className="text-brand-500 mt-2 text-xs font-semibold">{category} Attendance Register →</p>
              </ClickCard>
            ))}
          </div>
        </>
      )}
      <AttendanceRegisterDialog
        open={open !== null}
        onOpenChange={(o) => !o && setOpen(null)}
        plants={plants.map((p) => ({ plantId: p.plantId, name: p.name }))}
        plantId={plants[0]?.plantId}
        category={open ?? lastOpen}
      />
    </Section>
  );
}


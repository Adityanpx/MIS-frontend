'use client';

import { Factory } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Skeleton, Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useQueryState } from '../company-filter';
import { useOverview } from '../engine-queries';
import { parseFilters, resolvePeriod } from './analytics';
import {
  parseGroups,
  usePlantAnalytics,
  type PlantExpenses,
  type PlantSafetyRow,
  type PlantStaffRow,
  type PlantStatCard,
  type UserGroupId,
} from './plant-analytics';
import { UserOverviewFilterBar } from './user-filters';

function greeting(): string {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(new Date()),
  );
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const TITLE = 'text-brand-500 text-xl font-bold tracking-tight';

function GroupHead({ title, text }: { title: string; text: string }) {
  return (
    <div className="mt-8 mb-3 px-1">
      <h2 className={TITLE}>{title}</h2>
      <p className="text-ink-500 mt-0.5 text-xs">{text}</p>
    </div>
  );
}

/** One label → value line inside a card's breakdown. */
function Row({ label, value, danger }: { label: string; value: ReactNode; danger?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-ink-500">{label}</span>
      <b className={cn('tabular text-right', danger ? 'text-danger-600' : 'text-ink-900')}>{value}</b>
    </div>
  );
}

/** The shell every card shares: title, a big headline figure with its unit, then the breakdown rows. */
function CardShell({
  title,
  big,
  unit,
  children,
}: {
  title: string;
  big: ReactNode;
  unit: string;
  children: ReactNode;
}) {
  return (
    <Card padded={false} className="h-full p-4 sm:px-5">
      <h3 className="text-ink-700 text-sm font-semibold">{title}</h3>
      <p className="text-ink-900 tabular mt-1.5 text-2xl font-bold tracking-tight">
        {big} {unit && <span className="text-ink-500 text-sm font-medium">({unit})</span>}
      </p>
      <div className="border-line mt-2 grid gap-y-1 border-t pt-2 text-[12px]">{children}</div>
    </Card>
  );
}

const fv = (v: number | null, decimals: number, unit: string) =>
  v === null ? '—' : `${fmtNum(v, decimals)}${unit ? ` ${unit}` : ''}`;

/** Key / Quality / Chemicals card: value + Standard / Average / Minimum / Maximum / Limit Reached. */
function StatCardView({ c }: { c: PlantStatCard }) {
  const d = c.decimals;
  const u = c.unit === 'value' ? '' : c.unit;
  return (
    <CardShell title={c.name} big={c.value === null ? '—' : fmtNum(c.value, d)} unit={u}>
      {c.standard !== null && <Row label="Standard" value={fv(c.standard, d, u)} />}
      <Row label="Average" value={fv(c.avg, d, u)} />
      <Row label="Minimum" value={fv(c.min, d, u)} />
      <Row label="Maximum" value={fv(c.max, d, u)} />
      <Row
        label="Limit Reached / Exceeded"
        value={`${c.exceedDays} day${c.exceedDays === 1 ? '' : 's'}`}
        danger={c.exceedDays > 0}
      />
    </CardShell>
  );
}

function StaffCardView({ r }: { r: PlantStaffRow }) {
  const n = (v: number | null) => (v === null ? '—' : fmtNum(v, 0));
  return (
    <CardShell title={r.name} big={n(r.total)} unit="Nos">
      <Row label="Total" value={n(r.total)} />
      <Row label="Vacant" value={n(r.vacant)} danger={(r.vacant ?? 0) > 0} />
      <Row label="On-Leave" value={n(r.leave)} />
      <Row label="Absent" value={n(r.absent)} danger={(r.absent ?? 0) > 0} />
    </CardShell>
  );
}

function SafetyCardView({ r }: { r: PlantSafetyRow }) {
  return (
    <CardShell title={r.name} big={r.available === null ? '—' : fmtNum(r.available, 0)} unit={r.unit}>
      {r.standard !== null && <Row label="Standard" value={fv(r.standard, 0, r.unit)} />}
      <Row label="Average" value={fv(r.avg, 0, r.unit)} />
      <Row label="Minimum" value={fv(r.min, 0, r.unit)} />
      <Row label="Maximum" value={fv(r.max, 0, r.unit)} />
    </CardShell>
  );
}

function ExpenseCardView({ e }: { e: PlantExpenses }) {
  const money = (v: number | null) => (v === null ? '—' : `₹ ${fmtNum(v, 0)}`);
  return (
    <CardShell title="Today's Expense Amount" big={e.amount === null ? '—' : `₹ ${fmtNum(e.amount, 0)}`} unit="">
      <Row label="Expense Description" value={e.description ?? '—'} />
      {e.standard !== null && <Row label="Standard" value={money(e.standard)} />}
      <Row label="Average" value={money(e.avg)} />
      <Row label="Minimum" value={money(e.min)} />
      <Row label="Maximum" value={money(e.max)} />
    </CardShell>
  );
}

const grid = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-4';

/**
 * Plant-operator home: one plant's full on-site picture for the chosen period, grouped exactly like the
 * site dashboard — Key Monitoring, Quality Control, Chemicals, Staff, Safety, Local Expenses. Every card
 * carries its own Standard / Average / Minimum / Maximum / Limit-reached, the same way the printed MIS does.
 */
export function UserOverviewView() {
  const { profile } = useClientAuth();
  const home = useOverview();
  const { get, set } = useQueryState();
  const f = useMemo(() => parseFilters(get), [get]);
  const groups = useMemo(() => parseGroups(get), [get]);
  const period = useMemo(() => resolvePeriod(f.period), [f.period]);
  const plantId = f.plant === 'all' ? undefined : f.plant;
  const q = usePlantAnalytics(period.from, period.to, plantId);

  const data = q.data;
  const g = data?.groups;
  const show = (id: UserGroupId) => groups.includes(id);
  const minDate = useMemo(
    () => (home.data?.plants ?? []).map((p) => p.misStart).sort()[0] ?? `${new Date().getFullYear() - 2}-01-01`,
    [home.data],
  );
  const first = profile?.user.name.split(' ')[0] ?? '';
  const quality = [...(g?.inlet ?? []), ...(g?.outlet ?? [])];

  return (
    <>
      <PageHeader
        title={`${greeting()}${first ? `, ${first}` : ''}`}
        subtitle={
          data?.plant ? `${data.plant.name} · ${period.name} · ${period.dates}` : (profile?.tenant.displayName ?? '')
        }
        badge={q.isFetching && q.data ? <Spinner className="size-4" /> : undefined}
      />

      <UserOverviewFilterBar
        period={f.period}
        plant={f.plant === 'all' ? '' : f.plant}
        groups={groups}
        plants={data?.plants ?? []}
        minDate={minDate}
        apply={(patch) => set(patch)}
      />

      {q.isLoading && !q.data ? (
        <div className="mt-6 space-y-4">
          <Skeleton className="rounded-card h-40" />
          <Skeleton className="rounded-card h-64" />
        </div>
      ) : q.isError && !q.data ? (
        <Card className="mt-6">
          <EmptyState
            icon={<Factory />}
            title="The overview could not be loaded"
            description={errorMessage(q.error)}
            action={<Button onClick={() => void q.refetch()}>Try again</Button>}
          />
        </Card>
      ) : !g ? (
        <Card className="mt-6">
          <EmptyState
            icon={<Factory />}
            title="Nothing to show"
            description="No data for this plant and period. Change the reporting period and try again."
          />
        </Card>
      ) : (
        <div className={cn('transition-opacity duration-300', q.isPlaceholderData && 'opacity-60')}>
          {show('key') && g.key.length > 0 && (
            <>
              <GroupHead
                title="Key Monitoring Parameters"
                text={`Daily figures for ${period.name} · ${period.dates}`}
              />
              <div className={grid}>
                {g.key.map((c) => (
                  <StatCardView key={c.code} c={c} />
                ))}
              </div>
            </>
          )}

          {show('quality') && quality.length > 0 && (
            <>
              <GroupHead title="Quality Control" text="Inlet and outlet quality parameters (period average)" />
              <div className={grid}>
                {quality.map((c) => (
                  <StatCardView key={c.code} c={c} />
                ))}
              </div>
            </>
          )}

          {show('chemicals') && g.chemicals.length > 0 && (
            <>
              <GroupHead title="Chemicals & Consumables" text="Consumption against the contracted standard" />
              <div className={grid}>
                {g.chemicals.map((c) => (
                  <StatCardView key={c.code} c={c} />
                ))}
              </div>
            </>
          )}

          {show('staff') && g.staff.length > 0 && (
            <>
              <GroupHead title="Staff Attendance" text="Strength, vacancies, leave and absence" />
              <div className={grid}>
                {g.staff.map((r) => (
                  <StaffCardView key={r.code} r={r} />
                ))}
              </div>
            </>
          )}

          {show('safety') && g.safety.length > 0 && (
            <>
              <GroupHead title="Safety Items" text="Available against the required standard" />
              <div className={grid}>
                {g.safety.map((r) => (
                  <SafetyCardView key={r.code} r={r} />
                ))}
              </div>
            </>
          )}

          {show('expenses') && g.expenses && (
            <>
              <GroupHead title="Local Site Expenses" text="Site cash expenses for the period" />
              <div className={grid}>
                <ExpenseCardView e={g.expenses} />
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

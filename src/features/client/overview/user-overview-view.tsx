'use client';

import { Factory } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { Big, ClickCard, grid, GroupHead, StatBox, StatCardView, Subtitle } from './cards';
import { PlantDetailModal } from './plant-detail-modal';
import { StatutoryComplianceSection } from './statutory-compliance';
import { MaintenanceSections } from '../maintenance/maintenance-sections';
import { BillingSummarySection } from '../om-billing/billing-summary';
import { useOmSummary } from '../om-billing/hooks';
import {
  parseGroups,
  usePlantAnalytics,
  type DailyReq,
  type PlantExpenses,
  type PlantSafetyRow,
  type PlantStaffRow,
  type UserGroupId,
} from './plant-analytics';
import { UserOverviewFilterBar } from './user-filters';

function greeting(): string {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(new Date()),
  );
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function StaffCardView({ r, onOpen }: { r: PlantStaffRow; onOpen: () => void }) {
  const n = (v: number | null) => (v === null ? '—' : fmtNum(v, 0));
  return (
    <ClickCard title={r.name} onClick={onOpen}>
      <Big value={n(r.present)} unit="Nos" />
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <StatBox label="Total" value={n(r.total)} unit="Nos" />
        <StatBox label="Vacant" value={n(r.vacant)} unit="Nos" />
        <StatBox label="On-Leave" value={n(r.leave)} unit="Nos" />
        <StatBox label="Absent" value={n(r.absent)} unit="Nos" danger />
      </div>
    </ClickCard>
  );
}

function SafetyCardView({ r, onOpen }: { r: PlantSafetyRow; onOpen: () => void }) {
  const n = (v: number | null) => (v === null ? '—' : fmtNum(v, 0));
  return (
    <ClickCard title={r.name} onClick={onOpen}>
      <Big value={n(r.available)} unit={r.unit} />
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <StatBox label="Standard" value={n(r.standard)} unit={r.unit} />
        <StatBox label="Average" value={n(r.avg)} unit={r.unit} />
        <StatBox label="Minimum" value={n(r.min)} unit={r.unit} />
        <StatBox label="Maximum" value={n(r.max)} unit={r.unit} />
      </div>
    </ClickCard>
  );
}

function ExpenseCardView({ e, onOpen }: { e: PlantExpenses; onOpen: () => void }) {
  const m = (v: number | null) => (v === null ? '—' : `₹ ${fmtNum(v, 0)}`);
  return (
    <ClickCard title="Expense Amount" onClick={onOpen}>
      <Big value={`₹ ${fmtNum(e.total, 0)}`} unit="" />
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <StatBox label="Expense Description" value={e.description ?? '—'} wide />
        <StatBox label="Standard" value={m(e.standard)} />
        <StatBox label="Average" value={m(e.avg)} />
        <StatBox label="Minimum" value={m(e.min)} />
        <StatBox label="Maximum" value={m(e.max)} />
      </div>
    </ClickCard>
  );
}

/**
 * Plant-operator home: one plant's full on-site picture for the chosen period, grouped like the site
 * dashboard — Key Monitoring, Quality Control, Chemicals, Staff, Safety, Local Expenses. Each card shows
 * its Standard / Average / Minimum / Maximum / Limit-reached and opens a day-by-day detail popup on click.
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
  const omQuery = useMemo(() => ({
    plantId: plantId ?? undefined,
    from: period.from,
    to: period.to,
  }), [plantId, period.from, period.to]);
  const omSummary = useOmSummary(omQuery);

  const data = q.data;
  const g = data?.groups;
  const show = (id: UserGroupId) => groups.includes(id);
  const minDate = useMemo(
    () => (home.data?.plants ?? []).map((p) => p.misStart).sort()[0] ?? `${new Date().getFullYear() - 2}-01-01`,
    [home.data],
  );
  const first = profile?.user.name.split(' ')[0] ?? '';

  // Maintenance has its own records, so it shows even for a period with no logsheet figures.
  const maintenance = data?.plant && (
    <MaintenanceSections
      period={f.period}
      plantIds={[data.plant.plantId]}
      showBreakdown={show('breakdown')}
      showPreventive={show('preventive')}
    />
  );

  // The day-by-day detail popup for the clicked card.
  const [detail, setDetail] = useState<DailyReq | null>(null);
  const open = (kind: DailyReq['kind'], code: string) =>
    setDetail({ from: period.from, to: period.to, plantId: data?.plant?.plantId, kind, code });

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
        <>
          <Card className="mt-6">
            <EmptyState
              icon={<Factory />}
              title="Nothing to show"
              description="No data for this plant and period. Change the reporting period and try again."
            />
          </Card>
          {maintenance}
        </>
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
                  <StatCardView key={c.code} c={c} onOpen={() => open('key', c.code)} />
                ))}
              </div>
            </>
          )}

          {show('quality') && (g.inlet.length > 0 || g.outlet.length > 0) && (
            <>
              <GroupHead title="Quality Control" text="Inlet and outlet quality parameters (period average)" />
              {g.inlet.length > 0 && (
                <>
                  <Subtitle>Inlet Parameters</Subtitle>
                  <div className={grid}>
                    {g.inlet.map((c) => (
                      <StatCardView key={c.code} c={c} onOpen={() => open('quality', c.code)} />
                    ))}
                  </div>
                </>
              )}
              {g.outlet.length > 0 && (
                <>
                  <Subtitle>Outlet Parameters</Subtitle>
                  <div className={grid}>
                    {g.outlet.map((c) => (
                      <StatCardView key={c.code} c={c} onOpen={() => open('quality', c.code)} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {show('chemicals') && g.chemicals.length > 0 && (
            <>
              <GroupHead title="Chemicals & Consumables" text="Consumption against the contracted standard" />
              <div className={grid}>
                {g.chemicals.map((c) => (
                  <StatCardView key={c.code} c={c} onOpen={() => open('chemical', c.code)} />
                ))}
              </div>
            </>
          )}

          {show('staff') && g.staff.length > 0 && (
            <>
              <GroupHead title="Staff Attendance" text="Strength, vacancies, leave and absence" />
              <div className={grid}>
                {g.staff.map((r) => (
                  <StaffCardView key={r.code} r={r} onOpen={() => open('staff', r.code)} />
                ))}
              </div>
            </>
          )}

          {show('safety') && g.safety.length > 0 && (
            <>
              <GroupHead title="Safety Items" text="Available against the required standard" />
              <div className={grid}>
                {g.safety.map((r) => (
                  <SafetyCardView key={r.code} r={r} onOpen={() => open('safety', r.code)} />
                ))}
              </div>
            </>
          )}

          {maintenance}

          {show('expenses') && g.expenses && (
            <>
              <GroupHead title="Local Site Expenses" text="Site cash expenses for the period" />
              <div className={grid}>
                <ExpenseCardView e={g.expenses} onOpen={() => open('expense', 'EXPENSE')} />
              </div>
            </>
          )}

          {show('statutory') && data?.plant && (
            <>
              <GroupHead
                title="Statutory Compliance"
                text="Bank Guarantee, Insurance, CTO, CTE, Labour Licence and Factory Licence expiry tracking"
              />
              <StatutoryComplianceSection plantId={data.plant.plantId} />
            </>
          )}

          {show('billing') && (
            <>
              <GroupHead
                title="Billing & Payment"
                text="O&M contract billing summary, aging and balance tracking"
              />
              <BillingSummarySection
                summary={omSummary.data}
                loading={omSummary.isLoading}
                error={omSummary.isError}
                query={omQuery}
              />
            </>
          )}
        </div>
      )}

      <PlantDetailModal req={detail} onOpenChange={(o) => !o && setDetail(null)} />
    </>
  );
}

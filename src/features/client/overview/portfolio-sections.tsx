'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useDaily, type OverviewFilters, type PlantAnalytics } from './analytics';
import { Big, ClickCard, grid, GroupHead, StatBox, StatCardView, Subtitle } from './cards';
import { fmtNum } from '@/lib/format';
import { DetailModal } from './plant-detail-modal';
import { portfolioCards, type PlantSection, type PortfolioCard, type StaffPortfolioCard } from './portfolio-cards';

const KINDS = ['treated', 'power', 'dg', 'biogas', 'chemical', 'inlet', 'outlet', 'staff', 'safety', 'expense'];
const num = (v: number | null) => (v === null ? '—' : fmtNum(v, 0));
const money = (v: number | null) => (v === null ? '—' : `₹ ${fmtNum(v, 0)}`);

/** Period totals and water quality of the selected plants. Every card opens its day-by-day popup. */
export function PortfolioSections({
  f,
  plants,
  from,
  to,
  dates,
  maintenance,
}: {
  f: OverviewFilters;
  plants: PlantAnalytics[];
  from: string;
  to: string;
  dates: string;
  /** Breakdown and preventive maintenance, shown between safety items and expenses. */
  maintenance?: ReactNode;
}) {
  const q = useDaily({ from, to, kinds: KINDS });
  const cards = useMemo(() => (q.data ? portfolioCards(q.data, plants) : null), [q.data, plants]);
  const [detail, setDetail] = useState<{ data: PortfolioCard['detail']; sections: PlantSection[] } | null>(null);
  const has = (s: string) => f.sections.includes(s as never);

  const elsewhere = ['breakdown', 'preventive', 'statutory', 'billing'];
  if (!f.sections.some((s) => !elsewhere.includes(s))) return <>{maintenance}</>;
  if (!cards)
    return q.isError ? (
      <Card className="mt-6">
        <EmptyState
          title="The period figures could not be loaded"
          description={errorMessage(q.error)}
          action={<Button onClick={() => void q.refetch()}>Try again</Button>}
        />
      </Card>
    ) : (
      <Skeleton className="rounded-card mt-6 h-64" />
    );

  const view = (c: PortfolioCard) => <StatCardView key={c.card.code} c={c.card} onOpen={() => setDetail({ data: c.detail, sections: c.plantSections })} />;
  const open = (c: { detail: PortfolioCard['detail']; plantSections: PlantSection[] }) =>
    setDetail({ data: c.detail, sections: c.plantSections });
  const staffView = (r: StaffPortfolioCard) => (
    <ClickCard key={r.code} title={r.name} onClick={() => open(r)}>
      <Big value={num(r.present)} unit="Nos" />
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <StatBox label="Total" value={num(r.total)} unit="Nos" />
        <StatBox label="Vacant" value={num(r.vacant)} unit="Nos" />
        <StatBox label="On-Leave" value={num(r.leave)} unit="Nos" />
        <StatBox label="Absent" value={num(r.absent)} unit="Nos" danger />
      </div>
    </ClickCard>
  );
  const expense = cards.expense;
  const keyCards = [cards.treated, cards.power, cards.dg, cards.biogas];

  return (
    <div className={cn('transition-opacity duration-300', q.isPlaceholderData && 'opacity-60')}>
      {has('key') && (
        <>
          <GroupHead title="Key Monitoring Parameters" text={`Performance totals for the selected plants · ${dates}`} />
          <div className={grid}>{keyCards.map(view)}</div>
        </>
      )}

      {has('quality') && (
        <>
          <GroupHead
            title="Quality Control"
            text="Inlet and outlet quality indicators (period average) for the selected plants"
          />
          {(['inlet', 'outlet'] as const).map((side) => (
            <div key={side}>
              <Subtitle>{side === 'inlet' ? 'Inlet Quality Parameters' : 'Outlet Quality Parameters'}</Subtitle>
              {cards[side].length === 0 ? (
                <p className="text-ink-500 px-1 text-sm">No readings for this period.</p>
              ) : (
                <div className={grid}>{cards[side].map(view)}</div>
              )}
            </div>
          ))}
        </>
      )}

      {has('chemicals') && (
        <>
          <GroupHead title="Chemicals & Consumables" text="Quantities consumed in the period by the selected plants" />
          {cards.chemicals.length === 0 ? (
            <p className="text-ink-500 px-1 text-sm">No chemical consumption recorded.</p>
          ) : (
            <div className={grid}>{cards.chemicals.map(view)}</div>
          )}
        </>
      )}

      {has('staff') && (
        <>
          <GroupHead title="Staff Attendance" text="Average daily attendance of the selected plants' staff" />
          {cards.staff.length === 0 ? (
            <p className="text-ink-500 px-1 text-sm">No attendance recorded for this period.</p>
          ) : (
            <div className={grid}>{cards.staff.map(staffView)}</div>
          )}
        </>
      )}

      {has('safety') && (
        <>
          <GroupHead title="Safety Items" text="Average safety items available at the selected plants" />
          {cards.safety.length === 0 ? (
            <p className="text-ink-500 px-1 text-sm">No safety items recorded for this period.</p>
          ) : (
            <div className={grid}>{cards.safety.map(view)}</div>
          )}
        </>
      )}

      {maintenance}

      {has('expenses') && (
        <>
          <GroupHead title="Local Site Expenses" text="Cash spent at the selected plants in the period" />
          {!expense ? (
            <p className="text-ink-500 px-1 text-sm">No expenses recorded for this period.</p>
          ) : (
            <div className={grid}>
              <ClickCard title={expense.card.name} onClick={() => open(expense)}>
                <Big value={money(expense.card.value)} unit="" />
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  <StatBox label="Expense Description" value={expense.note ?? '—'} wide />
                  <StatBox label="Standard" value={money(expense.card.standard)} />
                  <StatBox label="Average" value={money(expense.card.avg)} />
                  <StatBox label="Minimum" value={money(expense.card.min)} />
                  <StatBox label="Maximum" value={money(expense.card.max)} />
                </div>
              </ClickCard>
            </div>
          )}
        </>
      )}

      <DetailModal open={detail !== null} data={detail?.data ?? null} plantSections={detail?.sections} onOpenChange={(o) => !o && setDetail(null)} />
    </div>
  );
}

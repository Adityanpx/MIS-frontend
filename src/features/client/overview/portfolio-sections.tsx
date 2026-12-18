'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useDaily, type OverviewFilters, type PlantAnalytics } from './analytics';
import { grid, GroupHead, StatCardView, Subtitle } from './cards';
import { DetailModal } from './plant-detail-modal';
import { portfolioCards, type PlantSection, type PortfolioCard } from './portfolio-cards';

const KINDS = ['treated', 'power', 'biogas', 'chemical', 'inlet', 'outlet'];

/** Period totals and water quality of the selected plants. Every card opens its day-by-day popup. */
export function PortfolioSections({
  f,
  plants,
  from,
  to,
  dates,
}: {
  f: OverviewFilters;
  plants: PlantAnalytics[];
  from: string;
  to: string;
  dates: string;
}) {
  const q = useDaily({ from, to, kinds: KINDS });
  const cards = useMemo(() => (q.data ? portfolioCards(q.data, plants) : null), [q.data, plants]);
  const [detail, setDetail] = useState<{ data: PortfolioCard['detail']; sections: PlantSection[] } | null>(null);
  const has = (s: string) => f.sections.includes(s as never);

  if (!f.sections.length) return null;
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
  const totals = [has('treated') && cards.treated, has('power') && cards.power, has('biogas') && cards.biogas].filter(
    (c): c is PortfolioCard => !!c,
  );

  return (
    <div className={cn('transition-opacity duration-300', q.isPlaceholderData && 'opacity-60')}>
      {(totals.length > 0 || has('chemicals')) && (
        <>
          <GroupHead title="Period Totals" text={`Performance totals for the selected plants · ${dates}`} />
          {totals.length > 0 && <div className={grid}>{totals.map(view)}</div>}
          {has('chemicals') && (
            <>
              <Subtitle>Total Chemical Quantities Consumed</Subtitle>
              {cards.chemicals.length === 0 ? (
                <p className="text-ink-500 px-1 text-sm">No chemical consumption recorded.</p>
              ) : (
                <div className={grid}>{cards.chemicals.map(view)}</div>
              )}
            </>
          )}
        </>
      )}

      {(has('inlet') || has('outlet')) && (
        <>
          <GroupHead
            title="Water Quality Overview"
            text="Inlet and outlet quality indicators (period average) for the selected plants"
          />
          {(['inlet', 'outlet'] as const).filter(has).map((side) => (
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

      <DetailModal open={detail !== null} data={detail?.data ?? null} plantSections={detail?.sections} onOpenChange={(o) => !o && setDetail(null)} />
    </div>
  );
}

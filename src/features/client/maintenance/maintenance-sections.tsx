'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import type { PeriodSel } from '../overview/analytics';
import { Big, grid, Section, StatBox } from '../overview/cards';
import {
  ActionForm, ActionReadView, actionsOf, BreakdownForm, DetailView, HistoryView, IncidentReadView, inPeriod, StatusView,
} from './breakdown';
import { EquipmentForm, RegisterView, RequestsView, ReviewView } from './equipment';
import { useMaintenance, usePermissions } from './hooks';
import { breakdownCards, maintenanceRange, missedRows, type MetricCard } from './logic';
import { pmFilter, pmInPeriod, PmCopyView, PmEditView, PmNewView, PmPlanView, PmRegisterView } from './preventive';
import type { MaintenanceData } from './types';
import type { PmMetric, View, ViewProps } from './views';

const CARD = 'rounded-card border-line bg-surface hover:border-brand-300 hover:shadow-card block w-full cursor-pointer border p-4 text-left transition-[border-color,box-shadow]';
const CARD_TITLE = 'text-[13px] font-bold tracking-[.01em] text-[#E97132]';
const cardGrid = 'grid gap-3 md:grid-cols-2 xl:grid-cols-3';

function title(v: View): string {
  switch (v.kind) {
    case 'detail': return v.sub ? `${METRIC_TITLE[v.metric]} · ${v.sub}` : METRIC_TITLE[v.metric];
    case 'incidentRead': return 'Breakdown Details';
    case 'actionRead': return 'Follow-Up Action Details';
    case 'status': return 'Status Update';
    case 'breakdown': return v.id ? 'Update Breakdown' : 'Add Breakdown';
    case 'action': return v.id ? 'Update Follow-Up Action' : 'Add Follow-Up Action';
    case 'history': return 'Equipment Repair History';
    case 'register': return 'Equipment Register';
    case 'equipment': return v.id ? 'Edit Equipment' : 'Add Equipment';
    case 'requests': return 'Approval Requests';
    case 'review': return 'Review Equipment Request';
    case 'pmRegister': return 'PM Register';
    case 'pmPlan': return PM_TITLE[v.metric];
    case 'pmEdit': return 'Update PM Action';
    case 'pmNew': return 'Add Equipment';
    case 'pmCopy': return 'Copy Source Plan';
  }
}
const METRIC_TITLE = {
  incidents: 'Total Breakdowns Reported', open: 'Open Breakdowns', downtime: 'Downtime Hours', mttr: 'Mean Restoration Time',
  cost: 'Maintenance Cost', overdue: 'Overdue Actions',
} as const;
const PM_TITLE: Record<PmMetric, string> = {
  all: 'PM Plan', completed: 'Completed Actions', rate: 'Completion Rate', upcoming: 'Upcoming Scheduled Actions',
  overdue: 'Overdue Actions', missed: 'Missed / Not Completed Actions',
};

function body(v: View, p: ViewProps) {
  switch (v.kind) {
    case 'detail': return <DetailView {...p} metric={v.metric} sub={v.sub} />;
    case 'incidentRead': return <IncidentReadView {...p} id={v.id} back={v.back} />;
    case 'actionRead': return <ActionReadView {...p} id={v.id} back={v.back} />;
    case 'status': return <StatusView {...p} />;
    case 'breakdown': return <BreakdownForm key={v.id ?? 'new'} {...p} id={v.id} />;
    case 'action': return <ActionForm {...p} id={v.id} breakdownId={v.breakdownId} from={v.from} />;
    case 'history': return <HistoryView {...p} equipmentId={v.equipmentId} />;
    case 'register': return <RegisterView {...p} />;
    case 'equipment': return <EquipmentForm {...p} id={v.id} />;
    case 'requests': return <RequestsView {...p} />;
    case 'review': return <ReviewView {...p} id={v.id} />;
    case 'pmRegister': return <PmRegisterView {...p} />;
    case 'pmPlan': return <PmPlanView key={v.metric} {...p} metric={v.metric} />;
    case 'pmEdit': return <PmEditView {...p} id={v.key} />;
    case 'pmNew': return <PmNewView {...p} />;
    case 'pmCopy': return <PmCopyView {...p} />;
  }
}

function BreakdownCardView({ c, onOpen }: { c: MetricCard; onOpen: (sub: string | null) => void }) {
  return (
    <div className="rounded-card border-line bg-surface border p-4">
      <button type="button" className="block w-full cursor-pointer text-left" onClick={() => onOpen(null)}>
        <h3 className={CARD_TITLE}>{c.title}</h3>
        <Big value={c.value} unit={c.unit} />
      </button>
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        {c.subs.map(([name, value, unit]) => (
          <button key={name} type="button" className="hover:ring-brand-300 cursor-pointer rounded-lg text-left hover:ring-1" onClick={() => onOpen(name)}>
            <StatBox label={name} value={value} unit={unit} />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Breakdown and preventive maintenance inside the overview, following the client's dashboard: cards for the
 * reporting period, everything else in popups.
 */
export function MaintenanceSections({
  period, plantIds, showBreakdown, showPreventive,
}: {
  period: PeriodSel; plantIds: string[]; showBreakdown: boolean; showPreventive: boolean;
}) {
  const q = useMaintenance();
  const can = usePermissions();
  const [view, setView] = useState<View | null>(null);
  const range = useMemo(() => maintenanceRange(period), [period]);
  const key = plantIds.join(',');

  const data = useMemo<MaintenanceData | null>(() => {
    if (!q.data) return null;
    const ids = new Set(key.split(','));
    const mine = <T extends { plantId: string }>(rows: T[]) => rows.filter((r) => ids.has(r.plantId));
    const d = q.data;
    const pmTasks = mine(d.pmTasks);
    const taskIds = new Set(pmTasks.map((t) => t.id));
    return {
      plants: d.plants.filter((p) => ids.has(p.id)), equipment: mine(d.equipment), breakdowns: mine(d.breakdowns),
      actions: mine(d.actions), requests: mine(d.requests), pmTasks, pmUpdates: d.pmUpdates.filter((u) => taskIds.has(u.taskId)),
    };
  }, [q.data, key]);

  const figures = useMemo(() => {
    if (!data) return null;
    const rows = inPeriod(data, range);
    const planned = pmInPeriod(data, range);
    const total = pmFilter(planned, 'all').length;
    const done = pmFilter(planned, 'completed').length;
    const rate = total ? Math.round((done / total) * 100) : 0;
    const pm: Array<[PmMetric, string, string | number, string]> = [
      ['all', 'Total Planned Actions (Nos)', total, 'View action details'],
      ['completed', 'Total Completed Actions (Nos)', done, 'View action details'],
      ['rate', 'Completion Rate', `${rate}%`, `${done} of ${total} actions`],
      ['upcoming', 'Upcoming Scheduled Actions (Nos)', pmFilter(planned, 'upcoming').length, 'View action details'],
      ['overdue', 'Overdue Actions', pmFilter(planned, 'overdue').length, 'View action details'],
      ['missed', 'Missed / Not Completed', missedRows(data.pmTasks, data.pmUpdates, range.from, range.to).length, 'View action details'],
    ];
    return { breakdown: breakdownCards(rows, actionsOf(data.actions, rows)), pm };
  }, [data, range]);

  if (!showBreakdown && !showPreventive) return null;
  if (!data || !figures) {
    return q.isError ? (
      <Card className="mt-6">
        <EmptyState title="Maintenance could not be loaded" description={errorMessage(q.error)} action={<Button onClick={() => void q.refetch()}>Try again</Button>} />
      </Card>
    ) : <Skeleton className="rounded-card mt-6 h-64" />;
  }

  const records = data.plants.some((p) => can.records(p.id));
  const works = data.plants.some((p) => can.works(p.id));
  const top = (text: string, v: View, primary = false) => (
    <Button size="sm" variant={primary ? undefined : 'secondary'} onClick={() => setView(v)}>{text}</Button>
  );

  return (
    <>
      {showBreakdown && (
        <Section
          title="Breakdown Maintenance"
          text="Select a card for incident details."
          actions={
            <>
              {records && top('Add Breakdown', { kind: 'breakdown' }, true)}
              {top('Status Update', { kind: 'status' })}
              {top('Equipment History', { kind: 'history' })}
              {top('Equipment Register', { kind: 'register' })}
            </>
          }
        >
          <div className={cardGrid}>
            {figures.breakdown.map((c) => <BreakdownCardView key={c.key} c={c} onOpen={(sub) => setView({ kind: 'detail', metric: c.key, sub })} />)}
          </div>
        </Section>
      )}
      {showPreventive && (
        <Section
          title="Preventive Maintenance"
          text="Planned inspections and servicing."
          actions={
            <>
              {top('PM Register', { kind: 'pmRegister' }, true)}
              {top('PM Plan', { kind: 'pmPlan', metric: 'all' })}
              {works && top('Add Equipment', { kind: 'pmNew' })}
            </>
          }
        >
          <div className={grid.replace('xl:grid-cols-4', 'xl:grid-cols-3')}>
            {figures.pm.map(([metric, name, value, caption]) => (
              <button key={metric} type="button" className={CARD} onClick={() => setView({ kind: 'pmPlan', metric })}>
                <h3 className={CARD_TITLE}>{name}</h3>
                <Big value={value} unit="" />
                <p className="text-ink-500 mt-1 text-xs">{caption}</p>
              </button>
            ))}
          </div>
        </Section>
      )}
      <Modal
        open={view !== null}
        onOpenChange={(o) => !o && setView(null)}
        size="2xl"
        title={view ? <span className="text-[22px] font-bold text-[#174bff]">{title(view)}</span> : ''}
      >
        {view && <div className="max-h-[72vh] overflow-y-auto pr-1">{body(view, { data, range, go: setView })}</div>}
      </Modal>
    </>
  );
}

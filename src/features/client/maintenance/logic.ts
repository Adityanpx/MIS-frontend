// The client dashboard's maintenance rules: card figures, downtime, action health, preventive schedule.
import { addDays, endOfMonth, todayIST } from '@/lib/dates';
import { fmtNum } from '@/lib/format';
import type { PeriodSel } from '../overview/analytics';
import { lastDay } from '../overview/analytics';
import type { Breakdown, FollowUp, Frequency, PmState, PmTask, PmUpdate } from './types';

export const label = (v: string) => v.split('_').map((w, i) => (i ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
export const BREAKDOWN_STATES = ['reported', 'diagnosing', 'awaiting_parts', 'repairing', 'monitoring', 'completed', 'closed'] as const;
export const PRIORITIES = ['critical', 'high', 'medium', 'low'] as const;
export const CATEGORIES = ['mechanical', 'electrical', 'instrumentation', 'civil', 'process', 'other'] as const;
export const IMPACT_LABEL: Record<string, string> = {
  none: 'No interruption', partial_capacity: 'Partial capacity',
  temporary_interruption: 'Temporary interruption', full_shutdown: 'Full shutdown',
};
export const ACTION_STATES = ['open', 'in_progress', 'completed', 'cancelled'] as const;
export const ACTION_TYPES = ['corrective', 'preventive', 'inspection', 'spares', 'other'] as const;
export const PM_STATES = ['scheduled', 'in_progress', 'completed', 'cancelled'] as const;
export const FREQUENCIES = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'] as const;

export const code = (prefix: string, n: number) => `${prefix}-${String(n).padStart(4, '0')}`;
export const dmy = (v: string | null | undefined) => {
  if (!v) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(v);
  return m ? `${m[3]}-${m[2]}-${m[1]}${m[4] ? ` ${m[4]}` : ''}` : v;
};
/** Now, as the plant's wall clock: 'YYYY-MM-DDTHH:MM'. */
export const nowLocal = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' })
    .format(new Date()).replace(' ', 'T');

/**
 * The reporting window of the maintenance sections: the whole chosen period (planned work lies ahead of
 * today). A "daily" view left on its default (yesterday) also takes in today, so a fresh breakdown shows.
 */
export function maintenanceRange(p: PeriodSel): { from: string; to: string } {
  if (p.kind === 'daily') return { from: p.date, to: p.date === lastDay() ? todayIST() : p.date };
  if (p.kind === 'yearly') return { from: `${p.year}-01-01`, to: `${p.year}-12-31` };
  if (p.kind === 'custom') return p.from <= p.to ? { from: p.from, to: p.to } : { from: p.to, to: p.from };
  const first = `${p.year}-${p.month}-01`;
  if (p.kind === 'monthly') return { from: first, to: endOfMonth(first) };
  const days = Number(endOfMonth(first).slice(8));
  const week = Math.min(Number(p.week), Math.ceil(days / 7));
  const day = (d: number) => `${p.year}-${p.month}-${String(d).padStart(2, '0')}`;
  return { from: day((week - 1) * 7 + 1), to: day(Math.min(week * 7, days)) };
}

/* ------------------------------------------------------------------ breakdowns */

export const isFullShutdown = (b: Breakdown) => b.impact === 'full_shutdown';
export const isClosed = (b: Breakdown) => b.status === 'completed' || b.status === 'closed';
export const costOf = (b: Breakdown) => b.partsCost + b.labourCost + b.otherCost;
/** Downtime runs from failure start to restoration, or to now while still down. */
export const hoursOf = (b: Breakdown) =>
  Math.max(0, ((b.restoredAt ? new Date(`${b.restoredAt}:00+05:30`).getTime() : Date.now())
    - new Date(`${b.startedAt}:00+05:30`).getTime()) / 3_600_000);

export type Health = 'Completed' | 'Cancelled' | 'Overdue' | 'Due soon' | 'On track';
export function healthOf(a: FollowUp): Health {
  if (a.status === 'completed') return 'Completed';
  if (a.status === 'cancelled') return 'Cancelled';
  const today = todayIST();
  if (a.dueDate < today) return 'Overdue';
  return a.dueDate <= addDays(today, 7) ? 'Due soon' : 'On track';
}
export const isOpenAction = (a: FollowUp) => a.status === 'open' || a.status === 'in_progress';

export type Metric = 'incidents' | 'open' | 'downtime' | 'mttr' | 'cost' | 'overdue';
export interface MetricCard { key: Metric; title: string; value: string; unit: string; subs: Array<[string, string, string]> }

export function breakdownCards(rows: Breakdown[], actions: FollowUp[]): MetricCard[] {
  const open = rows.filter((r) => !isClosed(r));
  const restored = rows.filter((r) => r.restoredAt);
  const all = rows.map(hoursOf);
  const done = restored.map(hoursOf);
  const sum = (a: number[]) => a.reduce((n, v) => n + v, 0);
  const n = (v: number) => fmtNum(v, 0);
  const or = (a: number[], f: (a: number[]) => number) => (a.length ? n(f(a)) : '—');
  const avg = (a: number[]) => sum(a) / a.length;
  const min = (a: number[]) => Math.min(...a);
  const max = (a: number[]) => Math.max(...a);
  const parts = sum(rows.map((r) => r.partsCost));
  const labour = sum(rows.map((r) => r.labourCost));
  const other = sum(rows.map((r) => r.otherCost));
  const health = actions.map(healthOf);
  const count = (items: unknown[]) => n(items.length);
  return [
    { key: 'incidents', title: 'Total Breakdowns Reported', value: count(rows), unit: 'Nos', subs: [
      ['Open', count(open), 'Nos'], ['Restored', count(restored), 'Nos'],
      ['Critical open', count(open.filter((r) => r.priority === 'critical')), 'Nos'],
      ['Plants affected', n(new Set(rows.filter(isFullShutdown).map((r) => r.plantId)).size), 'Nos']] },
    { key: 'open', title: 'Open Breakdowns', value: count(open), unit: 'Nos', subs: [
      ['Critical', count(open.filter((r) => r.priority === 'critical')), 'Nos'],
      ['High', count(open.filter((r) => r.priority === 'high')), 'Nos'],
      ['Awaiting parts', count(open.filter((r) => r.status === 'awaiting_parts')), 'Nos'],
      ['Repairing', count(open.filter((r) => r.status === 'repairing')), 'Nos']] },
    { key: 'downtime', title: 'Downtime Hours', value: n(sum(all)), unit: 'h', subs: [
      ['Average per incident', or(all, avg), 'h'], ['Minimum', or(all, min), 'h'], ['Maximum', or(all, max), 'h'],
      ['Incidents', count(rows), 'Nos']] },
    { key: 'mttr', title: 'Mean Restoration Time', value: or(done, avg), unit: 'h', subs: [
      ['Restored incidents', count(restored), 'Nos'], ['Minimum', or(done, min), 'h'], ['Maximum', or(done, max), 'h'],
      ['Open records', count(open), 'Nos']] },
    { key: 'cost', title: 'Maintenance Cost', value: n(parts + labour + other), unit: '₹', subs: [
      ['Parts', n(parts), '₹'], ['Labour', n(labour), '₹'], ['Other', n(other), '₹'],
      ['Per incident', rows.length ? n((parts + labour + other) / rows.length) : '—', '₹']] },
    { key: 'overdue', title: 'Overdue Actions', value: count(health.filter((h) => h === 'Overdue')), unit: 'Nos', subs: [
      ['Due soon', count(health.filter((h) => h === 'Due soon')), 'Nos'],
      ['Open actions', count(actions.filter(isOpenAction)), 'Nos'],
      ['Completed', count(health.filter((h) => h === 'Completed')), 'Nos'], ['Total actions', count(actions), 'Nos']] },
  ];
}

/** The incidents behind a card or one of its small boxes. */
export function incidentsFor(metric: Metric, sub: string | null, rows: Breakdown[]): Breakdown[] {
  let out = rows;
  if (metric === 'incidents') {
    if (sub === 'Open') out = out.filter((r) => !isClosed(r));
    if (sub === 'Restored') out = out.filter((r) => r.restoredAt);
    if (sub === 'Critical open') out = out.filter((r) => r.priority === 'critical' && !isClosed(r));
    if (sub === 'Plants affected') out = out.filter(isFullShutdown);
  }
  if (metric === 'open') {
    out = out.filter((r) => !isClosed(r));
    if (sub === 'Critical') out = out.filter((r) => r.priority === 'critical');
    if (sub === 'High') out = out.filter((r) => r.priority === 'high');
    if (sub === 'Awaiting parts') out = out.filter((r) => r.status === 'awaiting_parts');
    if (sub === 'Repairing') out = out.filter((r) => r.status === 'repairing');
  }
  if (metric === 'mttr') out = sub === 'Open records' ? rows.filter((r) => !isClosed(r)) : out.filter((r) => r.restoredAt);
  if ((metric === 'downtime' || metric === 'mttr') && (sub === 'Minimum' || sub === 'Maximum') && out.length) {
    const target = (sub === 'Minimum' ? Math.min : Math.max)(...out.map(hoursOf));
    out = out.filter((r) => Math.abs(hoursOf(r) - target) < 0.001);
  }
  if (metric === 'cost') {
    if (sub === 'Parts') out = out.filter((r) => r.partsCost > 0);
    if (sub === 'Labour') out = out.filter((r) => r.labourCost > 0);
    if (sub === 'Other') out = out.filter((r) => r.otherCost > 0);
  }
  return out;
}

export function actionsFor(sub: string | null, actions: FollowUp[]): FollowUp[] {
  if (sub === 'Due soon') return actions.filter((a) => healthOf(a) === 'Due soon');
  if (sub === 'Open actions') return actions.filter(isOpenAction);
  if (sub === 'Completed') return actions.filter((a) => a.status === 'completed');
  if (sub === 'Total actions') return actions;
  return actions.filter((a) => healthOf(a) === 'Overdue');
}

/* ------------------------------------------------------------------ preventive */

export function occurrence(anchor: string, frequency: Frequency, index: number): string {
  if (frequency === 'daily') return addDays(anchor, index);
  if (frequency === 'weekly') return addDays(anchor, 7 * index);
  const months = index * (frequency === 'quarterly' ? 3 : frequency === 'yearly' ? 12 : 1);
  const [y, m, d] = anchor.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.toISOString().slice(0, 8)}${String(Math.min(d, last)).padStart(2, '0')}`;
}

export interface PmRow {
  key: string; task: PmTask; due: string; status: PmState; shown: PmState | 'overdue';
  completedOn: string | null; owner: string; notes: string; actionId: string;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Every planned occurrence up to `through`, with any saved update laid over it. */
export function pmSchedule(tasks: PmTask[], updates: PmUpdate[], through: string): PmRow[] {
  const saved = new Map(updates.map((u) => [`${u.taskId}|${u.due}`, u]));
  const today = todayIST();
  const rows: PmRow[] = [];
  for (const task of tasks) {
    for (let i = 0; i < 4000; i++) {
      const due = occurrence(task.firstDue, task.frequency, i);
      if (due > through) break;
      const key = `${task.id}|${due}`;
      const u = saved.get(key);
      const status = u?.status ?? 'scheduled';
      rows.push({
        key, task, due, status,
        shown: status !== 'completed' && status !== 'cancelled' && due < today ? 'overdue' : status,
        completedOn: u?.completedOn ?? null, owner: u?.owner ?? task.owner, notes: u?.notes ?? '', actionId: '',
      });
    }
  }
  // Action IDs run per plant and month, in the order the tasks were added.
  const used = new Map<string, number>();
  for (const r of [...rows].sort((a, b) => a.task.seq - b.task.seq || a.due.localeCompare(b.due))) {
    const month = `${MONTHS[Number(r.due.slice(5, 7)) - 1]}-${r.due.slice(2, 4)}`;
    const k = `${r.task.plantId}|${month}`;
    const n = (used.get(k) ?? 0) + 1;
    used.set(k, n);
    r.actionId = `PM-${month}-${String(n).padStart(5, '0')}`;
  }
  return rows;
}

export interface MissedRow extends PmRow { nextDue: string; late: boolean }

/** Not done before its next due date came round (including work done late). */
export function missedRows(tasks: PmTask[], updates: PmUpdate[], from: string, to: string): MissedRow[] {
  const today = todayIST();
  const asOf = to < today ? to : today;
  const out: MissedRow[] = [];
  for (const r of pmSchedule(tasks, updates, asOf)) {
    if (r.status === 'cancelled') continue;
    const step = r.task.frequency;
    let i = 1;
    let next = occurrence(r.task.firstDue, step, i);
    while (next <= r.due) next = occurrence(r.task.firstDue, step, ++i);
    if (next > asOf) continue;
    const done = r.status === 'completed';
    if (done && (!r.completedOn || r.completedOn < next)) continue;
    const late = done && !!r.completedOn && r.completedOn <= to;
    if (next < from && late) continue;
    out.push({ ...r, nextDue: next, late });
  }
  return out;
}

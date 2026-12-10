'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { fmtDate, fmtNum, fmtPct, fmtMoney0 } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  BreakdownSummary,
  ChemicalRow,
  Flag,
  LabKind,
  LabResult,
  LabRow,
  MaintenanceTabPayload,
  MisReport,
  OnePeriod,
  ParamRow,
  RegisterRow,
  StandardKind,
} from '../engine-types';
import { flagText, perKindOf } from '../engine-ui';
import { DrillLink, type Drill } from './drill';

/* ------------------------------------------------------------------ table primitives (MIS look) */
const th =
  'h-9 whitespace-nowrap border-b border-brand-700 bg-brand-800 px-3 text-[11px] font-semibold uppercase tracking-wider text-white';
const td = 'h-11 whitespace-nowrap border-b border-dashed border-line px-3 text-[13px] tabular';
/** First column stays visible while the wide table scrolls sideways. */
const stickyCol = 'sticky left-0 z-[1] bg-surface';
const thSticky = 'sticky left-0 z-[1] bg-brand-800';

export { td as misTd, th as misTh };

export function MisTableShell({ children, minWidth = 1100 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="scrollbar-thin -mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
      <table
        className="[&_tbody_tr:nth-child(even)>td]:bg-brand-50! w-full border-separate border-spacing-0"
        style={{ minWidth }}
      >
        {children}
      </table>
    </div>
  );
}

const signed = (v: number | null, decimals: number) => (v === null ? '—' : `${v > 0 ? '+' : ''}${fmtNum(v, decimals)}`);

function Events({ n, bad }: { n: number; bad: boolean }) {
  return <span className={cn('font-medium', bad && n > 0 ? 'text-danger-600' : 'text-ink-500')}>{fmtNum(n)}</span>;
}

/* ------------------------------------------------------------------ lab */
function LabResultChip({
  result,
  flag,
  plantsExceeded,
  plantsReporting,
}: {
  result: LabResult;
  flag: Flag;
  plantsExceeded?: number;
  plantsReporting?: number;
}) {
  if (!result) return <span className="text-ink-400">—</span>;
  const multi = (plantsReporting ?? 0) > 1;
  const text =
    result === 'EXCEEDED LIMIT'
      ? multi
        ? `Exceeded · ${plantsExceeded}/${plantsReporting} plants`
        : 'Exceeded'
      : multi
        ? `Within · ${plantsReporting} plants`
        : 'Within';
  return (
    <span
      className={cn(
        'rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap',
        flag === 'bad' ? 'bg-danger-50 text-danger-600' : 'bg-success-50 text-success-600',
      )}
    >
      {text}
    </span>
  );
}

/** Limits / results / events of one standard; built from the legacy fields when the API is older. */
function labKindOf(r: LabRow, k: StandardKind): LabKind {
  const own = r.standards?.[k];
  if (own) return own;
  const res = (result: LabResult | undefined, flag: Flag | undefined) => ({
    result: result ?? null,
    flag: flag ?? ('neutral' as Flag),
  });
  return {
    min: r.min,
    max: r.max,
    results: {
      today: res(r.resultToday ?? r.result, r.resultTodayFlag ?? r.resultFlag),
      mtd: res(r.resultMtd, r.resultMtdFlag),
      utd: res(r.resultUtd, r.resultUtdFlag),
      range: res(null, 'neutral'),
    },
    events: { today: 0, mtd: r.events.mtd, utd: r.events.utd, range: 0 },
  };
}
const labValueOf = (r: LabRow, p: OnePeriod) =>
  r.values?.[p] ?? (p === 'today' ? r.act : p === 'mtd' ? r.avg.mtd : p === 'utd' ? r.avg.utd : null);

const KIND_SHORT: Record<StandardKind, string> = { actual: 'Act', bidding: 'Bid' };

/**
 * Quality control for the chosen period(s) and standard(s): the value (Daily = the day's result, other periods =
 * the period average), whether it is within the limit and, for longer periods, on how many days it was not.
 */
export function LabTable({
  rows,
  period = 'all',
  kind = 'actual',
  hasRange = false,
  rangeLabel,
  drill,
}: {
  drill?: Drill;
  rows: LabRow[];
  period?: MisPeriod;
  kind?: MisKind;
  hasRange?: boolean;
  rangeLabel?: string;
}) {
  const pers = periodsOf(period, hasRange);
  const both = kind === 'both';
  const kinds: StandardKind[] = both ? ['actual', 'bidding'] : [kind as StandardKind];
  const limit = (k: LabKind, decimals: number) =>
    k.varies
      ? 'Varies by plant'
      : [k.min !== null ? `≥ ${fmtNum(k.min, decimals)}` : null, k.max !== null ? `≤ ${fmtNum(k.max, decimals)}` : null]
          .filter(Boolean)
          .join(' · ') || '—';
  const heads = (per: OnePeriod) => [
    { h: per === 'today' ? 'Result' : 'Average', left: false },
    ...kinds.map((k) => ({ h: both ? `${KIND_SHORT[k]} status` : 'Status', left: true })),
    ...(per === 'today'
      ? []
      : kinds.map((k) => ({ h: both ? `${KIND_SHORT[k]} exceeded (days)` : 'Exceeded (days)', left: false }))),
  ];
  const showGroupTitle = pers.length > 1 || pers[0] === 'range';
  const groupBorder = 'border-l border-line';
  const width = 320 + kinds.length * 120 + pers.reduce((a, p) => a + heads(p).length * 110, 0);
  return (
    <MisTableShell minWidth={Math.max(720, width)}>
      <thead>
        {showGroupTitle && (
          <tr>
            <th className={cn(th, thSticky)} />
            <th className={th} colSpan={1 + kinds.length} />
            {pers.map((per) => (
              <th key={per} colSpan={heads(per).length} className={cn(th, groupBorder, 'text-center')}>
                {GROUP_LABEL[per]}
                {per === 'range' && rangeLabel ? ` · ${rangeLabel}` : ''}
              </th>
            ))}
          </tr>
        )}
        <tr>
          <th className={cn(th, thSticky, 'text-left')}>Parameter</th>
          <th className={cn(th, 'text-left')}>Unit</th>
          {kinds.map((k) => (
            <th key={k} className={cn(th, 'text-left')}>
              {both ? `${KIND_SHORT[k]} limit` : 'Limit'}
            </th>
          ))}
          {pers.map((per) =>
            heads(per).map(({ h, left }, i) => (
              <th key={`${per}-${h}`} className={cn(th, i === 0 && groupBorder, left ? 'text-left' : 'text-right')}>
                {h}
              </th>
            )),
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const ks = kinds.map((k) => labKindOf(r, k));
          return (
            <tr key={r.code} className="group">
              <td className={cn(td, stickyCol, 'text-ink-900 group-hover:bg-canvas font-medium')}>{r.name}</td>
              <td className={cn(td, 'text-ink-500')}>{r.unit}</td>
              {ks.map((k, i) => (
                <td key={kinds[i]} className={cn(td, k.varies ? 'text-ink-400 italic' : 'text-ink-700')}>
                  {limit(k, r.decimals)}
                </td>
              ))}
              {pers.map((per) => {
                const bad = ks.some((k) => k.results[per].flag === 'bad');
                return [
                  <td
                    key={`${per}-v`}
                    className={cn(
                      td,
                      groupBorder,
                      'text-right font-semibold',
                      bad ? 'text-danger-600' : 'text-ink-900',
                    )}
                  >
                    <DrillLink href={labValueOf(r, per) === null ? undefined : drill?.('value', r.code)}>
                      {fmtNum(labValueOf(r, per), r.decimals)}
                    </DrillLink>
                  </td>,
                  ...ks.map((k, i) => (
                    <td key={`${per}-s-${kinds[i]}`} className={td}>
                      <LabResultChip {...k.results[per]} />
                    </td>
                  )),
                  ...(per === 'today'
                    ? []
                    : ks.map((k, i) => (
                        <td key={`${per}-e-${kinds[i]}`} className={cn(td, 'text-right')}>
                          <Events n={k.events[per]} bad />
                        </td>
                      ))),
                ];
              })}
            </tr>
          );
        })}
        {rows.length === 0 && (
          <tr>
            <td className={cn(td, 'text-ink-400 text-center')} colSpan={99}>
              No lab parameters.
            </td>
          </tr>
        )}
      </tbody>
    </MisTableShell>
  );
}

/* ------------------------------------------------------------------ registers */
const REG: Record<RegisterRow['status'], { s: string; l: string }> = {
  VALID: { s: 'active', l: 'Valid' },
  EXPIRING: { s: 'grace', l: 'Expiring' },
  EXPIRED: { s: 'overdue', l: 'Expired' },
  NOT_AVAILABLE: { s: 'draft', l: 'Not available' },
};
export function RegistersTable({ registers }: { registers: MisReport['registers'] }) {
  const rows = [
    ...registers.bankGuarantees.map((r) => ({ ...r, group: 'Bank guarantee' })),
    ...registers.insurance.map((r) => ({ ...r, group: 'Insurance' })),
  ];
  return (
    <MisTableShell minWidth={980}>
      <thead>
        <tr>
          {[
            'Register',
            'Number',
            'Bank / insurer',
            'From',
            'To',
            'Claim up to',
            'Amount / sum assured',
            'Premium',
            'Status',
          ].map((h, i) => (
            <th key={h} className={cn(th, i === 0 && thSticky, i >= 6 && i <= 7 ? 'text-right' : 'text-left')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.group}-${r.label}`} className="group">
            <td className={cn(td, stickyCol, 'text-ink-900 group-hover:bg-canvas font-medium')}>
              {r.group} · {r.label}
            </td>
            <td className={cn(td, 'text-ink-700')}>{r.number ?? '—'}</td>
            <td className={cn(td, 'text-ink-700')}>{r.party ?? '—'}</td>
            <td className={cn(td, 'text-ink-700')}>{fmtDate(r.start)}</td>
            <td className={cn(td, 'text-ink-700')}>{fmtDate(r.end)}</td>
            <td className={cn(td, 'text-ink-700')}>{fmtDate(r.claimUpTo)}</td>
            <td className={cn(td, 'text-ink-900 text-right')}>{fmtMoney0(r.amount ?? r.sumAssured ?? null)}</td>
            <td className={cn(td, 'text-ink-700 text-right')}>{fmtMoney0(r.premium ?? null)}</td>
            <td className={td}>
              <StatusBadge status={REG[r.status].s} label={REG[r.status].l} size="sm" />
            </td>
          </tr>
        ))}
      </tbody>
    </MisTableShell>
  );
}

/* ------------------------------------------------------------------ staff & safety */
export function StaffTable({
  staff,
  decimals = 0,
  drill,
}: {
  drill?: Drill;
  staff: { rows: MisReport['staff']['rows']; total: Record<string, number> };
  decimals?: number;
}) {
  const cols = ['contract', 'vacant', 'present', 'leave', 'absent'] as const;
  return (
    <MisTableShell minWidth={520}>
      <thead>
        <tr>
          <th className={cn(th, 'text-left')}>Category</th>
          {['On contract', 'Vacant', 'Present', 'Leave', 'Absent'].map((h) => (
            <th key={h} className={cn(th, 'text-right')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {staff.rows.map((r) => (
          <tr key={r.category}>
            <td className={cn(td, 'text-ink-900 font-medium')}>{r.category}</td>
            {cols.map((k) => (
              <td
                key={k}
                className={cn(
                  td,
                  'text-right',
                  k === 'absent' && r.absentFlag === 'bad' ? 'text-danger-600 font-semibold' : 'text-ink-700',
                )}
              >
                <DrillLink href={drill?.('staff', r.category, k)}>{fmtNum(r[k], decimals)}</DrillLink>
              </td>
            ))}
          </tr>
        ))}
        <tr>
          <td className={cn(td, 'text-ink-900 border-b-0 font-semibold')}>Total</td>
          {cols.map((k) => (
            <td key={k} className={cn(td, 'text-ink-900 border-b-0 text-right font-semibold')}>
              {fmtNum(staff.total[k] ?? null, decimals)}
            </td>
          ))}
        </tr>
      </tbody>
    </MisTableShell>
  );
}

export function SafetyTable({
  safety,
  decimals = 0,
  drill,
}: {
  drill?: Drill;
  safety: { rows: MisReport['safety']['rows']; total: Record<string, number> };
  decimals?: number;
}) {
  return (
    <MisTableShell minWidth={460}>
      <thead>
        <tr>
          <th className={cn(th, 'text-left')}>Safety item</th>
          {['Required', 'Available', 'Deficit'].map((h) => (
            <th key={h} className={cn(th, 'text-right')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {safety.rows.map((r) => (
          <tr key={r.item}>
            <td className={cn(td, 'text-ink-900 font-medium')}>{r.item}</td>
            <td className={cn(td, 'text-ink-700 text-right')}>{fmtNum(r.required, decimals)}</td>
            <td className={cn(td, 'text-ink-700 text-right')}>
              <DrillLink href={drill?.('safety', r.item)}>{fmtNum(r.actual, decimals)}</DrillLink>
            </td>
            <td
              className={cn(
                td,
                'text-right',
                r.deficitFlag === 'bad' ? 'text-danger-600 font-semibold' : 'text-ink-700',
              )}
            >
              <DrillLink href={drill?.('safety', r.item)}>{fmtNum(r.deficit, decimals)}</DrillLink>
            </td>
          </tr>
        ))}
        <tr>
          <td className={cn(td, 'text-ink-900 border-b-0 font-semibold')}>Total</td>
          {(['required', 'actual', 'deficit'] as const).map((k) => (
            <td key={k} className={cn(td, 'text-ink-900 border-b-0 text-right font-semibold')}>
              {fmtNum(safety.total[k] ?? null, decimals)}
            </td>
          ))}
        </tr>
      </tbody>
    </MisTableShell>
  );
}

/* ------------------------------------------------------------------ maintenance tab (v1.1) */

function StatTile({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-inner border-line border p-4">
      <p className="text-ink-400 text-xs font-medium">{label}</p>
      <p className="text-ink-900 tabular mt-1 text-lg font-semibold">{value}</p>
      {sub && <p className="text-ink-400 mt-0.5 text-xs">{sub}</p>}
    </div>
  );
}

function CriticalityChip({ criticality }: { criticality: BreakdownSummary['criticality'] }) {
  const tones: Record<string, string> = {
    critical: 'bg-danger-50 text-danger-600',
    major: 'bg-warning-50 text-warning-700',
    minor: 'bg-muted-bg text-ink-600',
  };
  return (
    <span className={cn('rounded-md px-2 py-0.5 text-[11px] font-medium capitalize', tones[criticality])}>
      {criticality}
    </span>
  );
}

function BreakdownTable({ rows, title, plantId }: { rows: BreakdownSummary[]; title: string; plantId: string }) {
  if (rows.length === 0) return null;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div>
      <h4 className="text-ink-700 mb-2 text-sm font-semibold">{title}</h4>
      <MisTableShell minWidth={900}>
        <thead>
          <tr>
            {['Equipment', 'Criticality', 'Since', 'Age', 'Fault', 'Impact', 'Status', 'Expected restore'].map(
              (h, i) => (
                <th key={h} className={cn(th, i === 0 && thSticky, 'text-left')}>
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => {
            const startDate = b.startedAt.slice(0, 10);
            const age = Math.max(
              0,
              Math.round((new Date(today).getTime() - new Date(startDate).getTime()) / 86_400_000),
            );
            const overdue = b.expectedRestoreOn && b.expectedRestoreOn < today && b.status !== 'restored';
            return (
              <tr key={b.id} className="group">
                <td className={cn(td, stickyCol, 'group-hover:bg-canvas')}>
                  <Link
                    href={`/plants/${plantId}/maintenance/breakdowns/${b.id}`}
                    className="text-brand-500 font-medium hover:underline"
                  >
                    {b.equipmentName}
                  </Link>
                  <span className="text-ink-400 ml-1 text-xs">({b.equipmentCode})</span>
                </td>
                <td className={td}>
                  <CriticalityChip criticality={b.criticality} />
                </td>
                <td className={cn(td, 'text-ink-700')}>{fmtDate(startDate)}</td>
                <td className={cn(td, 'tabular text-ink-700')}>{age}d</td>
                <td className={cn(td, 'text-ink-700 max-w-[200px] truncate')}>{b.fault}</td>
                <td className={cn(td, 'text-ink-700 capitalize')}>{b.impact.replace('_', ' ')}</td>
                <td className={td}>
                  <StatusBadge status={b.status} size="sm" />
                </td>
                <td className={cn(td, overdue ? 'text-danger-600 font-semibold' : 'text-ink-700')}>
                  {fmtDate(b.expectedRestoreOn)}
                  {overdue && ' ⚠'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </MisTableShell>
    </div>
  );
}

export function MaintenanceTabSection({ data, plantId }: { data: MaintenanceTabPayload; plantId: string }) {
  const s = data.summary;
  const m = data.metrics;

  const metricRows: Array<{ label: string; key: keyof typeof m.today }> = [
    { label: 'Reported', key: 'reported' },
    { label: 'Restored', key: 'restored' },
    { label: 'Open end of day', key: 'openEndD' },
    { label: 'Critical open', key: 'criticalOpen' },
    { label: 'Downtime (hrs)', key: 'downtimeHrs' },
    { label: 'MTTR (hrs)', key: 'mttrHrs' },
    { label: 'Availability %', key: 'availabilityPct' },
    { label: 'Longest open (days)', key: 'longestOpenDays' },
    { label: 'Repeat breakdowns', key: 'repeatBreakdowns' },
  ];

  const fmtMetric = (v: number | null, key: string) => {
    if (v === null) return '—';
    if (key === 'availabilityPct' || key === 'criticalAvailabilityPct') return fmtPct(v * 100, 1);
    return fmtNum(v, key.includes('Hrs') || key === 'mttrHrs' ? 1 : 0);
  };

  return (
    <div className="space-y-6">
      {/* Summary strip */}
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile
          label="Open now"
          value={<span className={s.criticalOpen > 0 ? 'text-danger-600' : ''}>{s.openNow}</span>}
          sub={s.criticalOpen > 0 ? `${s.criticalOpen} critical` : undefined}
        />
        <StatTile label="Restored today" value={s.restoredToday} />
        <StatTile label="Downtime MTD (hrs)" value={fmtNum(s.downtimeMtd, 1)} />
        <StatTile
          label="Availability MTD"
          value={s.availabilityMtd !== null ? fmtPct(s.availabilityMtd * 100, 1) : '—'}
        />
        <StatTile
          label="Availability UTD"
          value={s.availabilityUtd !== null ? fmtPct(s.availabilityUtd * 100, 1) : '—'}
        />
      </div>

      {/* Metrics table */}
      <Card padded={false}>
        <CardHeader title="Metrics" className="p-5" />
        <MisTableShell minWidth={520}>
          <thead>
            <tr>
              <th className={cn(th, 'text-left')}>Metric</th>
              <th className={cn(th, 'text-right')}>Today</th>
              <th className={cn(th, 'text-right')}>MTD</th>
              <th className={cn(th, 'text-right')}>UTD</th>
            </tr>
          </thead>
          <tbody>
            {metricRows.map(({ label, key }) => (
              <tr key={key}>
                <td className={cn(td, 'text-ink-700 font-medium')}>{label}</td>
                <td className={cn(td, 'text-right')}>{fmtMetric(m.today[key] as number | null, key)}</td>
                <td className={cn(td, 'text-right')}>{fmtMetric(m.mtd[key] as number | null, key)}</td>
                <td className={cn(td, 'text-right')}>{fmtMetric(m.utd[key] as number | null, key)}</td>
              </tr>
            ))}
          </tbody>
        </MisTableShell>
      </Card>

      {/* Open breakdowns */}
      {data.openBreakdowns.length > 0 && (
        <BreakdownTable rows={data.openBreakdowns} title="Open breakdowns on this date" plantId={plantId} />
      )}

      {/* Restored today */}
      {data.restoredToday.length > 0 && (
        <BreakdownTable rows={data.restoredToday} title="Restored on this date" plantId={plantId} />
      )}

      {/* Top by downtime */}
      {data.topByDowntime.length > 0 && (
        <div>
          <h4 className="text-ink-700 mb-2 text-sm font-semibold">Top equipment by downtime (UTD)</h4>
          <MisTableShell minWidth={480}>
            <thead>
              <tr>
                {['Equipment', 'Downtime (hrs)', 'Incidents'].map((h) => (
                  <th key={h} className={cn(th, 'text-left')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.topByDowntime.map((t) => (
                <tr key={t.equipmentId}>
                  <td className={cn(td, 'text-ink-900 font-medium')}>{t.equipmentName}</td>
                  <td className={cn(td, 'text-ink-700')}>{fmtNum(t.downtimeHrs, 1)}</td>
                  <td className={cn(td, 'text-ink-700')}>{t.count}</td>
                </tr>
              ))}
            </tbody>
          </MisTableShell>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ simple MIS table */

export type MisPeriod = 'today' | 'mtd' | 'utd' | 'range' | 'all';
export type MisKind = StandardKind | 'both';

export const GROUP_LABEL: Record<OnePeriod, string> = {
  today: 'Daily',
  mtd: 'Monthly',
  utd: 'Up to date (UTD)',
  range: 'Date range',
};

/** The period groups a filter shows; `range` only exists when a from–to window was picked. */
export function periodsOf(period: MisPeriod, hasRange: boolean): OnePeriod[] {
  if (period === 'all') return hasRange ? ['today', 'range', 'mtd', 'utd'] : ['today', 'mtd', 'utd'];
  return [period === 'range' && !hasRange ? 'today' : period];
}

/**
 * The MIS table for the chosen period(s) and standard(s). One column group per period.
 * One standard: Standard · Actual · Variance · Average / day · Limit exceeded (days).
 * Both: Actual · Average / day · Bidding std · Bidding var · Actual std · Actual var (the actual value is the same for both).
 */
export function SimpleParamTable({
  rows,
  period,
  kind,
  hasRange = false,
  rangeLabel,
  chemicals,
  drill,
}: {
  drill?: Drill;
  rows: ParamRow[];
  period: MisPeriod;
  kind: MisKind;
  hasRange?: boolean;
  rangeLabel?: string;
  chemicals?: boolean;
}) {
  const pers = periodsOf(period, hasRange);
  const both = kind === 'both';
  const single: StandardKind = both ? 'actual' : kind;
  // a day is its own average: the Average column only exists for Monthly / UTD / Range
  const headsOf = (per: OnePeriod) => {
    const avg = per === 'today' ? [] : ['Average'];
    return both
      ? ['Actual', ...avg, 'Bid std', 'Bid var', 'Act std', 'Act var']
      : ['Standard', 'Actual', 'Variance', ...avg, 'Limit exceeded (days)'];
  };
  const totalCols = pers.reduce((a, p) => a + headsOf(p).length, 0);
  const showGroupTitle = pers.length > 1 || pers[0] === 'range';
  const cell = (r: ParamRow, per: OnePeriod, key: string) => {
    const dp = r.decimals;
    if (both) {
      const b = perKindOf(r, 'bidding');
      const a = perKindOf(r, 'actual');
      const bt = b[per] ?? b.today;
      const at = a[per] ?? a.today;
      return [
        <td key={`${key}-a`} className={cn(td, 'border-line text-ink-900 border-l text-right font-semibold')}>
          <DrillLink href={drill?.('value', r.code)}>{fmtNum(at.act, dp)}</DrillLink>
        </td>,
        ...(per === 'today'
          ? []
          : [
              <td key={`${key}-v`} className={cn(td, 'text-ink-700 text-right')}>
                {fmtNum(a.avg?.[per] ?? null, dp)}
              </td>,
            ]),
        <td key={`${key}-bs`} className={cn(td, 'text-ink-500 text-right')}>
          {fmtNum(bt.std, dp)}
        </td>,
        <td key={`${key}-bv`} className={cn(td, 'text-right font-medium', flagText[bt.varFlag])}>
          {signed(bt.var, dp)}
        </td>,
        <td key={`${key}-as`} className={cn(td, 'text-ink-500 text-right')}>
          {fmtNum(at.std, dp)}
        </td>,
        <td key={`${key}-av`} className={cn(td, 'text-right font-medium', flagText[at.varFlag])}>
          {signed(at.var, dp)}
        </td>,
      ];
    }
    const k = perKindOf(r, single);
    const t = k[per] ?? k.today;
    const exceeded = k.exceed?.[per] ?? 0;
    return [
      <td key={`${key}-s`} className={cn(td, 'border-line text-ink-500 border-l text-right')}>
        {fmtNum(t.std, dp)}
      </td>,
      <td key={`${key}-a`} className={cn(td, 'text-ink-900 text-right font-semibold')}>
        <DrillLink href={drill?.('value', r.code)}>{fmtNum(t.act, dp)}</DrillLink>
      </td>,
      <td key={`${key}-v`} className={cn(td, 'text-right font-medium', flagText[t.varFlag])}>
        {signed(t.var, dp)}
      </td>,
      ...(per === 'today'
        ? []
        : [
            <td key={`${key}-g`} className={cn(td, 'text-ink-700 text-right')}>
              {fmtNum(k.avg?.[per] ?? null, dp)}
            </td>,
          ]),
      <td
        key={`${key}-e`}
        className={cn(td, 'text-right font-medium', exceeded > 0 ? 'text-danger-600' : 'text-ink-500')}
      >
        {exceeded}
      </td>,
    ];
  };
  const groupBorder = 'border-l border-line';
  return (
    <MisTableShell minWidth={Math.max(760, 260 + totalCols * 96)}>
      <thead>
        {showGroupTitle && (
          <tr>
            <th className={cn(th, thSticky)} />
            <th className={th} />
            {pers.map((per) => (
              <th key={per} colSpan={headsOf(per).length} className={cn(th, groupBorder, 'text-center')}>
                {GROUP_LABEL[per]}
                {per === 'range' && rangeLabel ? ` · ${rangeLabel}` : ''}
              </th>
            ))}
            {chemicals && <th className={th} />}
          </tr>
        )}
        <tr>
          <th className={cn(th, thSticky, 'text-left')}>Parameter</th>
          <th className={cn(th, 'text-left')}>Unit</th>
          {pers.map((per) =>
            headsOf(per).map((h, i) => (
              <th key={`${per}-${h}`} className={cn(th, 'text-right', i === 0 && groupBorder)}>
                {h}
              </th>
            )),
          )}
          {chemicals && <th className={cn(th, groupBorder, 'text-right')}>Balance</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const c = r as ChemicalRow;
          return (
            <tr key={r.code} className="group">
              <td className={cn(td, stickyCol, 'text-ink-900 group-hover:bg-canvas font-medium')}>{r.name}</td>
              <td className={cn(td, 'text-ink-500')}>{r.unit}</td>
              {pers.map((per) => cell(r, per, `${r.code}-${per}`))}
              {chemicals && (
                <td
                  className={cn(
                    td,
                    groupBorder,
                    'text-right font-semibold',
                    c.balanceFlag === 'bad' ? 'text-danger-600' : 'text-ink-900',
                  )}
                >
                  <DrillLink href={c.balance === null ? undefined : drill?.('balance', r.code)}>
                    {fmtNum(c.balance, r.decimals)}
                  </DrillLink>
                </td>
              )}
            </tr>
          );
        })}
        {rows.length === 0 && (
          <tr>
            <td className={cn(td, 'text-ink-400 text-center')} colSpan={2 + totalCols + (chemicals ? 1 : 0)}>
              Nothing to show.
            </td>
          </tr>
        )}
      </tbody>
    </MisTableShell>
  );
}

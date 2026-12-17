'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { typeShort } from '../company-filter';
import { MisTableShell, misTd, misTh } from '../mis/mis-tables';
import type { OverviewPlant } from '../engine-types';
import type { OverviewFilters, PlantAnalytics, QualityStat, Totals } from './analytics';

export type Open = (kind: string, extra?: Record<string, string>) => string;

/** Section and panel titles share one style. */
const TITLE = 'text-brand-500 text-xl font-bold tracking-tight';

const qv = (q: { avg: number | null; unit: string; decimals: number }) =>
  q.avg === null
    ? '—'
    : `${fmtNum(q.avg, q.unit === 'value' ? 2 : Math.min(q.decimals, 2))}${q.unit === 'value' ? '' : ` ${q.unit}`}`;

/* ------------------------------------------------------------------ plant status */
type Health = { label: string; tone: 'success' | 'warning' | 'danger' };
export const healthOf = (o: OverviewPlant | undefined): Health =>
  !o
    ? { label: 'Normal', tone: 'success' }
    : o.alertCount.critical > 0
      ? { label: 'Critical', tone: 'danger' }
      : o.alertCount.warning > 0
        ? { label: 'Watch', tone: 'warning' }
        : { label: 'Normal', tone: 'success' };

function Group({ title, note, tone, children }: { title: string; note: string; tone: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-inner border-line border p-3', tone)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
        <span className="text-ink-900 text-sm font-semibold">{title}</span>
        <span className="text-ink-500 text-[11px]">{note}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">{children}</div>
    </div>
  );
}
const Kv = ({ k, v, onClick }: { k: string; v: string; onClick?: () => void }) => {
  const className =
    'bg-surface border-line flex min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2';
  const inner = (
    <>
      <span className="text-ink-500 text-[11px]">{k}</span>
      <b className="text-ink-900 tabular text-right text-[13px]">{v}</b>
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(className, 'hover:border-brand-300 text-left')}
    >
      {inner}
    </button>
  ) : (
    <div className={className}>{inner}</div>
  );
};
const qline = (q: QualityStat) => qv({ avg: q.avg, unit: q.unit, decimals: q.decimals });

/** Plant status: cards by plant type, each with the selected sections for that plant. */
export function PlantStatus({
  f,
  plants,
  meta,
  context,
  open,
}: {
  f: OverviewFilters;
  plants: PlantAnalytics[];
  meta: Map<string, OverviewPlant>;
  context: string;
  open: Open;
}) {
  const router = useRouter();
  const types = [...new Set(plants.map((p) => p.type))].sort();
  const has = (s: string) => f.sections.includes(s as never);
  return (
    <Card className="mt-8">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className={TITLE}>Plant Status</h2>
          <p className="text-ink-500 mt-0.5 text-xs">{context} · click a plant for its full report</p>
        </div>
        <span className="text-ink-500 text-xs">{plants.length} plants shown</span>
      </div>
      {types.map((t) => {
        const group = plants.filter((p) => p.type === t);
        return (
          <div key={t} className="mb-6 last:mb-0">
            <div className="mb-3 flex items-center gap-3">
              <Badge tone="brand" shape="tag">
                {typeShort(t)} · {group.length} plant{group.length === 1 ? '' : 's'}
              </Badge>
              <span className="bg-line h-px flex-1" />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              {group.map((p) => {
                const h = healthOf(meta.get(p.plantId));
                const days = p.treated?.dataDays ?? 0;
                const board = p.power?.eb ?? 0;
                const biogas = p.power?.bge ?? 0;
                return (
                  <Card
                    key={p.plantId}
                    interactive
                    padded={false}
                    className="p-4 sm:p-5"
                    onClick={() => router.push(open('plant', { plantId: p.plantId }))}
                  >
                    <div className="flex items-center justify-between">
                      <Badge tone="neutral" shape="tag">
                        {typeShort(p.type)}
                      </Badge>
                      <Badge tone={h.tone} dot>
                        {h.label}
                      </Badge>
                    </div>
                    <p className="text-brand-500 mt-3 text-xl font-bold">{p.name}</p>
                    <p className="text-ink-500 text-xs">
                      {[p.city, p.capacityMld ? `${fmtNum(p.capacityMld, 0)} MLD capacity` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {!p.hasData ? (
                      <p className="rounded-inner bg-canvas text-ink-500 mt-4 px-3 py-2 text-xs">
                        No data for this period.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {has('treated') && (
                          <Group title="Total Treated Volume" note={context} tone="bg-success-50">
                            <Kv k="Period total" v={`${fmtNum(p.treated?.total, 1)} MLD`} />
                            <Kv
                              k="Capacity used"
                              v={p.capacityUsedPct == null ? '—' : `${fmtNum(p.capacityUsedPct, 0)}%`}
                            />
                          </Group>
                        )}
                        {has('power') && (
                          <Group title="Total Board Electricity Consumed" note={context} tone="bg-brand-50">
                            <Kv k="Period total" v={`${fmtNum(board, 0)} kWh`} />
                            <Kv
                              k="Average"
                              v={p.treated?.total ? `${fmtNum(board / p.treated.total, 0)} kWh/MLD` : '—'}
                            />
                          </Group>
                        )}
                        {has('biogas') && (
                          <Group title="Total Biogas Power Generated" note={context} tone="bg-teal-50">
                            <Kv k="Period total" v={`${fmtNum(biogas, 0)} kWh`} />
                            <Kv k="Average per day" v={days ? `${fmtNum(biogas / days, 0)} kWh/day` : '—'} />
                          </Group>
                        )}
                        {has('chemicals') && (p.chemicals?.length ?? 0) > 0 && (
                          <Group title="Total Chemical Quantities Consumed" note={context} tone="bg-purple-50">
                            {p.chemicals!.map((c) => (
                              <Kv
                                key={c.code}
                                k={c.name}
                                v={`${fmtNum(c.consumed, 0)} ${c.unit}`}
                                onClick={() => router.push(open('chemical', { plantId: p.plantId, chem: c.code }))}
                              />
                            ))}
                          </Group>
                        )}
                        {has('inlet') && (p.inlet?.length ?? 0) > 0 && (
                          <Group title="Inlet quality" note={context} tone="bg-canvas">
                            {p.inlet!.map((q) => (
                              <Kv key={q.code} k={q.name} v={qline(q)} />
                            ))}
                          </Group>
                        )}
                        {has('outlet') && (p.outlet?.length ?? 0) > 0 && (
                          <Group title="Outlet quality" note={context} tone="bg-success-50">
                            {p.outlet!.map((q) => (
                              <Kv key={q.code} k={q.name} v={qline(q)} />
                            ))}
                          </Group>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}
    </Card>
  );
}

/* ------------------------------------------------------------------ all plant summary */
const cellCls = cn(misTd, 'border-r border-r-line border-solid');

export function SummaryTable({
  f,
  plants,
  totals,
  meta,
}: {
  f: OverviewFilters;
  plants: PlantAnalytics[];
  totals: Totals;
  meta: Map<string, OverviewPlant>;
}) {
  const has = (s: string) => f.sections.includes(s as never);
  const chems = totals.chemicals;
  const quality = (list: QualityStat[] | undefined) =>
    list?.length ? (
      <div className="space-y-0.5 text-[12px] leading-snug">
        {list.map((q) => (
          <div key={q.code}>
            <span className="text-ink-500">{q.name}</span> <b className="text-ink-900">{qline(q)}</b>
          </div>
        ))}
      </div>
    ) : (
      '—'
    );
  return (
    <Card className="mt-8 mb-6">
      <div className="mb-4">
        <h2 className={TITLE}>All Plant Summary</h2>
        <p className="text-ink-500 mt-0.5 text-xs">
          Period totals and quality breakdowns, aligned with the plant status cards
        </p>
      </div>
      <MisTableShell minWidth={900}>
        <thead>
          <tr>
            <th className={cn(misTh, 'text-left')}>Plant</th>
            <th className={cn(misTh, 'text-left')}>Type</th>
            <th className={cn(misTh, 'text-right')}>Rated capacity (MLD)</th>
            {has('treated') && <th className={cn(misTh, 'text-right')}>Treated · period total (MLD)</th>}
            {has('power') && <th className={cn(misTh, 'text-right')}>Board electricity consumed (kWh)</th>}
            {has('biogas') && <th className={cn(misTh, 'text-right')}>Biogas power generated (kWh)</th>}
            {has('chemicals') &&
              chems.map((c) => (
                <th key={c.code} className={cn(misTh, 'text-right')}>
                  {c.name} · total ({c.unit})
                </th>
              ))}
            {has('inlet') && <th className={cn(misTh, 'text-left')}>Inlet quality</th>}
            {has('outlet') && <th className={cn(misTh, 'text-left')}>Outlet quality</th>}
            <th className={cn(misTh, 'text-left')}>Status</th>
          </tr>
        </thead>
        <tbody>
          {plants.map((p) => {
            const h = healthOf(meta.get(p.plantId));
            return (
              <tr key={p.plantId}>
                <td className={cn(cellCls, 'font-semibold')}>{p.name}</td>
                <td className={cellCls}>{typeShort(p.type)}</td>
                <td className={cn(cellCls, 'text-right')}>{fmtNum(p.capacityMld, 0)}</td>
                {has('treated') && (
                  <td className={cn(cellCls, 'text-right')}>{p.hasData ? fmtNum(p.treated?.total, 1) : '—'}</td>
                )}
                {has('power') && (
                  <td className={cn(cellCls, 'text-right')}>{p.hasData ? fmtNum(p.power?.eb, 0) : '—'}</td>
                )}
                {has('biogas') && (
                  <td className={cn(cellCls, 'text-right')}>{p.hasData ? fmtNum(p.power?.bge, 0) : '—'}</td>
                )}
                {has('chemicals') &&
                  chems.map((c) => (
                    <td key={c.code} className={cn(cellCls, 'text-right')}>
                      {p.hasData ? fmtNum(p.chemicals?.find((x) => x.code === c.code)?.consumed, 0) : '—'}
                    </td>
                  ))}
                {has('inlet') && <td className={cn(cellCls, 'h-auto py-2')}>{quality(p.inlet)}</td>}
                {has('outlet') && <td className={cn(cellCls, 'h-auto py-2')}>{quality(p.outlet)}</td>}
                <td className={cellCls}>
                  <Badge tone={h.tone} dot>
                    {h.label}
                  </Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-brand-100 font-semibold">
            <td className={cellCls}>Selected scope total</td>
            <td className={cellCls}>{totals.plants} plants</td>
            <td className={cellCls} />
            {has('treated') && <td className={cn(cellCls, 'text-right')}>{fmtNum(totals.treated, 1)} MLD</td>}
            {has('power') && <td className={cn(cellCls, 'text-right')}>{fmtNum(totals.power, 0)} kWh</td>}
            {has('biogas') && <td className={cn(cellCls, 'text-right')}>{fmtNum(totals.biogas, 0)} kWh</td>}
            {has('chemicals') &&
              chems.map((c) => (
                <td key={c.code} className={cn(cellCls, 'text-right')}>
                  {fmtNum(c.total, 0)} {c.unit}
                </td>
              ))}
            {has('inlet') && <td className={cellCls}>—</td>}
            {has('outlet') && <td className={cellCls}>—</td>}
            <td className={cellCls}>Period total</td>
          </tr>
        </tfoot>
      </MisTableShell>
    </Card>
  );
}

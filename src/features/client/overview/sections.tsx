'use client';

import { ArrowDownToLine, ArrowUpFromLine, Droplets, FlaskConical, Zap } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { typeShort } from '../company-filter';
import { MisTableShell, misTd, misTh } from '../mis/mis-tables';
import type { OverviewPlant } from '../engine-types';
import type { OverviewFilters, PlantAnalytics, QualityStat, Totals } from './analytics';

export type Open = (kind: string, extra?: Record<string, string>) => string;

function GroupHead({ no, title, text }: { no: string; title: string; text: string }) {
  return (
    <div className="mt-8 mb-3 flex items-center gap-3 px-1">
      <span className="bg-brand-50 text-brand-500 grid size-8 shrink-0 place-items-center rounded-xl text-[11px] font-bold">
        {no}
      </span>
      <div>
        <h2 className="text-ink-900 text-base font-semibold tracking-tight uppercase">{title}</h2>
        <p className="text-ink-500 text-xs">{text}</p>
      </div>
    </div>
  );
}

const Big = ({ value, unit }: { value: string; unit: string }) => (
  <p className="text-ink-900 tabular mt-3 text-3xl font-bold tracking-tight">
    {value} <span className="text-ink-500 text-sm font-medium">{unit}</span>
  </p>
);

function TotalCard({
  href,
  title,
  icon,
  children,
  context,
  className,
}: {
  href?: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
  context: string;
  className?: string;
}) {
  const body = (
    <Card interactive={!!href} className={cn('h-full', className)}>
      <CardHeader title={title} subtitle={context} icon={icon} />
      {children}
      {href && <p className="text-brand-500 mt-4 text-xs font-medium">Open plant-wise daily report ↗</p>}
    </Card>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

/** 01 · period totals of the selected plants. Every card opens its plant-by-plant daily report. */
export function PeriodTotals({
  f,
  totals,
  context,
  open,
}: {
  f: OverviewFilters;
  totals: Totals;
  context: string;
  open: Open;
}) {
  const router = useRouter();
  const has = (s: string) => f.sections.includes(s as never);
  if (!has('treated') && !has('power') && !has('chemicals')) return null;
  return (
    <>
      <GroupHead no="01" title="Period totals" text="Performance totals for the selected plants and reporting period" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.5fr]">
        {has('treated') && (
          <TotalCard href={open('treated')} title="Total treated volume" icon={<Droplets />} context={context}>
            <Big value={fmtNum(totals.treated, 1)} unit="MLD" />
            <p className="text-ink-400 mt-2 text-xs">Sum of the daily volumes over the selected period</p>
          </TotalCard>
        )}
        {has('power') && (
          <TotalCard href={open('power')} title="Total power consumed" icon={<Zap />} context={context}>
            <Big value={fmtNum(totals.power, 0)} unit="kWh" />
            <p className="text-ink-400 mt-2 text-xs">EB + DG + BGE power over the selected period</p>
          </TotalCard>
        )}
        {has('chemicals') && (
          <TotalCard
            title="Chemical quantities consumed"
            icon={<FlaskConical />}
            context={context}
            className="md:col-span-2 xl:col-span-1"
          >
            {totals.chemicals.length === 0 ? (
              <p className="text-ink-500 text-sm">No chemical consumption recorded.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
                {totals.chemicals.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => router.push(open('chemical', { chem: c.code }))}
                    className="rounded-inner border-line hover:border-brand-300 hover:bg-brand-50 border p-3 text-left transition-colors"
                  >
                    <span className="text-ink-500 block text-[11px]">{c.name}</span>
                    <b className="text-ink-900 tabular text-base">
                      {fmtNum(c.total, 0)} <span className="text-ink-500 text-xs font-medium">{c.unit}</span>
                    </b>
                  </button>
                ))}
              </div>
            )}
            <p className="text-ink-400 mt-3 text-xs">Each chemical shown separately · click one for its daily report</p>
          </TotalCard>
        )}
      </div>
    </>
  );
}

const qv = (q: { avg: number | null; unit: string; decimals: number }) =>
  q.avg === null
    ? '—'
    : `${fmtNum(q.avg, q.unit === 'value' ? 2 : Math.min(q.decimals, 2))}${q.unit === 'value' ? '' : ` ${q.unit}`}`;

function QualityCard({
  href,
  side,
  rows,
  context,
}: {
  href: string;
  side: 'inlet' | 'outlet';
  rows: Totals['inlet'];
  context: string;
}) {
  return (
    <TotalCard
      href={href}
      title={side === 'inlet' ? 'Inlet quality parameters' : 'Outlet quality parameters'}
      icon={side === 'inlet' ? <ArrowDownToLine /> : <ArrowUpFromLine />}
      context={context}
    >
      {rows.length === 0 ? (
        <p className="text-ink-500 text-sm">No readings for this period.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {rows.map((q) => (
            <div key={q.code} className="rounded-inner bg-canvas p-3">
              <span className="text-ink-500 block text-[11px]">{q.name}</span>
              <b className="text-ink-900 tabular text-base">{qv(q)}</b>
            </div>
          ))}
        </div>
      )}
    </TotalCard>
  );
}

/** 02 · inlet / outlet quality of the selected plants (period averages). */
export function QualityOverview({
  f,
  totals,
  context,
  open,
}: {
  f: OverviewFilters;
  totals: Totals;
  context: string;
  open: Open;
}) {
  const inlet = f.sections.includes('inlet');
  const outlet = f.sections.includes('outlet');
  if (!inlet && !outlet) return null;
  return (
    <>
      <GroupHead
        no="02"
        title="Water quality overview"
        text="Inlet and outlet quality indicators (period average) for the selected plants"
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {inlet && <QualityCard href={open('inlet')} side="inlet" rows={totals.inlet} context={context} />}
        {outlet && <QualityCard href={open('outlet')} side="outlet" rows={totals.outlet} context={context} />}
      </div>
    </>
  );
}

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
    <div className={cn('rounded-inner bg-canvas border-l-[3px] p-3', tone)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-ink-900 text-xs font-semibold">{title}</span>
        <span className="text-ink-400 text-[10px]">{note}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">{children}</div>
    </div>
  );
}
const Kv = ({ k, v, onClick }: { k: string; v: string; onClick?: () => void }) => {
  const inner = (
    <>
      <span className="text-ink-500 text-[11px]">{k}</span>
      <b className="text-ink-900 tabular text-xs">{v}</b>
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="hover:bg-brand-50 -mx-1 flex items-center justify-between gap-2 rounded-md px-1 text-left"
    >
      {inner}
    </button>
  ) : (
    <div className="flex items-center justify-between gap-2">{inner}</div>
  );
};
const qline = (q: QualityStat) => qv({ avg: q.avg, unit: q.unit, decimals: q.decimals });

/** Plant status: cards by plant type, each with the selected sections for that plant. */
export function PlantStatus({
  f,
  plants,
  meta,
  periodName,
  open,
}: {
  f: OverviewFilters;
  plants: PlantAnalytics[];
  meta: Map<string, OverviewPlant>;
  periodName: string;
  open: Open;
}) {
  const router = useRouter();
  const types = [...new Set(plants.map((p) => p.type))].sort();
  const has = (s: string) => f.sections.includes(s as never);
  return (
    <Card className="mt-8">
      <CardHeader
        title="Plant status"
        subtitle="Period totals split by plant · quality shows the period average · click a plant for its full report"
        action={<span className="text-ink-500 text-xs">{plants.length} plants shown</span>}
      />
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
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {group.map((p) => {
                const h = healthOf(meta.get(p.plantId));
                return (
                  <Card
                    key={p.plantId}
                    interactive
                    padded={false}
                    className="p-4"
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
                    <p className="text-ink-900 mt-3 text-base font-semibold">{p.name}</p>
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
                      <div className="mt-4 space-y-2">
                        {has('treated') && (
                          <Group title="Treated volume" note={`${periodName} total`} tone="border-l-brand-500">
                            <Kv k="Period total" v={`${fmtNum(p.treated?.total, 1)} MLD`} />
                            <Kv
                              k="Capacity used"
                              v={p.capacityUsedPct == null ? '—' : `${fmtNum(p.capacityUsedPct, 0)}%`}
                            />
                          </Group>
                        )}
                        {has('power') && (
                          <Group title="Power consumed" note={`${periodName} total`} tone="border-l-warning-500">
                            <Kv k="Period total" v={`${fmtNum(p.power?.total, 0)} kWh`} />
                            <Kv
                              k="Average intensity"
                              v={p.powerKwhPerM3 == null ? '—' : `${fmtNum(p.powerKwhPerM3, 2)} kWh/m³`}
                            />
                          </Group>
                        )}
                        {has('chemicals') && (p.chemicals?.length ?? 0) > 0 && (
                          <Group title="Chemical consumption" note={`${periodName} total`} tone="border-l-purple-500">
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
                          <Group title="Inlet quality" note="Period average" tone="border-l-teal-500">
                            {p.inlet!.map((q) => (
                              <Kv key={q.code} k={q.name} v={qline(q)} />
                            ))}
                          </Group>
                        )}
                        {has('outlet') && (p.outlet?.length ?? 0) > 0 && (
                          <Group title="Outlet quality" note="Period average" tone="border-l-success-500">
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
      <CardHeader
        title="All plant summary"
        subtitle="Period totals and quality breakdowns, aligned with the plant status cards"
      />
      <MisTableShell minWidth={900}>
        <thead>
          <tr>
            <th className={cn(misTh, 'text-left')}>Plant</th>
            <th className={cn(misTh, 'text-left')}>Type</th>
            <th className={cn(misTh, 'text-right')}>Rated capacity (MLD)</th>
            {has('treated') && <th className={cn(misTh, 'text-right')}>Treated · total (MLD)</th>}
            {has('power') && <th className={cn(misTh, 'text-right')}>Power · total (kWh)</th>}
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
                <td className={cn(misTd, 'font-semibold')}>{p.name}</td>
                <td className={misTd}>{typeShort(p.type)}</td>
                <td className={cn(misTd, 'text-right')}>{fmtNum(p.capacityMld, 0)}</td>
                {has('treated') && (
                  <td className={cn(misTd, 'text-right')}>{p.hasData ? fmtNum(p.treated?.total, 1) : '—'}</td>
                )}
                {has('power') && (
                  <td className={cn(misTd, 'text-right')}>{p.hasData ? fmtNum(p.power?.total, 0) : '—'}</td>
                )}
                {has('chemicals') &&
                  chems.map((c) => (
                    <td key={c.code} className={cn(misTd, 'text-right')}>
                      {p.hasData ? fmtNum(p.chemicals?.find((x) => x.code === c.code)?.consumed, 0) : '—'}
                    </td>
                  ))}
                {has('inlet') && <td className={cn(misTd, 'h-auto py-2')}>{quality(p.inlet)}</td>}
                {has('outlet') && <td className={cn(misTd, 'h-auto py-2')}>{quality(p.outlet)}</td>}
                <td className={misTd}>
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
            <td className={misTd}>Selected scope total</td>
            <td className={misTd}>{totals.plants} plants</td>
            <td className={misTd} />
            {has('treated') && <td className={cn(misTd, 'text-right')}>{fmtNum(totals.treated, 1)} MLD</td>}
            {has('power') && <td className={cn(misTd, 'text-right')}>{fmtNum(totals.power, 0)} kWh</td>}
            {has('chemicals') &&
              chems.map((c) => (
                <td key={c.code} className={cn(misTd, 'text-right')}>
                  {fmtNum(c.total, 0)} {c.unit}
                </td>
              ))}
            {has('inlet') && <td className={misTd}>—</td>}
            {has('outlet') && <td className={misTd}>—</td>}
            <td className={misTd}>Period total</td>
          </tr>
        </tfoot>
      </MisTableShell>
    </Card>
  );
}

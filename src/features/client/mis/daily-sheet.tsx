'use client';

import { keepPreviousData, useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import { clientApi } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { qk } from '@/lib/query/keys';
import { cn } from '@/lib/utils';
import type { ReportTable } from '../engine-types';

type Row = Record<string, string | number | null>;

/** Inflow, EB power, BGE hours, BGE power: the four parameters of the day-by-day sheet. */
export const DAILY_SHEET_CODES = ['INFLOW', 'EB_KWH', 'BGE_HRS', 'BGE_KWH'];

/**
 * The day-by-day sheet (value + running total per parameter) for one plant, or several added together.
 * Rows are summed by date; running totals and the footer are worked out again from the summed days.
 */
export function useDailySheet(plantIds: string[], from: string | null, to: string | null, enabled: boolean) {
  const queries = useQueries({
    queries: plantIds.map((id) => ({
      queryKey: qk.client.misDaily(id, from ?? '', to ?? ''),
      queryFn: () =>
        clientApi.get<ReportTable>(`/plants/${id}/reports/daily`, {
          query: { from: from ?? undefined, to: to ?? undefined, params: DAILY_SHEET_CODES.join(',') },
        }),
      enabled: enabled && !!from && !!to,
      staleTime: 60_000,
      placeholderData: keepPreviousData,
    })),
  });
  const key = queries.map((q) => q.dataUpdatedAt).join('|');
  const table = useMemo(() => {
    const ok = queries.map((q) => q.data).filter((t): t is ReportTable => !!t && t.columns.length > 1);
    if (ok.length === 0) return undefined;
    if (ok.length === 1) return ok[0];
    const first = ok[0]!;
    const valueCols = first.columns.filter((c) => c.key !== 'date' && !c.key.endsWith('_cum'));
    const days = new Map<string, Row>();
    for (const t of ok)
      for (const r of t.rows) {
        const d = String(r.date);
        const acc = days.get(d) ?? { date: d };
        for (const c of valueCols) {
          const v = r[c.key] ?? null;
          acc[c.key] = v === null ? (acc[c.key] ?? null) : ((acc[c.key] as number | null) ?? 0) + (v as number);
        }
        days.set(d, acc);
      }
    const cum: Record<string, number> = {};
    const stats: Record<string, number[]> = {};
    const rows = [...days.values()]
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map((r) => {
        for (const c of valueCols) {
          const v = r[c.key];
          stats[c.key] ??= [];
          if (typeof v === 'number') {
            cum[c.key] = (cum[c.key] ?? 0) + v;
            stats[c.key]!.push(v);
          }
          r[`${c.key}_cum`] = cum[c.key] ?? 0;
        }
        return r;
      });
    const agg = (name: string, fn: (x: number[]) => number | null): Row => ({
      date: name,
      ...Object.fromEntries(valueCols.map((c) => [c.key, fn(stats[c.key] ?? [])])),
    });
    const sum = (x: number[]) => x.reduce((a, v) => a + v, 0);
    const footer = [
      agg('Total', sum),
      agg('Average', (x) => (x.length ? sum(x) / x.length : null)),
      agg('Maximum', (x) => (x.length ? Math.max(...x) : null)),
      agg('Minimum', (x) => (x.length ? Math.min(...x) : null)),
      agg('Days with data', (x) => x.length),
    ];
    return { ...first, rows, footer } satisfies ReportTable;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { table, loading: queries.some((q) => q.isLoading) };
}

const head =
  'sticky top-0 z-[2] border-b border-brand-700 bg-brand-800 px-3 py-2.5 text-center text-xs font-semibold text-white';

/** The navy banner + date-by-parameter table of the MIS report (same look in print). */
export function MisBanner({ title, plant }: { title: string; plant: string }) {
  return (
    <div className="bg-brand-800 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-xl px-5 py-3 text-white">
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      <p className="text-sm font-semibold">
        Plant Name: <span className="text-highlight text-base font-bold">{plant}</span>
      </p>
    </div>
  );
}

export function DailySheet({ table }: { table: ReportTable }) {
  const cols = table.columns;
  return (
    <div className="border-brand-800 scrollbar-thin overflow-auto rounded-xl border print:overflow-visible">
      <table className="tabular w-full min-w-[820px] border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th key={c.key} className={cn(head, i === 0 && 'text-left')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr key={String(r.date)} className="even:bg-brand-50">
              {cols.map((c, i) => (
                <td key={c.key} className={cn('border-line border-b px-3 py-1.5', i > 0 && 'text-right')}>
                  {i === 0 ? fmtDate(String(r.date)) : fmtNum(r[c.key] as number | null, 2)}
                </td>
              ))}
            </tr>
          ))}
          {(table.footer ?? []).map((r) => (
            <tr key={String(r.date)} className="bg-brand-100 font-semibold">
              {cols.map((c, i) => {
                const v = r[c.key];
                const blank = i > 0 && (c.key.endsWith('_cum') || v === null || v === undefined);
                return (
                  <td key={c.key} className={cn('border-line border-b px-3 py-1.5', i > 0 && 'text-right')}>
                    {i === 0 ? String(r.date) : blank ? '' : fmtNum(v as number, r.date === 'Days with data' ? 0 : 2)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

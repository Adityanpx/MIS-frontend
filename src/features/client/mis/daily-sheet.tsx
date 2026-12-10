'use client';

import { fmtDate, fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ReportTable } from '../engine-types';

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

'use client';

import { TableProperties } from 'lucide-react';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Flag } from '../engine-types';
import { flagText } from '../engine-ui';
import { MisTableShell, misTd, misTh } from '../mis/mis-tables';
import type { Row } from './report-kit';

export interface TrendParamMeta {
  code: string;
  name: string;
  unit: string;
  standardPerDay: number | null;
  averagePerDay: number | null;
  minimumPerDay: number | null;
  maximumPerDay: number | null;
  limitExceedEvents: number;
}

const stickyCol = 'sticky left-0 z-[1] bg-surface';
const thSticky = 'sticky left-0 z-[1] bg-brand-800';
const groupBorder = 'border-line border-l';
const num = (v: unknown, decimals = 2) => (typeof v === 'number' ? fmtNum(v, decimals) : '—');
const signed = (v: unknown, decimals = 2) =>
  typeof v === 'number' ? `${v > 0 ? '+' : ''}${fmtNum(v, decimals)}` : '—';

/**
 * The day-by-day table of the Parameter Trends report, styled like the MIS report's parameter tables
 * (dark header, dashed rows, variance coloured by direction) instead of the generic report DataTable.
 * One Standard / Actual / Variance column group per selected parameter; the bold footer (Standard /
 * Average / Minimum / Maximum Per Day, Limit Exceed Events) comes from the same API response.
 */
export function TrendTable({
  rows,
  footer,
  params,
  loading,
  error,
}: {
  rows: Row[] | undefined;
  footer: Row[] | undefined;
  params: TrendParamMeta[];
  loading?: boolean;
  error?: unknown;
}) {
  if (error) {
    return <EmptyState icon={<TableProperties />} title="Could not load the report" description={errorMessage(error)} />;
  }
  if (!rows || params.length === 0) return <Skeleton className="rounded-card h-96" />;
  const totalCols = 1 + params.length * 3;
  const width = 140 + params.length * 3 * 150;
  return (
    <div className={cn('transition-opacity', loading && 'opacity-60')}>
      <MisTableShell minWidth={Math.max(760, width)}>
        <thead>
          <tr>
            <th className={cn(misTh, thSticky)} />
            {params.map((p) => (
              <th key={p.code} colSpan={3} className={cn(misTh, groupBorder, 'text-center')}>
                {p.name} ({p.unit})
              </th>
            ))}
          </tr>
          <tr>
            <th className={cn(misTh, thSticky, 'text-left')}>Date</th>
            {params.flatMap((p) => [
              <th key={`${p.code}-std`} className={cn(misTh, groupBorder, 'text-right')}>
                Standard
              </th>,
              <th key={`${p.code}-act`} className={cn(misTh, 'text-right')}>
                Actual
              </th>,
              <th key={`${p.code}-var`} className={cn(misTh, 'text-right')}>
                Variance
              </th>,
            ])}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${String(r.date)}-${i}`} className="group">
              <td className={cn(misTd, stickyCol, 'text-ink-900 group-hover:bg-canvas font-medium whitespace-nowrap')}>
                {fmtDate(String(r.date))}
              </td>
              {params.flatMap((p) => {
                const flag = (r[`${p.code}_varFlag`] as Flag | undefined) ?? 'neutral';
                return [
                  <td key={`${p.code}-std`} className={cn(misTd, groupBorder, 'text-ink-500 text-right')}>
                    {num(r[`${p.code}_std`])}
                  </td>,
                  <td key={`${p.code}-act`} className={cn(misTd, 'text-ink-900 text-right font-semibold')}>
                    {num(r[`${p.code}_value`])}
                  </td>,
                  <td key={`${p.code}-var`} className={cn(misTd, 'text-right font-medium', flagText[flag])}>
                    {signed(r[`${p.code}_variance`])}
                  </td>,
                ];
              })}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td className={cn(misTd, 'text-ink-400 text-center')} colSpan={totalCols}>
                Nothing in this period.
              </td>
            </tr>
          )}
        </tbody>
        {footer && footer.length > 0 && (
          <tfoot>
            {footer.map((f) => (
              <tr key={String(f.date)}>
                <td className={cn(misTd, stickyCol, 'text-ink-900 border-b-0 font-semibold whitespace-nowrap')}>
                  {f.date}
                </td>
                {params.flatMap((p) => [
                  <td key={`${p.code}-std`} className={cn(misTd, groupBorder, 'text-ink-900 border-b-0 text-right font-semibold')}>
                    {num(f[`${p.code}_std`])}
                  </td>,
                  <td key={`${p.code}-act`} className={cn(misTd, 'text-ink-900 border-b-0 text-right font-semibold')}>
                    {num(f[`${p.code}_value`])}
                  </td>,
                  <td key={`${p.code}-var`} className={cn(misTd, 'border-b-0')} />,
                ])}
              </tr>
            ))}
          </tfoot>
        )}
      </MisTableShell>
    </div>
  );
}

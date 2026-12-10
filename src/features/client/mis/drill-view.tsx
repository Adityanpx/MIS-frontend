'use client';

import { useQueries } from '@tanstack/react-query';
import { Download, FileDown, FileSpreadsheet, Printer, Table2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { clientApi, errorMessage } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { fmtDate, fmtNum } from '@/lib/format';
import { qk } from '@/lib/query/keys';
import { cn } from '@/lib/utils';
import { ALL, usePlantSelection, useQueryState } from '../company-filter';
import type { ReportTable } from '../engine-types';

type Row = Record<string, string | number | null>;

const DRILL_PARAMS = ['view', 'item', 'field', 'dfrom', 'dto'];
const isNum = (v: unknown): v is number => typeof v === 'number';
const sum = (x: number[]) => x.reduce((a, v) => a + v, 0);
const STAT: Record<string, (x: number[]) => number | null> = {
  Total: sum,
  Average: (x) => (x.length ? sum(x) / x.length : null),
  Maximum: (x) => (x.length ? Math.max(...x) : null),
  Minimum: (x) => (x.length ? Math.min(...x) : null),
  'Days with data': (x) => x.length,
};

/**
 * "All plants": one table, date by date, worked out like the figure that was clicked (totals added, levels
 * averaged). The limit column becomes the number of plants over their limit that day.
 */
function combine(tables: ReportTable[]): ReportTable {
  const first = tables[0]!;
  if (tables.length === 1) return first;
  const average = (first.meta as { merge?: string } | undefined)?.merge === 'avg';
  const cols = first.columns.slice(1);
  const byDate = new Map<string, Row[]>();
  for (const t of tables)
    for (const r of t.rows as Row[]) byDate.set(String(r.date), [...(byDate.get(String(r.date)) ?? []), r]);

  const rows = [...byDate.keys()].sort().map((date) => {
    const group = byDate.get(date)!;
    const out: Row = { date };
    for (const c of cols) {
      const values = group.map((r) => r[c.key]);
      const nums = values.filter(isNum);
      if (c.key === 'exceeded') out[c.key] = values.filter((v) => v === 'YES').length || '';
      else if (c.key === 'description') out[c.key] = [...new Set(values.filter(Boolean))].join('; ');
      else out[c.key] = nums.length ? sum(nums) / (average ? nums.length : 1) : null;
    }
    return out;
  });

  const footer = ((first.footer ?? []) as Row[]).map((f) => {
    const name = String(f.date);
    const out: Row = { date: name };
    for (const c of cols) {
      const used = tables.some((t) => (t.footer as Row[] | undefined)?.some((r) => r.date === name && isNum(r[c.key])));
      if (used) out[c.key] = STAT[name]?.(rows.map((r) => r[c.key]).filter(isNum)) ?? null;
    }
    return out;
  });

  return {
    ...first,
    columns: first.columns.map((c) => (c.key === 'exceeded' ? { ...c, header: 'Plants over limit' } : c)),
    rows,
    footer,
  };
}

function show(v: Row[string] | undefined, numFmt: string | undefined, footerName?: string) {
  if (v === null || v === undefined || v === '') return footerName ? '' : numFmt ? '—' : '';
  if (v === 'YES') return <span className="text-danger-600 font-semibold">Yes</span>;
  if (typeof v !== 'number') return v;
  return fmtNum(v, footerName === 'Days with data' || !numFmt?.includes('.00') ? 0 : 2);
}

const th =
  'sticky top-0 z-[2] border-b border-brand-700 bg-brand-800 px-3 py-2.5 text-center text-xs font-semibold text-white';

function Sheet({ table }: { table: ReportTable }) {
  const cols = table.columns;
  const align = (i: number, numFmt?: string) => (i > 0 && (numFmt || cols[i]!.key === 'exceeded') ? 'text-right' : '');
  return (
    <div className="border-brand-800 bg-surface scrollbar-thin overflow-auto rounded-xl border print:overflow-visible">
      <table className="tabular w-full min-w-[420px] border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th key={c.key} className={cn(th, i === 0 && 'text-left')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(table.rows as Row[]).map((r) => (
            <tr key={String(r.date)} className="even:bg-brand-50">
              {cols.map((c, i) => (
                <td key={c.key} className={cn('border-line border-b px-3 py-1.5', align(i, c.numFmt))}>
                  {i === 0 ? fmtDate(String(r.date)) : show(r[c.key], c.numFmt)}
                </td>
              ))}
            </tr>
          ))}
          {((table.footer ?? []) as Row[]).map((r) => (
            <tr key={String(r.date)} className="bg-brand-100 font-semibold">
              {cols.map((c, i) => (
                <td key={c.key} className={cn('border-line border-b px-3 py-1.5', align(i, c.numFmt))}>
                  {i === 0 ? String(r.date) : show(r[c.key], c.numFmt, String(r.date))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const csvCell = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;

/** /mis/detail — the day-by-day values behind one figure of the MIS report, and nothing else. */
export function MisDrillView() {
  const signedIn = useClientAuth().status === 'authenticated';
  const sel = usePlantSelection({ allowAll: true });
  const { get, sp } = useQueryState();
  const [busy, setBusy] = useState<'xlsx' | 'pdf' | null>(null);

  const kind = get('kind');
  const query = {
    view: get('view'),
    item: get('item'),
    field: get('field'),
    from: get('dfrom'),
    to: get('dto'),
    standard: kind === 'bidding' || kind === 'actual' ? kind : undefined,
  };
  const ready = !!(query.view && query.item && query.from && query.to);

  const queries = useQueries({
    queries: sel.selected.map((p) => ({
      queryKey: qk.client.misDrill(p.plantId, query),
      queryFn: () => clientApi.get<ReportTable>(`/plants/${p.plantId}/reports/drill`, { query }),
      enabled: signedIn && ready,
      staleTime: 60_000,
    })),
  });
  const loading = ready && queries.some((q) => q.isLoading);
  // with several plants, one that lacks this item (or had not started) is simply left out
  const tables = queries.map((q) => q.data).filter((t): t is ReportTable => !!t);
  const table = !loading && tables.length ? combine(tables) : undefined;

  const combined = sel.plant === ALL;
  const plantLabel = combined ? `All plants (${tables.length})` : (sel.selected[0]?.name ?? '');
  const name = (table?.meta as { name?: string } | undefined)?.name ?? 'Day-by-day values';
  const dates = ready
    ? query.from === query.to
      ? fmtDate(query.to!)
      : `${fmtDate(query.from!)} – ${fmtDate(query.to!)}`
    : '';

  const back = new URLSearchParams(sp.toString());
  for (const k of DRILL_PARAMS) back.delete(k);

  const download = async (format: 'xlsx' | 'pdf') => {
    setBusy(format);
    try {
      await clientApi.download(`/plants/${sel.plant}/reports/drill`, {
        query: { ...query, format },
        fallbackName: `${name}.${format}`,
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const downloadCsv = () => {
    if (!table) return;
    const lines = [table.columns.map((c) => csvCell(c.header)).join(',')];
    for (const r of [...table.rows, ...(table.footer ?? [])] as Row[])
      lines.push(table.columns.map((c) => csvCell(r[c.key])).join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }));
    a.download = `${name} ${query.from} to ${query.to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHeader
        title={name}
        subtitle={`${plantLabel} · ${dates}`}
        crumbs={[{ label: 'MIS report', href: `/mis?${back.toString()}` }, { label: name }]}
        actions={
          <>
            <Button variant="secondary" className="no-print" disabled={!table} onClick={() => window.print()}>
              <Printer /> Print
            </Button>
            {combined ? (
              <Button className="no-print" disabled={!table} onClick={downloadCsv}>
                <Download /> Download CSV
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  className="no-print"
                  disabled={!table}
                  loading={busy === 'xlsx'}
                  onClick={() => void download('xlsx')}
                >
                  <FileSpreadsheet /> Excel
                </Button>
                <Button
                  className="no-print"
                  disabled={!table}
                  loading={busy === 'pdf'}
                  onClick={() => void download('pdf')}
                >
                  <FileDown /> PDF
                </Button>
              </>
            )}
          </>
        }
      />
      {loading ? (
        <Skeleton className="rounded-card h-[420px]" />
      ) : table ? (
        <Sheet table={table} />
      ) : (
        <Card>
          <EmptyState
            icon={<Table2 />}
            title={ready ? 'The values could not be loaded' : 'Nothing selected'}
            description={
              ready
                ? errorMessage(queries.find((q) => q.error)?.error)
                : 'Open the MIS report and click a value to see it day by day.'
            }
          />
        </Card>
      )}
    </>
  );
}

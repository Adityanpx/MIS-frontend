'use client';

import { Download, Factory, FileDown, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { clientApi, errorMessage } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { can } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { typeShort, useQueryState } from '../company-filter';
import { useOverview } from '../engine-queries';
import { dailyQueryOf, parseFilters, resolvePeriod, useDaily, type DetailTable, type SectionId } from './analytics';

const TITLE: Record<string, string> = {
  treated: 'Plant-wise daily Total Treated Volume',
  power: 'Plant-wise daily Total Board Electricity Consumed',
  biogas: 'Plant-wise daily Total Biogas Power Generated',
  chemical: 'Plant-wise daily chemical consumption',
  inlet: 'Plant-wise daily inlet quality',
  outlet: 'Plant-wise daily outlet quality',
  plant: 'Plant report',
};
const KIND_OF: Record<SectionId, string> = {
  treated: 'treated',
  power: 'power',
  biogas: 'biogas',
  chemicals: 'chemical',
  inlet: 'inlet',
  outlet: 'outlet',
};

const cell = (v: string | number | null | undefined, decimals: number) =>
  v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? fmtNum(v, decimals) : v;

function Sheet({ t }: { t: DetailTable }) {
  const th =
    'sticky top-0 z-[2] border-b border-brand-700 bg-brand-800 px-3 py-2 text-center text-xs font-semibold text-white';
  return (
    <div className="mb-5 last:mb-0">
      <h4 className="text-ink-900 mb-2 text-sm font-semibold">{t.title}</h4>
      <div className="border-brand-800 scrollbar-thin max-h-[560px] overflow-auto rounded-xl border print:max-h-none print:overflow-visible">
        <table className="tabular w-full min-w-[420px] border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr>
              {t.columns.map((c, i) => (
                <th key={c.key} className={cn(th, i === 0 && 'text-left')}>
                  {c.header}
                  {c.std && <span className="block text-[10px] font-normal text-white/80">Standard: {c.std}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r) => (
              <tr key={String(r.date)} className="even:bg-brand-50">
                {t.columns.map((c, i) => (
                  <td key={c.key} className={cn('border-line border-b px-3 py-1.5', i > 0 && 'text-right')}>
                    {i === 0 ? fmtDate(String(r.date)) : cell(r[c.key], c.decimals ?? 2)}
                  </td>
                ))}
              </tr>
            ))}
            {t.footer.map((r) => (
              <tr key={String(r.date)} className="bg-brand-100 font-semibold">
                {t.columns.map((c, i) => (
                  <td key={c.key} className={cn('border-line border-b px-3 py-1.5', i > 0 && 'text-right')}>
                    {i === 0 ? String(r.date) : cell(r[c.key], r.date === 'Days with data' ? 0 : (c.decimals ?? 2))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const csvCell = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;

/** A card's report: the daily tables of every plant in the selection, or of the one plant clicked. */
export function OverviewDetailView() {
  const { get } = useQueryState();
  const o = useOverview().data;
  const f = useMemo(() => parseFilters(get), [get]);
  const period = useMemo(() => resolvePeriod(f.period), [f.period]);
  const kind = get('kind') ?? 'treated';
  const chem = get('chem') && /^[A-Z0-9_]+$/.test(get('chem')!) ? get('chem') : undefined;
  const plantId = get('plantId');

  // the plant report shows exactly the sections that were selected on the overview
  const kinds = useMemo(
    () => (kind === 'plant' ? [...new Set(f.sections.map((s) => KIND_OF[s]))] : [kind]),
    [kind, f.sections],
  );
  const ids = useMemo(() => {
    if (plantId) return [plantId];
    const live = (o?.plants ?? []).filter((p) => p.setupStatus === 'live');
    if (f.plant !== 'all') return [f.plant];
    return f.type === 'all' ? undefined : live.filter((p) => p.type === f.type).map((p) => p.plantId);
  }, [o, plantId, f.plant, f.type]);

  const request = {
    from: period.from,
    to: period.to,
    kinds,
    chem: kind === 'chemical' ? chem : undefined,
    plants: ids,
  };
  const q = useDaily({ ...request, enabled: !!o && (ids === undefined || ids.length > 0) });
  const [busy, setBusy] = useState(false);
  const plants = (q.data?.plants ?? []).filter((p) => p.tables.length > 0);
  // Exports are a Client Admin / editor action; everyone with reports.view can still see the tables on screen.
  const roleOf = useMemo(() => new Map((o?.plants ?? []).map((p) => [p.plantId, p.myRole])), [o]);
  const canDownload = plants.length > 0 && plants.every((p) => can(roleOf.get(p.plantId), 'reports.download'));
  const one = plantId ? plants[0] : undefined;
  const chemName = chem ? plants.flatMap((p) => p.tables).find((t) => t.key === `chemical:${chem}`)?.title : undefined;
  const title =
    kind === 'plant' && one
      ? one.name
      : kind === 'chemical' && chemName
        ? `${chemName.replace(/ \(.*\)$/, '')} consumption by plant`
        : (TITLE[kind] ?? 'Report');

  const download = () => {
    const out: string[] = [];
    for (const p of plants)
      for (const t of p.tables) {
        out.push([csvCell('Plant'), csvCell('Table'), ...t.columns.map((c) => csvCell(c.header))].join(','));
        for (const r of [...t.rows, ...t.footer])
          out.push([csvCell(p.name), csvCell(t.title), ...t.columns.map((c) => csvCell(r[c.key]))].join(','));
        out.push('');
      }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([out.join('\r\n')], { type: 'text/csv' }));
    a.download = `${kind}-${period.from}-${period.to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const downloadPdf = async () => {
    setBusy(true);
    try {
      await clientApi.download('/overview/analytics/daily', {
        query: { ...dailyQueryOf(request), format: 'pdf', title },
        fallbackName: `${kind}-${period.from}-${period.to}.pdf`,
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={title}
        subtitle={`${period.name} · ${period.dates} · ${plants.length} plant${plants.length === 1 ? '' : 's'}`}
        crumbs={[{ label: 'Overview', href: '/' }, { label: title }]}
        actions={
          canDownload && (
            <>
              <Button variant="secondary" className="no-print" disabled={!plants.length} onClick={download}>
                <Download />
                Download CSV
              </Button>
              <Button
                variant="secondary"
                className="no-print"
                disabled={!plants.length}
                onClick={() => window.print()}
              >
                <Printer />
                Print
              </Button>
              <Button className="no-print" disabled={!plants.length} loading={busy} onClick={() => void downloadPdf()}>
                <FileDown />
                Download PDF
              </Button>
            </>
          )
        }
      />
      {q.isLoading || (!o && !q.isError) ? (
        <Skeleton className="rounded-card h-[420px]" />
      ) : q.isError && !q.data ? (
        <Card>
          <EmptyState icon={<Factory />} title="The report could not be loaded" description={errorMessage(q.error)} />
        </Card>
      ) : plants.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Factory />}
            title="Nothing to show"
            description="No plant has data for this period. Go back and change the reporting period or the plant selection."
          />
        </Card>
      ) : (
        <div className={cn('space-y-6', q.isPlaceholderData && 'opacity-60')}>
          {plants.map((p) => (
            <Card key={p.plantId} className="break-inside-auto">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h3 className="text-ink-900 text-base font-semibold">{p.name}</h3>
                  <Badge tone="neutral" shape="tag">
                    {typeShort(p.type)}
                  </Badge>
                </div>
                <span className="text-ink-500 text-xs">{p.tables[0]?.rows.length ?? 0} daily records</span>
              </div>
              {p.tables.map((t) => (
                <Sheet key={t.key} t={t} />
              ))}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

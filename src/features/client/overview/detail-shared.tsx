import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { clientApi, errorMessage } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { can } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { OverviewPlant } from '../engine-types';
import {
  dailyQueryOf,
  useDaily,
  type DetailTable,
  type OverviewFilters,
  type ResolvedPeriod,
  type SectionId,
} from './analytics';

export const TITLE: Record<string, string> = {
  treated: 'Plant-wise daily Total Treated Volume',
  power: 'Plant-wise daily Total Board Electricity Consumed',
  biogas: 'Plant-wise daily Total Biogas Power Generated',
  chemical: 'Plant-wise daily chemical consumption',
  inlet: 'Plant-wise daily inlet quality',
  outlet: 'Plant-wise daily outlet quality',
  plant: 'Plant report',
};
export const KIND_OF: Record<SectionId, string> = {
  treated: 'treated',
  power: 'power',
  biogas: 'biogas',
  chemicals: 'chemical',
  inlet: 'inlet',
  outlet: 'outlet',
};

const cell = (v: string | number | null | undefined, decimals: number) =>
  v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? fmtNum(v, decimals) : v;

/** One drill-down table: a sticky-header sheet with the footer's Total/Average/Min/Max rows picked out. */
export function Sheet({ t }: { t: DetailTable }) {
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

export interface DetailRequest {
  kind: string;
  chem?: string;
  plantId?: string | null;
}

/**
 * A card's report: the daily tables of every plant in the selection, or of the one plant clicked.
 * Shared by the full-page `/overview/detail` route and the in-page card-detail popup, so both show
 * exactly the same figures and the same export permission.
 */
export function useDetailReport(
  req: DetailRequest,
  f: OverviewFilters,
  period: ResolvedPeriod,
  o: { plants: OverviewPlant[] } | undefined,
  enabled = true,
) {
  const { kind, plantId } = req;
  const chem = req.chem && /^[A-Z0-9_]+$/.test(req.chem) ? req.chem : undefined;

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
  const q = useDaily({ ...request, enabled: enabled && !!o && (ids === undefined || ids.length > 0) });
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

  return { q, plants, canDownload, title, download, downloadPdf, busy };
}

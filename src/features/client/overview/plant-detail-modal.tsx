'use client';

import { Download, FileDown, Factory } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { typeShort } from '../company-filter';
import { usePlantDaily, type DailyReq, type PlantDaily, type PlantDailyFoot } from './plant-analytics';
import type { PlantSection } from './portfolio-cards';

const cell = (v: string | number | null | undefined, decimals: number) =>
  v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? fmtNum(v, decimals) : String(v);

const footText = (f: PlantDailyFoot, decimals: number) =>
  f.days
    ? `${f.value ?? 0} day${f.value === 1 ? '' : 's'}`
    : f.value === null
      ? '—'
      : `${fmtNum(f.value, decimals)}${f.unit ? ` (${f.unit})` : ''}`;

function downloadCsv(d: PlantDaily) {
  const q = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const out: string[] = [];
  out.push([q('Date'), ...d.columns.map((c) => q(c.header))].join(','));
  for (const r of d.rows)
    out.push([q(fmtDate(String(r.date))), ...d.columns.map((c) => q(cell(r[c.key], c.decimals)))].join(','));
  out.push('');
  for (const f of d.footer) out.push([q(f.label), q(footText(f, d.columns[0]?.decimals ?? 0))].join(','));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out.join('\r\n')], { type: 'text/csv' }));
  a.download = `${d.title}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function DailyTable({ d }: { d: PlantDaily }) {
  const footDecimals = d.columns[0]?.decimals ?? 0;
  return (
    <div className="border-brand-800 scrollbar-thin max-h-[55vh] overflow-auto rounded-xl border">
      <table className="tabular w-full min-w-130 border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            <th className="border-brand-700 bg-brand-800 sticky top-0 z-2 border-b px-3 py-2 text-left text-xs font-semibold text-white">
              Date
            </th>
            {d.columns.map((c) => (
              <th
                key={c.key}
                className={cn(
                  'border-brand-700 sticky top-0 z-2 border-b px-3 py-2 text-right text-xs font-semibold text-white',
                  c.key === 'absent' ? 'bg-danger-600' : 'bg-brand-800',
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.rows.map((r) => (
            <tr key={String(r.date)} className="even:bg-brand-50">
              <td className="border-line border-b px-3 py-1.5">{fmtDate(String(r.date))}</td>
              {d.columns.map((c) => {
                const v = r[c.key];
                const std = r.standard;
                const out =
                  c.flag && typeof v === 'number' && typeof std === 'number' && (c.flag === 'below' ? v < std : v > std);
                return (
                  <td
                    key={c.key}
                    className={cn(
                      'border-line border-b px-3 py-1.5 text-right',
                      (out || c.key === 'absent') && 'text-danger-600 font-semibold',
                    )}
                  >
                    {cell(v, c.decimals)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          {d.footer.map((f) => {
            const red = f.exceeded || (d.kind === 'staff' && f.label.endsWith('Absent'));
            return (
              <tr key={f.label} className={cn('font-semibold', red ? 'bg-danger-50' : 'bg-success-50')}>
                <td className={cn('border-line border-b px-3 py-1.5', red && 'text-danger-600')}>{f.label}</td>
                <td
                  colSpan={d.columns.length}
                  className={cn('border-line border-b px-3 py-1.5 text-right', red && 'text-danger-600')}
                >
                  {footText(f, footDecimals)}
                </td>
              </tr>
            );
          })}
        </tfoot>
      </table>
    </div>
  );
}

/** The day-by-day popup of a card: the table plus the Total/Average/Minimum/Maximum/Limit footer. */
export function DetailModal({
  open,
  data: d,
  plantSections,
  loading,
  error,
  onOpenChange,
}: {
  open: boolean;
  data: PlantDaily | null;
  plantSections?: PlantSection[];
  loading?: boolean;
  error?: unknown;
  onOpenChange: (open: boolean) => void;
}) {
  const multiPlant = plantSections && plantSections.length > 1;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={d?.title ?? 'Details'}
      description={d ? `Selected period · ${d.dataDays} record${d.dataDays === 1 ? '' : 's'}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {d && d.rows.length > 0 && (
            <>
              <Button variant="secondary" onClick={() => downloadCsv(d)}>
                <Download />
                Export Excel
              </Button>
              <Button onClick={() => window.print()}>
                <FileDown />
                Export PDF
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="max-h-[65vh] overflow-y-auto pr-1">
        {loading ? (
          <Skeleton className="rounded-card h-64" />
        ) : error ? (
          <EmptyState icon={<Factory />} title="Could not load the details" description={errorMessage(error)} />
        ) : !d || d.rows.length === 0 ? (
          <EmptyState
            icon={<Factory />}
            title="Nothing to show"
            description="No daily records for this card in the selected period."
          />
        ) : multiPlant ? (
          <div className="space-y-6">
            {plantSections.map((s) => (
              <div key={s.plantId}>
                <div className="mb-2 flex items-center gap-2">
                  <Factory className="text-brand-600 size-4" />
                  <span className="text-sm font-semibold">{s.name}</span>
                  <Badge tone="neutral" className="text-xs">{typeShort(s.type)}</Badge>
                </div>
                {s.detail.rows.length === 0 ? (
                  <p className="text-ink-500 text-sm">No records for this plant in the selected period.</p>
                ) : (
                  <DailyTable d={s.detail} />
                )}
              </div>
            ))}
          </div>
        ) : (
          <DailyTable d={d} />
        )}
      </div>
    </Modal>
  );
}

/** A plant-user card's popup: one plant's days, fetched when the card is clicked. */
export function PlantDetailModal({
  req,
  onOpenChange,
}: {
  req: DailyReq | null;
  onOpenChange: (open: boolean) => void;
}) {
  const q = usePlantDaily(req);
  return (
    <DetailModal
      open={req !== null}
      data={q.data ?? null}
      loading={q.isLoading}
      error={q.isError ? q.error : null}
      onOpenChange={onOpenChange}
    />
  );
}

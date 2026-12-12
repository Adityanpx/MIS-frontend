'use client';

import { Download, Factory, FileDown, Printer } from 'lucide-react';
import { useMemo } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { typeShort, useQueryState } from '../company-filter';
import { useOverview } from '../engine-queries';
import { parseFilters, resolvePeriod } from './analytics';
import { Sheet, useDetailReport } from './detail-shared';

/** A card's report as its own page: the daily tables of every plant in the selection, or of the one plant clicked. */
export function OverviewDetailView() {
  const { get } = useQueryState();
  const o = useOverview().data;
  const f = useMemo(() => parseFilters(get), [get]);
  const period = useMemo(() => resolvePeriod(f.period), [f.period]);
  const kind = get('kind') ?? 'treated';
  const chem = get('chem');
  const plantId = get('plantId');

  const { q, plants, canDownload, title, download, downloadPdf, busy } = useDetailReport(
    { kind, chem, plantId },
    f,
    period,
    o,
  );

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
              <Button variant="secondary" className="no-print" disabled={!plants.length} onClick={() => window.print()}>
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

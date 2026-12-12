'use client';

import { Download, Factory, FileDown, Printer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { typeShort } from '../company-filter';
import type { OverviewPlant } from '../engine-types';
import type { OverviewFilters, ResolvedPeriod } from './analytics';
import { Sheet, useDetailReport, type DetailRequest } from './detail-shared';

/** What a card click opens: which report, and (for a chemical tile or a plant tile) which one. */
export type CardRequest = DetailRequest | null;

/**
 * The mockup's "click a card, see the detail" popup: same day-by-day tables and the same
 * Export/Print actions as the full `/overview/detail` page, shown in place instead of navigating away.
 */
export function CardDetailModal({
  req,
  f,
  period,
  o,
  onOpenChange,
}: {
  req: CardRequest;
  f: OverviewFilters;
  period: ResolvedPeriod;
  o: { plants: OverviewPlant[] } | undefined;
  onOpenChange: (open: boolean) => void;
}) {
  const { q, plants, canDownload, title, download, downloadPdf, busy } = useDetailReport(
    req ?? { kind: 'treated' },
    f,
    period,
    o,
    req !== null,
  );

  return (
    <Modal
      open={req !== null}
      onOpenChange={onOpenChange}
      size="xl"
      title={title}
      description={`${period.name} · ${period.dates} · ${plants.length} plant${plants.length === 1 ? '' : 's'}`}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {canDownload && (
            <>
              <Button variant="secondary" disabled={!plants.length} onClick={download}>
                <Download />
                Export Excel
              </Button>
              <Button variant="secondary" disabled={!plants.length} onClick={() => window.print()}>
                <Printer />
                Print
              </Button>
              <Button disabled={!plants.length} loading={busy} onClick={() => void downloadPdf()}>
                <FileDown />
                Export PDF
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="max-h-[65vh] overflow-y-auto pr-1">
        {q.isLoading || (!o && !q.isError) ? (
          <Skeleton className="rounded-card h-64" />
        ) : q.isError && !q.data ? (
          <EmptyState icon={<Factory />} title="The report could not be loaded" description={errorMessage(q.error)} />
        ) : plants.length === 0 ? (
          <EmptyState
            icon={<Factory />}
            title="Nothing to show"
            description="No plant has data for this period. Change the reporting period or the plant selection and try again."
          />
        ) : (
          <div className={cn('space-y-6', q.isPlaceholderData && 'opacity-60')}>
            {plants.map((p) => (
              <div key={p.plantId}>
                <div className="mb-3 flex items-center justify-between gap-3">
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
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

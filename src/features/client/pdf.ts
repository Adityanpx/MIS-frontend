'use client';

import { toast } from 'sonner';
import { clientApi } from '@/lib/api';
import type { PdfDoc } from './engine-types';

/**
 * The PDF of one date (MIS A4 / dashboard A3 / logsheet A4), handed back for the preview before it is saved:
 * the archived file, or built first when missing. `filter` (MIS page only): the Daily / Monthly / UTD and Actual /
 * Bidding picked on screen; the PDF prints exactly that.
 * A "Preparing your PDF…" toast shows while a build takes a few seconds.
 */
export async function fetchPlantPdf(
  plantId: string,
  date: string,
  type: PdfDoc['doc_type'],
  filter?: { period: string; kind: string; from?: string | null },
): Promise<Blob> {
  const wait = window.setTimeout(
    () => toast.message('Preparing your PDF…', { id: 'pdf-wait', duration: 20_000 }),
    2500,
  );
  try {
    const { blob } = await clientApi.fetchFile(`/plants/${plantId}/pdfs/file`, {
      query: { date, type, ...(filter ?? {}), from: filter?.from || undefined },
      fallbackName: `${type}-${date}.pdf`,
    });
    return blob;
  } finally {
    window.clearTimeout(wait);
    toast.dismiss('pdf-wait');
  }
}

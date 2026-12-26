'use client';

import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { downloadXlsx, pdfBlob, printDoc, saveBlob, type ExportDoc } from '@/lib/export/table-export';
import { cn } from '@/lib/utils';

/**
 * The three export buttons used everywhere: Excel (.xlsx), Download PDF (shows the PDF first, then saves it) and Print.
 * `doc` gives the records shown on screen; `excel` / `pdf` replace them with a server-made file where one exists.
 * Print: a clean page of `doc`'s tables, or the page itself (window.print) when there is no `doc`.
 */
export function ExportActions({
  fileName,
  title,
  doc,
  excel,
  pdf,
  print,
  disabled,
  className,
  size,
  blue,
  hide,
}: {
  fileName: string;
  title: string;
  doc?: () => ExportDoc | Promise<ExportDoc>;
  excel?: () => Promise<void>;
  pdf?: () => Promise<Blob>;
  print?: () => void;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  /** Solid blue buttons (Preventive Maintenance). */
  blue?: boolean;
  hide?: { excel?: boolean; pdf?: boolean; print?: boolean };
}) {
  const [busy, setBusy] = useState<'excel' | 'pdf' | 'print' | null>(null);
  const [preview, setPreview] = useState<{ url: string; blob: Blob } | null>(null);
  const base = fileName.replace(/\.(xlsx|xls|pdf|csv)$/i, '');

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  const run = async (kind: 'excel' | 'pdf' | 'print', job: () => Promise<void>) => {
    setBusy(kind);
    try {
      await job();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const onExcel = () =>
    run('excel', async () => {
      if (excel) await excel();
      else if (doc) await downloadXlsx(await doc(), base);
    });

  const onPdf = () =>
    run('pdf', async () => {
      const blob = pdf ? await pdf() : doc ? await pdfBlob(await doc()) : null;
      if (blob) setPreview({ url: URL.createObjectURL(blob), blob });
    });

  const onPrint = () =>
    run('print', async () => {
      if (print) print();
      else if (doc) printDoc(await doc());
      else window.print();
    });

  const variant = blue ? 'primary' : 'secondary';
  return (
    <>
      {!hide?.excel && (
        <Button variant={variant} size={size} className={className} disabled={disabled} loading={busy === 'excel'} onClick={() => void onExcel()}>
          <FileSpreadsheet /> Excel
        </Button>
      )}
      {!hide?.pdf && (
        <Button variant={variant} size={size} className={className} disabled={disabled} loading={busy === 'pdf'} onClick={() => void onPdf()}>
          <FileDown /> Download PDF
        </Button>
      )}
      {!hide?.print && (
        <Button variant={variant} size={size} className={className} disabled={disabled} loading={busy === 'print'} onClick={() => void onPrint()}>
          <Printer /> Print
        </Button>
      )}
      <Modal
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        size="2xl"
        title={<span className="text-[22px] font-bold text-[#174bff]">PDF preview</span>}
        description={`${title} · this is the file that will be downloaded`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreview(null)}>
              Close
            </Button>
            <Button
              onClick={() => {
                if (!preview) return;
                saveBlob(preview.blob, `${base}.pdf`);
                setPreview(null);
              }}
            >
              <FileDown /> Download PDF
            </Button>
          </>
        }
      >
        {preview ? (
          <div className="space-y-2">
            <iframe title="PDF preview" src={`${preview.url}#view=FitH`} className={cn('border-line h-[68vh] w-full rounded-xl border bg-white')} />
            <p className="text-ink-500 text-xs">
              Preview not showing?{' '}
              <a className="text-brand-500 underline" href={preview.url} target="_blank" rel="noreferrer">
                Open it in a new tab
              </a>
              .
            </p>
          </div>
        ) : (
          <Skeleton className="rounded-card h-[68vh]" />
        )}
      </Modal>
    </>
  );
}

/** A server file fetched for the PDF preview. */
export const asBlob = async (p: Promise<{ blob: Blob }>) => (await p).blob;

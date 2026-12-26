'use client';

import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { errorMessage } from '@/lib/api';
import { downloadXlsx, pdfBlob, printDoc, saveBlob, type ExportDoc } from '@/lib/export/table-export';

/** Prints a PDF file itself (not the page behind it) through a hidden frame. */
export function printPdfBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  };
  document.body.appendChild(frame);
  setTimeout(() => {
    frame.remove();
    URL.revokeObjectURL(url);
  }, 120_000);
}

/**
 * The PDF preview popup: shows the very file that will be saved, with Download PDF and Print.
 * `show(blob, title, fileName)` opens it; render `modal` once.
 */
export function usePdfPreview() {
  const [preview, setPreview] = useState<{ url: string; blob: Blob; title: string; name: string } | null>(null);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  const show = (blob: Blob, title: string, fileName: string) =>
    setPreview({ url: URL.createObjectURL(blob), blob, title, name: `${fileName.replace(/\.pdf$/i, '')}.pdf` });

  const modal: ReactNode = (
    <Modal
      open={!!preview}
      onOpenChange={(o) => !o && setPreview(null)}
      size="2xl"
      title={<span className="text-[22px] font-bold text-[#174bff]">PDF preview</span>}
      description={preview ? `${preview.title} · this is the file that will be downloaded` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={() => setPreview(null)}>
            Close
          </Button>
          <Button variant="secondary" onClick={() => preview && printPdfBlob(preview.blob)}>
            <Printer /> Print
          </Button>
          <Button
            onClick={() => {
              if (!preview) return;
              saveBlob(preview.blob, preview.name);
              setPreview(null);
            }}
          >
            <FileDown /> Download PDF
          </Button>
        </>
      }
    >
      {preview && (
        <div className="space-y-2">
          <iframe title="PDF preview" src={`${preview.url}#view=FitH`} className="border-line h-[68vh] w-full rounded-xl border bg-white" />
          <p className="text-ink-500 text-xs">
            Preview not showing?{' '}
            <a className="text-brand-500 underline" href={preview.url} target="_blank" rel="noreferrer">
              Open it in a new tab
            </a>
            .
          </p>
        </div>
      )}
    </Modal>
  );
  return { show, modal };
}

/**
 * The three export buttons used everywhere: Excel (.xlsx), Download PDF (shows the PDF first, then saves it) and Print.
 * `doc` gives the records shown on screen; `excel` / `pdf` replace them with a server-made file where one exists.
 * Print: `print` when given; else the PDF itself when `printPdf`; else a clean page of `doc`'s tables; else the page.
 */
export function ExportActions({
  fileName,
  title,
  doc,
  excel,
  pdf,
  print,
  printPdf,
  disabled,
  className,
  size,
  blue,
  hide,
  labels,
}: {
  fileName: string;
  title: string;
  doc?: () => ExportDoc | Promise<ExportDoc>;
  excel?: () => Promise<void>;
  /** A server PDF; null = it could not be previewed (it was opened in a new tab instead). */
  pdf?: () => Promise<Blob | null>;
  print?: () => void;
  /** Print the PDF file (a document such as an invoice or a logsheet) instead of the page. */
  printPdf?: boolean;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  /** Solid blue buttons (Preventive Maintenance). */
  blue?: boolean;
  hide?: { excel?: boolean; pdf?: boolean; print?: boolean };
  labels?: { excel?: string; pdf?: string; print?: string };
}) {
  const [busy, setBusy] = useState<'excel' | 'pdf' | 'print' | null>(null);
  const preview = usePdfPreview();
  const base = fileName.replace(/\.(xlsx|xls|pdf|csv)$/i, '');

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

  const makePdf = async () => (pdf ? await pdf() : doc ? await pdfBlob(await doc()) : null);

  const onExcel = () =>
    run('excel', async () => {
      if (excel) await excel();
      else if (doc) await downloadXlsx(await doc(), base);
    });

  const onPdf = () =>
    run('pdf', async () => {
      const blob = await makePdf();
      if (blob) preview.show(blob, title, base);
    });

  const onPrint = () =>
    run('print', async () => {
      if (print) print();
      else if (printPdf) {
        const blob = await makePdf();
        if (blob) printPdfBlob(blob);
      } else if (doc) printDoc(await doc());
      else window.print();
    });

  const variant = blue ? 'primary' : 'secondary';
  return (
    <>
      {!hide?.excel && (
        <Button variant={variant} size={size} className={className} disabled={disabled} loading={busy === 'excel'} onClick={() => void onExcel()}>
          <FileSpreadsheet /> {labels?.excel ?? 'Excel'}
        </Button>
      )}
      {!hide?.pdf && (
        <Button variant={variant} size={size} className={className} disabled={disabled} loading={busy === 'pdf'} onClick={() => void onPdf()}>
          <FileDown /> {labels?.pdf ?? 'Download PDF'}
        </Button>
      )}
      {!hide?.print && (
        <Button variant={variant} size={size} className={className} disabled={disabled} loading={busy === 'print'} onClick={() => void onPrint()}>
          <Printer /> {labels?.print ?? 'Print'}
        </Button>
      )}
      {preview.modal}
    </>
  );
}

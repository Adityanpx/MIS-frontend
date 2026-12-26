import { adminApi } from '@/lib/api';
import type { ExportDoc } from '@/lib/export/table-export';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { labelize } from './kit';
import type { AdminInvoiceDetail, AdminPayment } from './types';

/**
 * A billing PDF (invoice, receipt, credit note) for the preview. The API hands out a signed link; when the browser
 * may not read that file directly, the link opens in a new tab as before and null is returned (no preview).
 */
export async function adminPdfBlob(path: string): Promise<Blob | null> {
  const { url } = await adminApi.get<{ url: string }>(path);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    return await res.blob();
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
    return null;
  }
}

/** One invoice as records (Excel): summary, lines with GST totals, payments, TDS and credit notes. */
export function invoiceDoc(i: AdminInvoiceDetail): ExportDoc {
  const igst = i.gstType === 'igst';
  const tdsSum = i.tds.reduce((s, t) => s + Number(t.amount), 0);
  return {
    title: `Invoice ${i.number ?? '(draft)'}`,
    subtitle: [i.clientName, i.plants, labelize(i.kind)].filter(Boolean).join(' · '),
    sections: [
      {
        heading: 'Summary',
        head: ['Invoice No', 'Issue date', 'Due date', 'Status', 'Total', 'Paid', 'TDS & credit notes', 'Balance'],
        rows: [[i.number ?? 'Draft', fmtDate(i.issueDate), fmtDate(i.dueDate), labelize(i.status), i.total,
          (Number(i.paid) + Number(i.advanceAdjusted)).toFixed(2), (tdsSum + Number(i.creditNoted)).toFixed(2), i.balance]],
      },
      {
        heading: `Lines · ${igst ? 'IGST' : 'CGST + SGST'} ${i.gstRatePct}% · place of supply ${i.placeOfSupply ?? '—'}`,
        head: ['Description', 'SAC', 'Qty', 'Rate', 'Taxable'],
        rows: [
          ...i.lines.map((l) => [l.description, l.sac ?? '', l.qty, l.rate, l.taxable]),
          ['Taxable', '', '', '', i.taxable],
          ...(igst ? [['IGST', '', '', '', i.igst]] : [['CGST', '', '', '', i.cgst], ['SGST', '', '', '', i.sgst]]),
          ['Round off', '', '', '', i.roundOff],
          ['Total', '', '', '', i.total],
        ],
      },
      {
        heading: 'Payments',
        head: ['Date', 'Mode', 'Reference', 'Status', 'Applied', 'Receipt'],
        rows: i.payments.map((p) => [fmtDate(p.paymentDate), labelize(p.mode), p.reference ?? '', labelize(p.status), p.amount, p.receiptNo ?? '']),
      },
      {
        heading: 'TDS',
        head: ['Deducted on', 'Section', 'Amount', 'Verified', 'Form 16A'],
        rows: i.tds.map((t) => [fmtDate(t.deductionDate), t.section, t.amount, t.verified ? 'Verified' : 'To verify', t.certificateStatus]),
      },
      {
        heading: 'Credit notes',
        head: ['Number', 'Date', 'Reason', 'Total'],
        rows: i.creditNotes.map((c) => [c.number, fmtDate(c.date), c.reason, c.total]),
      },
    ].filter((s) => s.heading === 'Summary' || s.rows.length > 0),
  };
}

/** One payment as records (Excel): its details and the invoices it was applied to. */
export function paymentDoc(p: AdminPayment): ExportDoc {
  return {
    title: `Payment · ${p.clientName}`,
    subtitle: `${fmtDate(p.paymentDate)} · ${labelize(p.mode)}${p.receiptNo ? ` · Receipt ${p.receiptNo}` : ''}`,
    sections: [
      {
        heading: 'Payment',
        head: ['Date', 'Mode', 'Amount', 'Status', 'Reference', 'Bank', 'Cheque date', 'Gateway fee', 'Cleared', 'Recorded', 'Receipt', 'Remarks'],
        rows: [[fmtDate(p.paymentDate), labelize(p.mode), p.amount, labelize(p.status), p.reference ?? '', p.bank ?? '',
          fmtDate(p.chequeDate), p.gatewayFee ?? '', fmtDate(p.clearedAt), fmtDateTime(p.createdAt), p.receiptNo ?? '', p.remarks ?? '']],
      },
      {
        heading: 'Applied to',
        head: ['Invoice', 'Amount'],
        rows: (p.allocations ?? []).map((a) => [a.invoiceNo ?? 'Invoice', a.amount]),
      },
    ],
  };
}

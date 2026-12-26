import type { ExportDoc } from '@/lib/export/table-export';
import { fmtDate, fmtDateTime } from '@/lib/format';
import type { LogsheetForm } from './types';

/** The submitted logsheet of one date as records (Excel): every block with its parameters and the stored values. */
export function logsheetDoc(form: LogsheetForm, plantName: string): ExportDoc {
  const l = form.logsheet;
  const value = (v: number | string | undefined, decimals: number) =>
    v === undefined || v === null ? '' : typeof v === 'number' ? Number(v.toFixed(Math.max(decimals, 0))) : v;
  return {
    title: `Logsheet · ${plantName}`,
    subtitle: [
      fmtDate(form.date),
      l ? `Version ${l.version}` : null,
      l?.submittedBy ? `Submitted by ${l.submittedBy}${l.submittedAt ? ` on ${fmtDateTime(l.submittedAt)}` : ''}` : null,
      l?.remarks ? `Remarks: ${l.remarks}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    sections: form.blocks
      .map((b) => ({
        heading: b.title,
        head: ['Parameter', 'Value', 'Unit'],
        rows: b.fields
          .filter((f) => f.inputMode !== 'calculated' || form.values[f.parameterId] !== undefined)
          .map((f) => [f.name, value(form.values[f.parameterId], f.decimals), f.unit]),
      }))
      .filter((s) => s.rows.length > 0),
  };
}

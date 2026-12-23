import type { ComplianceRecord, CopyType } from './compliance';
import { complianceStatus } from './compliance';

/** 'YYYY-MM-DD' → 'DD-MM-YYYY' (the client dashboard's date style); '—' when empty. */
export function fmtDmy(iso: string | null | undefined): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

/** 'DD-MM-YYYY' → 'YYYY-MM-DD'. '' → null (blank is allowed); a malformed or impossible date → 'invalid'. */
export function parseDmy(raw: string): string | null | 'invalid' {
  const t = raw.trim();
  if (!t) return null;
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(t);
  if (!m) return 'invalid';
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return 'invalid';
  return `${y}-${m[2]}-${m[1]}`;
}

export const rawAmount = (v: string) => v.replace(/,/g, '').trim();
/** 1000000 → '10,00,000' (Indian grouping, up to 2 decimals); '' stays ''. The API sends NUMERIC columns as strings. */
export function fmtAmount(v: string | number | null | undefined): string {
  const raw = rawAmount(String(v ?? ''));
  if (!raw) return '';
  const n = Number(raw);
  return Number.isFinite(n) ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n) : String(v);
}

// --- The client dashboard's colours, exactly (hex values from their stylesheet) ---
export const PILL = {
  expired: 'bg-[#fff0ef] text-[#b42318]',
  due: 'bg-[#fff6e5] text-[#9a6100]',
  valid: 'bg-[#e8f7f1] text-[#087f60]',
  unknown: 'bg-[#f1f4f7] text-[#526579]',
  na: 'bg-[#edf1f5] text-[#526579]',
} as const;
/** The "Next expiry" box: ≤30 days (or already expired) red, ≤60 amber, otherwise green. */
export function captionTone(days: number): string {
  if (days <= 30) return 'border-[#f0c4c0] bg-[#fff0ef] text-[#b42318]';
  if (days <= 60) return 'border-[#f0d393] bg-[#fff5df] text-[#925d00]';
  return 'border-[#bfe4d2] bg-[#eaf8f1] text-[#087f60]';
}
export const COPY_CHIP: Record<CopyType, string> = {
  original: 'border-[#cfe0f6] bg-[#eff6ff] text-[#2459bd]',
  renewal: 'border-[#b8e4d3] bg-[#eaf8f1] text-[#087f60]',
  amendment: 'border-[#d9c9f0] bg-[#f4effb] text-[#7041a6]',
  new: 'border-[#f1d49a] bg-[#fff6e5] text-[#9a6100]',
};
export const copyLabel = (c: CopyType) => c[0].toUpperCase() + c.slice(1);

// --- Export (Excel = an .xls HTML table like the client's; PDF = print a clean page of the same table) ---
const esc = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The export of one card. One plant: a single table. Client Admin: one table per plant, each under its plant heading
 * (the same grouping as the popup), so the file reads exactly like the screen.
 */
export function complianceExportTable(
  rows: ComplianceRecord[],
  label: string,
  groups?: Array<{ title: string; list: ComplianceRecord[] }>,
): string {
  if (groups) {
    return groups.map((g) => `<h3>${esc(g.title)}</h3>${complianceExportTable(g.list, label)}`).join('<br>');
  }
  const head = [
    'Document', 'Authority', 'BG Number', 'BG Value', 'Policy Number', 'Sum Assured Value',
    'Premium Amount', 'Persons Insured No', 'Document Code Number', 'Valid From', 'Expiry', 'Copy Type', 'Applicability',
    'Renewal Status', 'Notes',
  ];
  const body = rows.map((r) => {
    const cells = [
      r.document || label, r.authority ?? '', r.bgNumber ?? '', fmtAmount(r.bgValue),
      r.policyNumber ?? '', fmtAmount(r.sumAssuredValue), fmtAmount(r.premiumAmount), r.personsInsuredNo ?? '', r.codeNo ?? '—',
      fmtDmy(r.validFrom), fmtDmy(r.expiry), copyLabel(r.copyType), r.applicability === 'not_applicable' ? 'Not Applicable' : 'Applicable',
      complianceStatus(r).label, r.notes ?? '',
    ];
    return `<tr>${cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`;
  });
  return `<table border="1" cellspacing="0" cellpadding="5"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body.join('')}</tbody></table>`;
}

export function exportComplianceExcel(table: string, label: string) {
  const html = `<html><head><meta charset="utf-8"></head><body><h2>${esc(label)} Statutory Compliance</h2>${table}</body></html>`;
  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${`${label} Statutory Compliance`.replace(/[^a-z0-9]+/gi, '_')}_details.xls`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function exportCompliancePdf(table: string, label: string) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(
    `<html><head><meta charset="utf-8"><title>${esc(label)} Statutory Compliance</title><style>
      @page{size:A4 landscape;margin:12mm}body{font:11px/1.35 Arial,sans-serif;color:#17313a}h2{margin:0 0 10px;color:#174bff}
      table{border-collapse:collapse;width:100%}th,td{border:1px solid #cfd9e0;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eaf2f6}
    </style></head><body><h2>${esc(label)} Statutory Compliance</h2>${table}</body></html>`,
  );
  w.document.close();
  w.focus();
  w.print();
}

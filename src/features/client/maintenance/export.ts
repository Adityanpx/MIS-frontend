// Excel = an .xls HTML table and PDF = a printed page of the same tables, like the client's dashboard.
export interface ExportSection { heading: string; head: string[]; rows: Array<Array<string | number>> }

const esc = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const tables = (sections: ExportSection[]) =>
  sections.map((s) => `<h3>${esc(s.heading)}</h3><table border="1" cellspacing="0" cellpadding="5"><thead><tr>${s.head
    .map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.rows
    .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('');

export function exportExcel(title: string, sections: ExportSection[]) {
  const html = `<html><head><meta charset="utf-8"></head><body><h2>${esc(title)}</h2>${tables(sections)}</body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel' }));
  a.download = `${title.replace(/[^a-z0-9]+/gi, '_')}.xls`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function exportPdf(title: string, sections: ExportSection[]) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(`<html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page{size:A4 landscape;margin:12mm}body{font:11px/1.35 Arial,sans-serif;color:#17313a}h2{margin:0 0 10px;color:#174bff}
    table{border-collapse:collapse;width:100%}th,td{border:1px solid #cfd9e0;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eaf2f6}
  </style></head><body><h2>${esc(title)}</h2>${tables(sections)}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

/**
 * One way to turn on-screen records into files: a real .xlsx workbook (opens in Excel with no warning) and a real PDF
 * of text tables (records, not a picture of the screen). Both libraries load only when a file is asked for.
 */
export type ExportCell = string | number | null | undefined;
export interface ExportSection {
  heading?: string;
  head: string[];
  rows: ExportCell[][];
}
export interface ExportDoc {
  title: string;
  subtitle?: string;
  sections: ExportSection[];
}

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const safeFileName = (s: string) => s.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '') || 'export';

export function saveBlob(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

const clean = (v: ExportCell) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());

/** "1,23,456.50", "₹ 4,500" or "-12" become numbers in Excel; codes such as "007" or "BD-01" stay text. */
function asNumber(v: ExportCell): { n: number; rupee: boolean; decimals: number } | null {
  if (typeof v === 'number') return Number.isFinite(v) ? { n: v, rupee: false, decimals: v % 1 ? 2 : 0 } : null;
  const s = clean(v);
  const rupee = s.startsWith('₹');
  const t = s.replace(/^₹\s*/, '');
  if (!/^-?(\d{1,3}(,\d{2,3})+|\d+)(\.\d+)?$/.test(t) || /^-?0\d/.test(t)) return null;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? { n, rupee, decimals: (t.split('.')[1] ?? '').length } : null;
}

/* ------------------------------------------------------------------ Excel */

export async function xlsxBlob(doc: ExportDoc): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(doc.title.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31).trim() || 'Sheet1');
  const widths: number[] = [];
  const fit = (i: number, text: string) => {
    widths[i] = Math.min(60, Math.max(widths[i] ?? 8, text.length + 2));
  };

  ws.addRow([doc.title]).font = { bold: true, size: 14, color: { argb: 'FF174BFF' } };
  if (doc.subtitle) ws.addRow([doc.subtitle]).font = { italic: true, color: { argb: 'FF4A5A63' } };
  for (const s of doc.sections) {
    ws.addRow([]);
    if (s.heading) ws.addRow([s.heading]).font = { bold: true, size: 12 };
    const head = ws.addRow(s.head);
    head.eachCell((c, i) => {
      c.font = { bold: true };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF2F6' } };
      c.border = { bottom: { style: 'thin', color: { argb: 'FF9FB3BF' } } };
      c.alignment = { vertical: 'top', wrapText: true };
      fit(i - 1, String(c.value ?? ''));
    });
    for (const r of s.rows) {
      const row = ws.addRow(
        r.map((v) => {
          const num = asNumber(v);
          return num ? num.n : clean(v);
        }),
      );
      row.eachCell((c, i) => {
        const num = asNumber(r[i - 1]);
        if (num) c.numFmt = `${num.rupee ? '"₹"' : ''}#,##0${num.decimals ? `.${'0'.repeat(Math.min(num.decimals, 4))}` : ''}`;
        c.alignment = { vertical: 'top', wrapText: true };
        fit(i - 1, clean(r[i - 1]));
      });
    }
  }
  ws.columns.forEach((col, i) => {
    col.width = widths[i] ?? 12;
  });
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: XLSX_TYPE });
}

export async function downloadXlsx(doc: ExportDoc, fileName = safeFileName(doc.title)) {
  saveBlob(await xlsxBlob(doc), fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

/** Reads a server-made .xlsx back into sections, so its PDF shows exactly the same records. */
export async function docFromXlsx(blob: Blob, title: string, subtitle?: string): Promise<ExportDoc> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  const sections: ExportSection[] = [];
  wb.eachSheet((ws) => {
    const rows: ExportCell[][] = [];
    ws.eachRow((row) => {
      const values: ExportCell[] = [];
      for (let i = 1; i <= ws.columnCount; i++) {
        const c = row.getCell(i);
        const v = c.value;
        values.push(
          v === null || v === undefined
            ? ''
            : typeof v === 'number'
              ? v.toLocaleString('en-IN', { maximumFractionDigits: 2 })
              : v instanceof Date
                ? v.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', ...(v.getUTCHours() || v.getUTCMinutes() ? { timeStyle: 'short' } : {}) })
                : c.text,
        );
      }
      rows.push(values);
    });
    // a sheet may open with a title / subtitle line (one filled cell) before its column names
    const filled = (r: ExportCell[]) => r.filter((v) => clean(v)).length;
    const wide = Math.max(0, ...rows.map(filled)) > 1;
    const titles: string[] = [];
    while (wide && rows.length > 1 && filled(rows[0]) <= 1 && titles.length < 4) titles.push(clean(rows.shift()!.find((v) => clean(v))));
    if (!rows.length) return;
    const [head, ...body] = rows;
    const heading = titles[0] ?? (wb.worksheets.length > 1 ? ws.name : undefined);
    sections.push({ heading: heading === title ? titles[1] : heading, head: head.map(clean), rows: body });
  });
  return { title, subtitle, sections };
}

/* ------------------------------------------------------------------ PDF */

// The built-in PDF fonts carry Latin-1 only, so a few common signs are spelt out instead of printing as junk.
const PDF_TEXT: Record<string, string> = {
  '₹': 'Rs.', '–': '-', '—': '-', '−': '-', '…': '...', '‘': "'", '’': "'", '“': '"', '”': '"',
  '≤': '<=', '≥': '>=', '→': '->', '←': '<-', '•': '-', '✓': 'Yes', '✕': 'x', '×': 'x',
};
const pdfText = (v: ExportCell) =>
  clean(v)
    .replace(/[^\u0000-\u00ff]/g, (ch) => PDF_TEXT[ch] ?? '')
    .replace(/Rs\.\s*(?=[\d-])/g, 'Rs. ');

export async function pdfBlob(doc: ExportDoc): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const margin = 32;
  let y = margin + 4;

  pdf.setFont('helvetica', 'bold').setFontSize(15).setTextColor(23, 75, 255);
  pdf.text(pdfText(doc.title), margin, y + 10);
  y += 22;
  if (doc.subtitle) {
    pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(74, 90, 99);
    const lines = pdf.splitTextToSize(pdfText(doc.subtitle), pdf.internal.pageSize.getWidth() - margin * 2) as string[];
    pdf.text(lines, margin, y + 4);
    y += lines.length * 11 + 4;
  }

  if (!doc.sections.some((s) => s.rows.length)) {
    pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(23, 49, 58);
    pdf.text('No records to show.', margin, y + 14);
  }

  for (const s of doc.sections) {
    const cols = s.head.length;
    const size = cols > 16 ? 6 : cols > 12 ? 6.8 : cols > 8 ? 7.6 : 8.5;
    if (y > pdf.internal.pageSize.getHeight() - 90) {
      pdf.addPage();
      y = margin;
    }
    if (s.heading) {
      pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor(23, 49, 58);
      pdf.text(pdfText(s.heading), margin, y + 12);
      y += 18;
    }
    autoTable(pdf, {
      startY: y + 2,
      margin: { left: margin, right: margin, top: margin, bottom: margin + 10 },
      head: [s.head.map(pdfText)],
      body: s.rows.map((r) => s.head.map((_, i) => pdfText(r[i]))),
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: size, cellPadding: 3, textColor: [23, 49, 58], lineColor: [207, 217, 224], lineWidth: 0.5, overflow: 'linebreak', valign: 'top' },
      headStyles: { fillColor: [234, 242, 246], textColor: [23, 49, 58], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 252, 253] },
    });
    y = ((pdf as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 16;
  }

  const pages = pdf.getNumberOfPages();
  const stamp = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(120, 134, 142);
    const h = pdf.internal.pageSize.getHeight();
    const w = pdf.internal.pageSize.getWidth();
    pdf.text(`Generated ${pdfText(stamp)}`, margin, h - 16);
    pdf.text(`Page ${p} of ${pages}`, w - margin, h - 16, { align: 'right' });
  }
  return pdf.output('blob');
}

/* ------------------------------------------------------------------ print */

const esc = (v: ExportCell) =>
  clean(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A clean print page of the same tables (no buttons, no screen chrome). */
export function printDoc(doc: ExportDoc) {
  const w = window.open('', '_blank');
  if (!w) return;
  const tables = doc.sections
    .map(
      (s) =>
        `${s.heading ? `<h3>${esc(s.heading)}</h3>` : ''}<table><thead><tr>${s.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.rows
          .map((r) => `<tr>${s.head.map((_, i) => `<td>${esc(r[i])}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`,
    )
    .join('');
  w.document.write(`<html><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>
    @page{size:A4 landscape;margin:12mm}body{font:11px/1.35 Arial,sans-serif;color:#17313a}h2{margin:0 0 4px;color:#174bff}
    p{margin:0 0 10px;color:#4a5a63}h3{margin:14px 0 6px}table{border-collapse:collapse;width:100%}
    th,td{border:1px solid #cfd9e0;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eaf2f6}
  </style></head><body><h2>${esc(doc.title)}</h2>${doc.subtitle ? `<p>${esc(doc.subtitle)}</p>` : ''}${tables || '<p>No records to show.</p>'}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

/* ------------------------------------------------------------------ on-screen tables */

/**
 * The tables inside `root` as sections, each under the nearest heading above it. Anything marked `data-no-export`
 * (Edit buttons, filters) and the `no-print` controls are left out, so the file holds the records only.
 */
export function sectionsFromDom(root: HTMLElement): ExportSection[] {
  const skip = (el: Element) => !!el.closest('[data-no-export], .no-print') && root.contains(el.closest('[data-no-export], .no-print'));
  const text = (el: HTMLElement) => {
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[data-no-export], .no-print, button, svg').forEach((n) => n.remove());
    // block children are read as separate words, not glued together
    copy.querySelectorAll('div, p, br, li').forEach((n) => n.append(' '));
    return clean(copy.textContent);
  };
  const out: ExportSection[] = [];
  // headings met since the last table (e.g. a plant name, then the table's own title) are joined
  let headings: string[] = [];
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, [data-export-heading], table'))) {
    if (skip(el) || el.parentElement?.closest('table')) continue;
    if (el.tagName !== 'TABLE') {
      const t = text(el);
      if (t) headings.push(t);
      continue;
    }
    const heading = headings.length ? headings.join(' · ') : undefined;
    const grid: string[][] = [];
    let headRows = 0;
    for (const tr of Array.from((el as HTMLTableElement).rows)) {
      if (skip(tr)) continue;
      const cells: string[] = [];
      for (const c of Array.from(tr.cells)) {
        if (skip(c)) continue;
        cells.push(text(c));
        for (let i = 1; i < c.colSpan; i++) cells.push('');
      }
      if (!cells.some(Boolean)) continue;
      if (tr.parentElement?.tagName === 'THEAD') headRows++;
      grid.push(cells);
    }
    if (!grid.length) continue;
    const [head, ...rows] = headRows || grid[0].every(Boolean) ? grid : [[], ...grid];
    const width = Math.max(head.length, ...rows.map((r) => r.length));
    out.push({
      heading,
      head: Array.from({ length: width }, (_, i) => head[i] ?? ''),
      rows: rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')),
    });
    headings = [];
  }
  return out;
}

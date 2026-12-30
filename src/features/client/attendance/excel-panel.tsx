'use client';

import { Download, FileUp } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { ATTENDANCE_STATUSES, STATUS_CODE, monthLabel, pad2 } from './logic';
import type { AttendanceStatus, RegisterData, RegisterRow } from './types';

const HEADER = ['Plant', 'Category', 'Staff Slot', 'Staff Name', 'Post / designation'];
const MAX_BYTES = 15 * 1024 * 1024;
const CODE_TO_STATUS: Record<string, AttendanceStatus | ''> = {
  ...Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [STATUS_CODE[s], s])),
  UNMARKED: '',
};

export interface StagedMark {
  slot: number;
  date: string;
  status: AttendanceStatus | '';
}

/** Excel serial day (1900 system) → ISO date. */
const isoOfSerial = (n: number) => new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10);

/** One iso date from a header cell: a real date, an Excel serial, or text such as 21-09-2026. */
function headerDate(v: unknown): string | null {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number') return isoOfSerial(v);
  const m = String(v ?? '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
const cellText = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object' && v !== null && 'richText' in v) return (v as { richText: Array<{ text: string }> }).richText.map((t) => t.text).join('');
  if (typeof v === 'object' && v !== null && 'text' in v) return String((v as { text: unknown }).text ?? '');
  return String(v).trim();
};

async function exportMonth(data: RegisterData, rows: RegisterRow[], plantName: string, includeCurrent: boolean) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Attendance', { views: [{ state: 'frozen', xSplit: 5, ySplit: 1, showGridLines: false }] });
  ws.columns = [{ width: 18 }, { width: 12 }, { width: 11 }, { width: 26 }, { width: 26 }, ...data.dates.map(() => ({ width: 11 }))];
  const head = ws.addRow([...HEADER, ...data.dates.map((d) => new Date(`${d}T00:00:00Z`))]);
  head.height = 26;
  head.eachCell((c, i) => {
    c.font = { bold: true, color: { argb: i > 5 ? 'FF000000' : 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i > 5 ? 'FFD6E5F2' : 'FF002060' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    if (i > 5) c.numFmt = 'dd-mm-yy';
  });
  for (const r of rows) {
    if (r.vacant) continue;
    const row = ws.addRow([
      plantName, data.category, r.slot, r.name, r.post,
      ...data.dates.map((d) => (r.dates.includes(d) && includeCurrent && r.cells[d] ? STATUS_CODE[r.cells[d]!] : '')),
    ]);
    row.eachCell((c, i) => {
      c.alignment = { horizontal: i > 5 || i <= 3 ? 'center' : 'left', vertical: 'middle' };
      c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });
    // days outside this person's service stay greyed out and are rejected on import
    data.dates.forEach((d, i) => {
      if (!r.dates.includes(d)) row.getCell(6 + i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };
    });
  }
  const last = ws.lastRow?.number ?? 2;
  for (let rIdx = 2; rIdx <= last; rIdx++)
    for (let c = 6; c < 6 + data.dates.length; c++)
      ws.getCell(rIdx, c).dataValidation = { type: 'list', allowBlank: true, formulae: ['"P,L,A,V,W"'], showErrorMessage: true };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: last, column: 5 + data.dates.length } };
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = `Attendance-${plantName}-${data.category}-${monthLabel(data.month)}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Reads the completed template. Only cells that differ from the register are returned. */
async function parseMonth(file: File, data: RegisterData, rows: RegisterRow[], plantName: string): Promise<StagedMark[]> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.getWorksheet('Attendance');
  if (!ws) throw new Error('Use the Attendance worksheet from the exported template.');
  const h = ws.getRow(1);
  if (HEADER.some((t, i) => cellText(h.getCell(i + 1).value) !== t)) throw new Error('Template headings do not match.');
  const visible = new Set(data.dates);
  const dates = new Map<number, string>();
  for (let c = 6; c <= ws.columnCount; c++) {
    const raw = h.getCell(c).value;
    if (raw === null || raw === undefined || raw === '') continue;
    const d = headerDate(raw);
    if (!d || !visible.has(d) || [...dates.values()].includes(d))
      throw new Error('Dates must be unique dates within the selected month, up to today.');
    dates.set(c, d);
  }
  if (!dates.size) throw new Error('No attendance dates found.');

  const out: StagedMark[] = [];
  const seen = new Set<string>();
  for (let rIdx = 2; rIdx <= ws.rowCount; rIdx++) {
    const row = ws.getRow(rIdx);
    const plant = cellText(row.getCell(1).value);
    const category = cellText(row.getCell(2).value);
    const slotRaw = cellText(row.getCell(3).value);
    if (!plant && !category && !slotRaw) continue;
    const slot = Number(slotRaw);
    if (plant !== plantName || category !== data.category || !Number.isInteger(slot))
      throw new Error(`Row ${rIdx} does not match the selected plant, category or staff slot.`);
    const name = cellText(row.getCell(4).value);
    const matches = rows.filter((r) => r.slot === slot && !r.vacant);
    if (!matches.length) throw new Error(`Row ${rIdx}: staff slot ${pad2(slot)} is not in this register.`);
    for (const [col, date] of dates) {
      const raw = cellText(row.getCell(col).value).toUpperCase();
      if (!raw) continue;
      const key = `${slot}|${name}|${date}`;
      if (seen.has(key)) throw new Error(`Duplicate attendance for slot ${pad2(slot)} on ${fmtDate(date)}.`);
      seen.add(key);
      const status = CODE_TO_STATUS[raw];
      if (status === undefined) throw new Error(`Invalid attendance status "${raw}" on ${fmtDate(date)} (use P, L, A, V or W).`);
      const holder = matches.find((r) => r.dates.includes(date));
      if (!holder) throw new Error(`Slot ${pad2(slot)} has no staff member on ${fmtDate(date)}.`);
      if (name && name !== holder.name) throw new Error(`Staff details differ for slot ${pad2(slot)} on ${fmtDate(date)}. Check the name against the register.`);
      if (status !== (holder.cells[date] ?? '')) out.push({ slot, date, status });
    }
  }
  return out;
}

export function ExcelPanel({
  data, rows, plantName, canWrite, onStage,
}: {
  data: RegisterData;
  rows: RegisterRow[];
  plantName: string;
  canWrite: boolean;
  onStage: (marks: StagedMark[]) => void;
}) {
  const [include, setInclude] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<StagedMark[] | null>(null);

  const doExport = async () => {
    setBusy(true);
    setMessage('');
    try {
      await exportMonth(data, rows, plantName, include);
      setMessage('Excel template downloaded.');
    } catch (e) {
      setMessage(`Export failed: ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    setPending(null);
    if (!file) return;
    setMessage('Reading workbook…');
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('Choose an .xlsx file.');
      if (file.size > MAX_BYTES) throw new Error('Workbook exceeds the 15 MB limit.');
      const marks = await parseMonth(file, data, rows, plantName);
      setPending(marks);
      setMessage(marks.length ? 'Review the count, then apply the import. Save the register to keep the changes.' : 'No changed attendance cells found.');
    } catch (e) {
      setMessage(`Import could not be read: ${e instanceof Error ? e.message : errorMessage(e)}`);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-4 sm:p-5">
        <h3 className="text-ink-900 text-base font-semibold">Excel Template Export</h3>
        <p className="text-ink-500 mt-1 text-sm">
          Download {monthLabel(data.month)} for this plant and category. Use P (Present), L (On-Leave), A (Absent), V (Vacant), W (Week-Off).
        </p>
        <label className="text-ink-700 mt-4 flex items-center gap-2 text-sm">
          <Checkbox checked={include} onCheckedChange={setInclude} aria-label="Include current attendance" /> Include current attendance
        </label>
        <Button className="mt-4" onClick={() => void doExport()} loading={busy} disabled={!rows.length}>
          <Download /> Export Excel Template
        </Button>
      </Card>
      <Card className="p-4 sm:p-5">
        <h3 className="text-ink-900 text-base font-semibold">Import Attendance</h3>
        <p className="text-ink-500 mt-1 text-sm">Select the completed .xlsx file. Blank cells are ignored. Imports are reviewed before saving.</p>
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          disabled={!canWrite}
          onChange={(e) => void onFile(e.target.files?.[0])}
          className="text-ink-700 file:bg-brand-50 file:text-brand-600 mt-4 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:px-4 file:py-2 file:text-sm file:font-medium"
        />
        {pending && pending.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-ink-700 text-sm">{fmtNum(pending.length, 0)} changed attendance cells found.</p>
            <Button size="sm" onClick={() => onStage(pending)}>
              <FileUp /> Apply Import to Register
            </Button>
          </div>
        )}
      </Card>
      {message && (
        <p role="status" className="text-ink-700 lg:col-span-2 text-sm">
          {message}
        </p>
      )}
    </div>
  );
}

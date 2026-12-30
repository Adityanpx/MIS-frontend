import { ATTENDANCE_STATUSES, STATUS_CODE } from '@/shared/schemas/attendance';
import type { Assignment, AttendanceStatus, RegisterRow, StaffCategory } from './types';

export { ATTENDANCE_STATUSES, STATUS_CODE };
export const CODE_STATUS: Record<string, AttendanceStatus> = Object.fromEntries(
  ATTENDANCE_STATUSES.map((s) => [STATUS_CODE[s], s]),
);

export const CATEGORY_TITLE: Record<StaffCategory, string> = {
  Payroll: 'Payroll Staff',
  FTC: 'Fixed-Term Contract Staff (FTC)',
  TP: 'Third Party Staff (TP)',
};

/** Colour of a status in the register grid and legends (design tokens only). */
export const STATUS_TONE: Record<AttendanceStatus, string> = {
  Present: 'bg-success-50 text-success-600 border-success-100',
  'On-Leave': 'bg-warning-50 text-warning-600 border-warning-100',
  Absent: 'bg-danger-50 text-danger-600 border-danger-100',
  Vacant: 'bg-muted-bg text-ink-500 border-line',
  'Week-Off': 'bg-brand-50 text-brand-600 border-brand-100',
};

/** 'YYYY-MM' of today (the register shows nothing after it). */
export const monthOf = (iso: string) => iso.slice(0, 7);

/** Months from April 2025 up to `current`, newest last, as 'YYYY-MM'. */
export function monthOptions(first: string, current: string): string[] {
  const out: string[] = [];
  let [y, m] = first.slice(0, 7).split('-').map(Number) as [number, number];
  for (;;) {
    const v = `${y}-${String(m).padStart(2, '0')}`;
    if (v > current) break;
    out.push(v);
    if (++m === 13) {
      m = 1;
      y++;
    }
  }
  return out;
}
/** '2026-04' → '04-2026' (the MM-YYYY the client's dashboard uses). */
export const monthLabel = (m: string) => `${m.slice(5)}-${m.slice(0, 4)}`;

export const calendarDays = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ pay */

export interface PayPolicy {
  leavePaid: boolean;
  weekOffPaid: boolean;
}

/** Days that earn pay: Present, plus On-Leave and Week-Off when the month's policy pays them. */
export function payDays(r: Pick<RegisterRow, 'vacant' | 'name' | 'totals'>, p: PayPolicy): number {
  if (r.vacant || !r.name) return 0;
  return r.totals.Present + (p.leavePaid ? r.totals['On-Leave'] : 0) + (p.weekOffPaid ? r.totals['Week-Off'] : 0);
}

/** Estimated pay = monthly salary × payable days ÷ calendar days of the month. */
export const proratedPay = (monthly: number, days: number, month: string) =>
  Math.round((monthly * days) / calendarDays(month));

/* ------------------------------------------------------------------ replacements */

/** Staff on the slots who hold the post on `date` (the people who can be replaced). */
export function candidatesOn(assignments: Assignment[], date: string): Assignment[] {
  return assignments
    .filter((a) => a.from <= date && (!a.to || date <= a.to))
    .sort((a, b) => a.slot - b.slot);
}

export const pad2 = (n: number) => String(n).padStart(2, '0');

/** The register's row number: FTC counts rows, the others show the slot. */
export const rowNumber = (category: StaffCategory, index: number, slot: number) => pad2(category === 'FTC' ? index + 1 : slot);

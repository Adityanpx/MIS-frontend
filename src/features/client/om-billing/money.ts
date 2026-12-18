import { fmtNum } from '@/lib/format';

/** "₹ 3,51,34,329": whole rupees stay whole, paise show when there are any (the client's billing format). */
export const rupee = (v: number | null | undefined): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : `₹ ${fmtNum(v, Number.isInteger(v) ? 0 : 2)}`;

/** '2025-04' → "April 2025". */
export const monthName = (ym: string): string => {
  const d = new Date(`${ym}-01T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? ym
    : d.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/** 0.18 → 18 */
export const percentOf = (rate: number): number => Math.round(rate * 10000) / 100;

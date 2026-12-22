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

/**
 * The client's billing worksheets show dates as DD-MM-YYYY ('2026-09-05' → "05-09-2026"); they asked for exactly that here.
 * Empty / invalid → "—".
 */
export const billDate = (iso: string | null | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '—';
};

/** '2025-04-01' → "April 2025" (the Bill Month column). */
export const billMonth = (iso: string | null | undefined): string => (iso ? monthName(iso.slice(0, 7)) : '—');

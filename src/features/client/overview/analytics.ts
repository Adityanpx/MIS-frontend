'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { clientApi } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { addDays, endOfMonth, isValidISODate, todayIST } from '@/lib/dates';
import { fmtDate } from '@/lib/format';
import { qk } from '@/lib/query/keys';

/* ------------------------------------------------------------------ filters (all of them live in the URL) */
export type PeriodKind = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
export type SectionId = 'key' | 'quality' | 'chemicals' | 'staff' | 'safety' | 'expenses' | 'breakdown' | 'preventive' | 'statutory' | 'billing';

export const PERIOD_KINDS: Array<{ value: PeriodKind; label: string }> = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'custom', label: 'Custom range' },
];
export const SECTIONS: Array<{ id: SectionId; label: string }> = [
  { id: 'key', label: 'Key Monitoring Parameters' },
  { id: 'quality', label: 'Quality Control' },
  { id: 'chemicals', label: 'Chemicals & Consumables' },
  { id: 'staff', label: 'Staff Attendance' },
  { id: 'safety', label: 'Safety Items' },
  { id: 'expenses', label: 'Local Site Expenses' },
  { id: 'breakdown', label: 'Breakdown Maintenance' },
  { id: 'preventive', label: 'Preventive Maintenance' },
  { id: 'statutory', label: 'Statutory Compliance' },
  { id: 'billing', label: 'Billing & Payment' },
];
export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface PeriodSel {
  kind: PeriodKind;
  date: string;
  year: string;
  month: string; // '01'..'12'
  week: string; // '1'..'5' (week of the month)
  from: string;
  to: string;
}
export interface OverviewFilters {
  period: PeriodSel;
  type: string; // 'all' | STP | WTP | …
  plant: string; // 'all' | plant id
  sections: SectionId[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const isKind = (v: string | undefined): v is PeriodKind => !!v && PERIOD_KINDS.some((k) => k.value === v);
/** The last day reports can cover: yesterday (today's logsheet is not in yet). */
export const lastDay = () => addDays(todayIST(), -1);
export const weeksIn = (year: string, month: string) =>
  Math.ceil(Number(endOfMonth(`${year}-${month}-01`).slice(8)) / 7);

export function parseFilters(
  get: (k: string) => string | undefined,
  defaultKind: PeriodKind = 'daily',
): OverviewFilters {
  const last = lastDay();
  const raw = get('date');
  const date = raw && isValidISODate(raw) && raw <= last ? raw : last;
  const rawYear = get('year');
  const rawMonth = get('month');
  const rawFrom = get('from');
  const rawTo = get('to');
  const kind = get('period');
  const sec = get('sections');
  return {
    period: {
      kind: isKind(kind) ? kind : defaultKind,
      date,
      year: rawYear && /^\d{4}$/.test(rawYear) ? rawYear : last.slice(0, 4),
      month: rawMonth && /^(0[1-9]|1[0-2])$/.test(rawMonth) ? rawMonth : last.slice(5, 7),
      week: get('week') && /^[1-5]$/.test(get('week')!) ? get('week')! : '1',
      from: rawFrom && isValidISODate(rawFrom) ? rawFrom : addDays(last, -29),
      to: rawTo && isValidISODate(rawTo) ? rawTo : last,
    },
    type: get('type') ?? 'all',
    plant: get('plant') ?? 'all',
    sections:
      sec === undefined
        ? SECTIONS.map((s) => s.id)
        : SECTIONS.map((s) => s.id).filter((id) => sec.split(',').includes(id)),
  };
}

/** The URL parameters of a period selection (what Apply writes). */
export function periodParams(p: PeriodSel): Record<string, string | null> {
  return {
    period: p.kind, // always written: each overview has its own default
    date: p.kind === 'daily' ? p.date : null,
    year: p.kind === 'weekly' || p.kind === 'monthly' || p.kind === 'yearly' ? p.year : null,
    month: p.kind === 'weekly' || p.kind === 'monthly' ? p.month : null,
    week: p.kind === 'weekly' ? p.week : null,
    from: p.kind === 'custom' ? p.from : null,
    to: p.kind === 'custom' ? p.to : null,
  };
}

export interface ResolvedPeriod {
  from: string;
  to: string;
  /** "Daily", "Monthly · December 2026"… */
  name: string;
  /** "09-Dec-2026" or "01-Dec-2026 – 31-Dec-2026" */
  dates: string;
}
export function resolvePeriod(p: PeriodSel): ResolvedPeriod {
  const last = lastDay();
  let from = p.date;
  let to = p.date;
  let name = 'Daily';
  if (p.kind === 'weekly') {
    const first = `${p.year}-${p.month}-01`;
    const days = Number(endOfMonth(first).slice(8));
    const w = Math.min(Number(p.week), weeksIn(p.year, p.month));
    from = `${p.year}-${p.month}-${pad((w - 1) * 7 + 1)}`;
    to = `${p.year}-${p.month}-${pad(Math.min(w * 7, days))}`;
    name = `Weekly · Week ${w} of ${MONTH_NAMES[Number(p.month) - 1]} ${p.year}`;
  } else if (p.kind === 'monthly') {
    from = `${p.year}-${p.month}-01`;
    to = endOfMonth(from);
    name = `Monthly · ${MONTH_NAMES[Number(p.month) - 1]} ${p.year}`;
  } else if (p.kind === 'yearly') {
    from = `${p.year}-01-01`;
    to = `${p.year}-12-31`;
    name = `Yearly · ${p.year}`;
  } else if (p.kind === 'custom') {
    from = p.from <= p.to ? p.from : p.to;
    to = p.from <= p.to ? p.to : p.from;
    name = 'Custom range';
  }
  if (to > last) to = last;
  if (from > to) from = to;
  return { from, to, name, dates: from === to ? fmtDate(to) : `${fmtDate(from)} – ${fmtDate(to)}` };
}

/* ------------------------------------------------------------------ API shapes */
export interface QualityStat {
  code: string;
  name: string;
  unit: string;
  decimals: number;
  avg: number | null;
  min: number | null;
  max: number | null;
  readings: number;
  exceedDays: number;
  limit: string | null;
}
export interface ChemStat {
  code: string;
  name: string;
  unit: string;
  consumed: number;
  received: number;
  balance: number | null;
  standard?: number | null;
}
export interface PlantAnalytics {
  plantId: string;
  code: string;
  name: string;
  type: string;
  capacityMld: number;
  city: string | null;
  hasData: boolean;
  treated?: { total: number; dataDays: number; avgPerDay: number | null; standard?: number | null };
  capacityUsedPct?: number | null;
  power?: { total: number; eb: number; dg: number; bge: number };
  powerKwhPerM3?: number | null;
  ebStat?: { standard: number | null } | null;
  bgeStat?: { standard: number | null } | null;
  dgStat?: { standard: number | null } | null;
  chemicals?: ChemStat[];
  inlet?: QualityStat[];
  outlet?: QualityStat[];
}
export interface OverviewAnalytics {
  from: string;
  to: string;
  plants: PlantAnalytics[];
}
export interface DetailColumn {
  key: string;
  header: string;
  std?: string | null;
  decimals?: number;
}
export type DetailRow = Record<string, string | number | null>;
export interface DetailTable {
  key: string;
  title: string;
  columns: DetailColumn[];
  rows: DetailRow[];
  footer: DetailRow[];
  /** Facts a card needs that are not cells (a safety item's standard, the expense alert limit, a staff category's code). */
  meta?: Record<string, string | number | null>;
}
export interface OverviewDaily {
  from: string;
  to: string;
  plants: Array<{ plantId: string; code: string; name: string; type: string; tables: DetailTable[] }>;
}

export function useAnalytics(from: string, to: string) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.overviewAnalytics(from, to),
    queryFn: () => clientApi.get<OverviewAnalytics>('/overview/analytics', { query: { from, to } }),
    enabled: signedIn,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

interface DailyOpts {
  from: string;
  to: string;
  kinds: string[];
  chem?: string;
  plants?: string[];
  enabled?: boolean;
}
/** Query of /overview/analytics/daily: the page and its PDF download send the same one. */
export const dailyQueryOf = (opts: DailyOpts) => ({
  from: opts.from,
  to: opts.to,
  kinds: opts.kinds.join(','),
  chem: opts.chem,
  plants: opts.plants?.length ? opts.plants.join(',') : undefined,
});
export function useDaily(opts: DailyOpts) {
  const signedIn = useClientAuth().status === 'authenticated';
  const query = dailyQueryOf(opts);
  return useQuery({
    queryKey: qk.client.overviewDaily(JSON.stringify(query)),
    queryFn: () => clientApi.get<OverviewDaily>('/overview/analytics/daily', { query }),
    enabled: signedIn && (opts.enabled ?? true) && opts.kinds.length > 0,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

/* ------------------------------------------------------------------ totals of the selected plants */
export interface Totals {
  plants: number;
  treated: number;
  /** Electricity-board (EB) units. */
  power: number;
  /** Biogas engine (BGE) generation. */
  biogas: number;
  chemicals: Array<{ name: string; unit: string; code: string; total: number }>;
  inlet: Array<{ code: string; name: string; unit: string; decimals: number; avg: number | null }>;
  outlet: Array<{ code: string; name: string; unit: string; decimals: number; avg: number | null }>;
}
function meanQuality(plants: PlantAnalytics[], side: 'inlet' | 'outlet') {
  const by = new Map<string, { s: QualityStat; vals: number[] }>();
  for (const p of plants)
    for (const q of p[side] ?? []) {
      const e = by.get(q.code) ?? { s: q, vals: [] };
      if (q.avg !== null) e.vals.push(q.avg);
      by.set(q.code, e);
    }
  return [...by.values()].map(({ s, vals }) => ({
    code: s.code,
    name: s.name,
    unit: s.unit,
    decimals: s.decimals,
    avg: vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : null,
  }));
}
export function totalsOf(plants: PlantAnalytics[]): Totals {
  const ok = plants.filter((p) => p.hasData);
  const chem = new Map<string, { name: string; unit: string; code: string; total: number }>();
  for (const p of ok)
    for (const c of p.chemicals ?? []) {
      const e = chem.get(c.code) ?? { name: c.name, unit: c.unit, code: c.code, total: 0 };
      e.total += c.consumed;
      chem.set(c.code, e);
    }
  return {
    plants: ok.length,
    treated: ok.reduce((s, p) => s + (p.treated?.total ?? 0), 0),
    power: ok.reduce((s, p) => s + (p.power?.eb ?? 0), 0),
    biogas: ok.reduce((s, p) => s + (p.power?.bge ?? 0), 0),
    chemicals: [...chem.values()],
    inlet: meanQuality(ok, 'inlet'),
    outlet: meanQuality(ok, 'outlet'),
  };
}

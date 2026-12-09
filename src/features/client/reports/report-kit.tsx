'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown, FileDown, FileSpreadsheet, TableProperties } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DateNav } from '@/components/date/date-nav';
import { DateRangePicker } from '@/components/date/date-range-picker';
import { SearchInput } from '@/components/ui/input';
import { Checkbox, EmptyState, Skeleton } from '@/components/ui/misc';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select } from '@/components/ui/select';
import { DataTable, type Column } from '@/components/ui/table';
import { clientApi, errorMessage } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { addDays, clampDate, endOfMonth, isValidISODate, todayIST, type DateRange } from '@/lib/dates';
import { DASH, fmtDate, fmtDateTime, fmtNum } from '@/lib/format';
import { qk } from '@/lib/query/keys';
import { cn } from '@/lib/utils';
import type { ReportTable } from '../engine-types';
import type { LogsheetForm } from '../logsheet/types';
import { FilterField } from '../company-filter';
import { usePlant } from '../plant-context';
import { useSettings } from '../settings/queries';

export type Row = Record<string, string | number | null>;
export type Query = Record<string, string | undefined>;

/** GET /plants/:id/reports/:slug?…  (format=json). `enabled` lets a page wait for its required filters. */
export function useReport(slug: string, query: Query, enabled = true) {
  const { plant } = usePlant();
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.report(plant.id, slug, query),
    queryFn: () => clientApi.get<ReportTable<Row>>(`/plants/${plant.id}/reports/${slug}`, { query }),
    enabled: signedIn && enabled,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

/** Excel / PDF of the same report: the API streams the file (EXP-05). */
export function ExportButtons({ slug, query, disabled }: { slug: string; query: Query; disabled?: boolean }) {
  const { plant } = usePlant();
  const [busy, setBusy] = useState<'xlsx' | 'pdf' | null>(null);
  const go = async (format: 'xlsx' | 'pdf') => {
    setBusy(format);
    try {
      await clientApi.download(`/plants/${plant.id}/reports/${slug}`, {
        query: { ...query, format },
        fallbackName: `${slug}.${format}`,
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex gap-2">
      <Button variant="secondary" onClick={() => go('xlsx')} loading={busy === 'xlsx'} disabled={disabled}>
        <FileSpreadsheet /> Excel
      </Button>
      <Button variant="secondary" onClick={() => go('pdf')} loading={busy === 'pdf'} disabled={disabled}>
        <FileDown /> PDF
      </Button>
    </div>
  );
}

/** Filter state kept in the URL (?from=&to=&param=) so a report link can be shared. */
export function useUrlState() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const get = useCallback((k: string) => sp.get(k) ?? undefined, [sp]);
  const set = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === '') next.delete(k);
        else next.set(k, v);
      }
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [sp, router, pathname],
  );
  return { get, set };
}

/** from/to in the URL, default: the last 30 days up to yesterday, never before the MIS start. */
export function useRangeState(defaultDays = 30) {
  const { plant } = usePlant();
  const { get, set } = useUrlState();
  const max = addDays(todayIST(), -1) > plant.omEnd ? plant.omEnd : addDays(todayIST(), -1);
  const f = get('from');
  const t = get('to');
  const to = t && isValidISODate(t) ? t : max;
  let from = f && isValidISODate(f) ? f : addDays(to, -(defaultDays - 1));
  if (from < plant.misStart) from = plant.misStart;
  const range: DateRange = { from, to };
  return { range, setRange: (r: DateRange) => set({ from: r.from, to: r.to }), min: plant.misStart, max, get, set };
}

/**
 * Parameters for the pickers. Roles that can read settings use /settings/parameters; viewers cannot, so
 * they get the same list from the logsheet form of the last MIS day (readable by every plant role).
 */
export function useParamOptions(kind: 'sum' | 'any' = 'any') {
  const { plant, can } = usePlant();
  const signedIn = useClientAuth().status === 'authenticated';
  const fromSettings = can('settings.view');
  const q = useSettings('parameters', fromSettings);
  const yesterday = addDays(todayIST(), -1);
  const formDate = clampDate(yesterday, plant.misStart, plant.omEnd);
  const form = useQuery({
    queryKey: qk.client.logForm(plant.id, formDate),
    queryFn: () => clientApi.get<LogsheetForm>(`/plants/${plant.id}/logsheets/${formDate}/form`),
    enabled: !fromSettings && signedIn,
    staleTime: 5 * 60_000,
  });
  const rows = fromSettings
    ? (q.data ?? [])
        .filter((p) => !p.activeTo)
        .map((p) => ({
          code: p.code,
          label: p.shortName ?? p.name,
          unit: p.unit,
          aggregation: p.aggregation,
          linkRole: p.linkRole,
        }))
    : (form.data?.blocks ?? []).flatMap((b) =>
        b.fields.map((f) => ({
          code: f.code,
          label: f.name,
          unit: f.unit,
          aggregation: f.aggregation,
          linkRole: f.linkRole,
        })),
      );
  return rows
    .filter((p) => p.aggregation !== 'text' && (kind === 'any' || p.aggregation === 'sum'))
    .map((p) => ({ value: p.code, label: p.label, unit: p.unit, linkRole: p.linkRole as string | null }));
}

/** Stock items = the parameters linked as "consumed"; the item code is that code without `_CONSUMED`. */
export function useStockItems() {
  return useParamOptions('any')
    .filter((o) => o.linkRole === 'consumed')
    .map((o) => ({ value: o.value.replace(/_CONSUMED$/, ''), label: o.label.replace(/\s*consumed$/i, '') }));
}

const isoRe = /^\d{4}-\d{2}-\d{2}$/;
/** One report cell: ISO dates → 21-Sep-2026, numbers by the column's Excel format, else text. */
export function cell(v: string | number | null | undefined, numFmt?: string, wholeNumbers = false): ReactNode {
  if (v === null || v === undefined || v === '') return <span className="text-ink-300">{DASH}</span>;
  if (typeof v === 'number') {
    if (wholeNumbers && Number.isInteger(v)) return fmtNum(v, 0); // e.g. the "Days with data" footer row
    return fmtNum(v, numFmt?.includes('.00') ? 2 : numFmt ? 0 : Number.isInteger(v) ? 0 : 2);
  }
  if (isoRe.test(v)) return fmtDate(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtDateTime(v); // timestamps keep the time (submitted at)
  return v;
}

/** Any ReportTable as a DataTable; footer rows (Total, Average…) in bold below. */
export function ReportTableCard({
  table,
  loading,
  error,
  title,
  maxRows = 400,
}: {
  table: ReportTable<Row> | undefined;
  loading?: boolean;
  error?: unknown;
  title?: string;
  maxRows?: number;
}) {
  if (error) {
    return (
      <Card>
        <EmptyState icon={<TableProperties />} title="Could not load the report" description={errorMessage(error)} />
      </Card>
    );
  }
  if (!table) return <Skeleton className="rounded-card h-96" />;
  const columns: Column<Row & { __footer?: boolean }>[] = table.columns.map((c, i) => ({
    key: c.key,
    header: c.header,
    align: c.numFmt ? 'right' : 'left',
    cell: (r) => (
      <span className={cn('tabular', r.__footer && 'text-ink-900 font-semibold', i === 0 && 'whitespace-nowrap')}>
        {cell(r[c.key], c.numFmt, !!r.__footer && /days/i.test(String(r[table.columns[0]?.key ?? ''])))}
      </span>
    ),
  }));
  const rows = [
    ...table.rows.slice(0, maxRows),
    ...(table.footer ?? []).map((f) => ({ ...f, __footer: true as const })),
  ] as Array<Row & { __footer?: boolean }>;
  return (
    <Card>
      <CardHeader
        title={title ?? table.title}
        subtitle={`${table.subtitle ?? ''}${table.rows.length > maxRows ? ` · first ${maxRows} of ${table.rows.length} rows (Excel has all)` : ''}`}
      />
      {table.rows.length === 0 ? (
        <EmptyState
          compact
          icon={<TableProperties />}
          title="Nothing in this period"
          description="Choose another range."
        />
      ) : (
        <DataTable
          dense
          stickyHeader
          className={cn('max-h-[560px] overflow-y-auto', loading && 'opacity-60 transition-opacity')}
          columns={columns}
          rows={rows}
          rowKey={(r, i) => `${String(r[table.columns[0]?.key ?? 'date'])}-${i}`}
        />
      )}
    </Card>
  );
}

/**
 * Compact multi-select for parameter codes. Replaces the row of toggle chips that used to sit in the
 * filter bar: with twenty-odd parameters those chips wrapped over three lines and dominated the page,
 * so the picks live behind one control here and the bar stays a single row.
 */
export function ParamPicker({
  options,
  value,
  onChange,
  max,
  placeholder = 'Choose parameters',
  emptyMeans,
}: {
  options: Array<{ value: string; label: string; unit?: string }>;
  value: string[];
  onChange: (next: string[]) => void;
  /** Hard cap (the monthly report takes at most four series). */
  max?: number;
  placeholder?: string;
  /** What an empty selection means, shown on the trigger (the custom report falls back to a default set). */
  emptyMeans?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const full = max !== undefined && value.length >= max;
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()));
  const labelOf = (code: string) => options.find((o) => o.value === code)?.label ?? code;
  const toggle = (code: string) => {
    if (value.includes(code)) return onChange(value.filter((c) => c !== code));
    onChange(max === undefined ? [...value, code] : [...value, code].slice(-max));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="border-line bg-canvas text-ink-900 hover:border-ink-300 focus:border-brand-500 focus:ring-brand-500/12 flex h-9 w-[260px] items-center justify-between gap-2 rounded-full border px-3.5 text-left text-[13px] transition-[border-color,box-shadow] focus:ring-4 focus:outline-none"
        >
          <span className={cn('truncate', value.length === 0 && 'text-ink-400')}>
            {value.length === 0 ? (emptyMeans ?? placeholder) : value.map(labelOf).join(', ')}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {value.length > 0 && (
              <span className="bg-brand-50 text-brand-600 rounded-full px-1.5 text-[11px] font-semibold">
                {value.length}
                {max !== undefined && `/${max}`}
              </span>
            )}
            <ChevronDown className="text-ink-400 size-4" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0">
        <div className="border-line border-b p-2">
          <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a parameter…" />
        </div>
        <ul className="scrollbar-thin max-h-64 overflow-y-auto p-1">
          {shown.length === 0 && <li className="text-ink-400 px-3 py-6 text-center text-xs">No match</li>}
          {shown.map((o) => {
            const on = value.includes(o.value);
            return (
              <li key={o.value}>
                <button
                  type="button"
                  onClick={() => toggle(o.value)}
                  // At the cap an unselected row still works: picking one drops the oldest rather than dead-ending.
                  className={cn(
                    'hover:bg-muted-bg flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px]',
                    !on && full && 'opacity-60',
                  )}
                >
                  <Checkbox checked={on} onCheckedChange={() => toggle(o.value)} aria-label={o.label} />
                  <span className="text-ink-900 min-w-0 flex-1 truncate">{o.label}</span>
                  {o.unit && <span className="text-ink-400 shrink-0 text-[11px]">{o.unit}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="border-line text-ink-400 flex items-center justify-between border-t px-3 py-2 text-[11px]">
          <span>
            {value.length} selected{max !== undefined && ` · up to ${max}`}
          </span>
          {value.length > 0 && (
            <button type="button" onClick={() => onChange([])} className="text-ink-600 hover:text-ink-900 font-medium">
              Clear
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ---------------------------------------------------------------------------
// Shared period control (the same one the MIS report uses)
// ---------------------------------------------------------------------------

export type ReportPeriod = 'today' | 'mtd' | 'year' | 'utd' | 'range';
const PERIOD_OPTIONS: Array<{ value: ReportPeriod; label: string }> = [
  { value: 'today', label: 'Daily' },
  { value: 'mtd', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
  { value: 'utd', label: 'Up to date (UTD)' },
  { value: 'range', label: 'Custom (date range)' },
];
export const PERIOD_NAME: Record<ReportPeriod, string> = {
  today: 'Daily',
  mtd: 'Monthly',
  year: 'Yearly',
  utd: 'Up to date (UTD)',
  range: 'Custom',
};
const MONTH_NAMES = [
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
const isPeriod = (v: string | undefined): v is ReportPeriod => !!v && v in PERIOD_NAME;

/**
 * Period → Date(s), shared by every report so the filter bar reads the same as the MIS report's.
 * The URL carries `period`, `date` (the end of the window) and, for Custom only, `from`:
 *   Daily   from = to = date
 *   Monthly from = the 1st of date's month
 *   UTD     from = the plant's MIS start
 *   Custom  from = whatever the user picked
 * `defaultPeriod` lets a report open on the window that suits it (a cash book on the month, a trend
 * on a custom stretch) without changing what any of the options then mean.
 */
export function useReportPeriod(defaultPeriod: ReportPeriod = 'mtd', customDays = 30) {
  const { plant } = usePlant();
  const { get, set } = useUrlState();
  const yesterday = addDays(todayIST(), -1);
  const max = yesterday > plant.omEnd ? plant.omEnd : yesterday;
  const min = plant.misStart;
  const clamp = (d: string) => (d < min ? min : d > max ? max : d);

  const rawDate = get('date');
  const to = clamp(rawDate && isValidISODate(rawDate) ? rawDate : max);
  const rawFrom = get('from');
  const period: ReportPeriod = isPeriod(get('period')) ? (get('period') as ReportPeriod) : defaultPeriod;

  const startOf: Record<ReportPeriod, () => string> = {
    today: () => to,
    mtd: () => `${to.slice(0, 7)}-01`,
    year: () => `${to.slice(0, 4)}-01-01`,
    utd: () => min,
    range: () => (rawFrom && isValidISODate(rawFrom) ? rawFrom : addDays(to, -(customDays - 1))),
  };
  const from = clamp(startOf[period]());

  const setPeriod = (v: string) => {
    if (!isPeriod(v)) return;
    // Entering Custom seeds a visible window; leaving it drops `from` so the preset owns the start.
    if (v === 'range') set({ period: 'range', date: to, from: clamp(addDays(to, -(customDays - 1))) });
    else set({ period: v === defaultPeriod ? undefined : v, from: undefined });
  };

  // Monthly: a month + year picked from lists; Yearly: a year (from the plant's first MIS year to now)
  const selYear = to.slice(0, 4);
  const selMonth = to.slice(5, 7);
  const goMonth = (y: string, mm: string) => {
    const k = `${y}-${mm}`;
    const ok = k < min.slice(0, 7) ? min.slice(0, 7) : k > max.slice(0, 7) ? max.slice(0, 7) : k;
    set({ date: clamp(endOfMonth(`${ok}-01`)) });
  };
  const firstYear = Number(min.slice(0, 4));
  const yearOptions = Array.from({ length: Number(max.slice(0, 4)) - firstYear + 1 }, (_, i) => ({
    value: String(firstYear + i),
    label: String(firstYear + i),
  }));
  const monthOptions = MONTH_NAMES.map((n, i) => {
    const k = `${selYear}-${String(i + 1).padStart(2, '0')}`;
    return { value: String(i + 1).padStart(2, '0'), label: n, disabled: k < min.slice(0, 7) || k > max.slice(0, 7) };
  });
  const dates = from === to ? fmtDate(to) : `${fmtDate(from)} – ${fmtDate(to)}`;
  const summary =
    period === 'mtd'
      ? `Monthly · ${MONTH_NAMES[Number(selMonth) - 1]} ${selYear} · ${dates}`
      : period === 'year'
        ? `Yearly · ${selYear} · ${dates}`
        : `${PERIOD_NAME[period]} · ${dates}`;

  const field = (
    <>
      <FilterField label="Period" className="w-full sm:w-[210px]">
        <Select size="sm" aria-label="Period" value={period} onValueChange={setPeriod} options={PERIOD_OPTIONS} />
      </FilterField>
      {period === 'mtd' && (
        <>
          <FilterField label="Month" className="w-full sm:w-[160px]">
            <Select
              size="sm"
              aria-label="Month"
              value={selMonth}
              onValueChange={(mm) => goMonth(selYear, mm)}
              options={monthOptions}
            />
          </FilterField>
          <FilterField label="Year" className="w-full sm:w-[110px]">
            <Select
              size="sm"
              aria-label="Year"
              value={selYear}
              onValueChange={(y) => goMonth(y, selMonth)}
              options={yearOptions}
            />
          </FilterField>
        </>
      )}
      {period === 'year' && (
        <FilterField label="Year" className="w-full sm:w-[120px]">
          <Select
            size="sm"
            aria-label="Year"
            value={selYear}
            onValueChange={(y) => set({ date: clamp(`${y}-12-31`) })}
            options={yearOptions}
          />
        </FilterField>
      )}
      {(period === 'today' || period === 'utd' || period === 'range') && (
        <FilterField label={period === 'range' ? 'Dates' : 'Date'}>
          {period === 'range' ? (
            <DateRangePicker
              value={{ from, to }}
              onChange={(r) => set({ from: r.from, date: r.to })}
              min={min}
              max={max}
            />
          ) : (
            <DateNav value={to} onChange={(d) => set({ date: d })} min={min} max={max} />
          )}
        </FilterField>
      )}
    </>
  );

  return { period, from, to, min, max, field, summary, query: { from, to } };
}

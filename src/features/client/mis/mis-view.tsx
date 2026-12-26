'use client';

import { keepPreviousData, useQueries } from '@tanstack/react-query';
import {
  Banknote,
  Factory,
  FlaskConical,
  Gauge,
  HardHat,
  Info,
  Package,
  ShieldCheck,
  Table2,
  Users,
} from 'lucide-react';
import { useMemo, useRef, type ReactNode } from 'react';
import { toast } from 'sonner';
import { DateNav } from '@/components/date/date-nav';
import { DateRangePicker } from '@/components/date/date-range-picker';
import { ExportActions } from '@/components/export/export-actions';
import { PageHeader } from '@/components/shell/page-header';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, Skeleton, Spinner } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { clientApi, errorMessage } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { addDays, endOfMonth, isValidISODate, todayIST } from '@/lib/dates';
import { sectionsFromDom, type ExportDoc } from '@/lib/export/table-export';
import { fmtDate, fmtDateTime, fmtMoney0 } from '@/lib/format';
import { can } from '@/lib/permissions';
import { qk } from '@/lib/query/keys';
import { cn } from '@/lib/utils';
import { ALL, FilterField, PlantFilters, typeShort, usePlantSelection, useQueryState } from '../company-filter';
import type { CashBlock as Cash, MisReport, OnePeriod, SafetyRow, SnapshotPeriod, StaffRow } from '../engine-types';
import { combineMis, type PlantMis } from './combine';
import { DrillLink, type Drill } from './drill';
import {
  GROUP_LABEL,
  LabTable,
  MisTableShell,
  misTd,
  misTh,
  periodsOf,
  RegistersTable,
  SafetyTable,
  SimpleParamTable,
  StaffTable,
  type MisKind,
  type MisPeriod,
} from './mis-tables';

const PERIOD_OPTIONS: Array<{ value: MisPeriod | 'year'; label: string }> = [
  { value: 'today', label: 'Daily' },
  { value: 'mtd', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
  { value: 'utd', label: 'Up to date (UTD)' },
  { value: 'range', label: 'Custom (date range)' },
];
const PERIOD_NAME: Record<MisPeriod, string> = {
  today: 'Daily',
  mtd: 'Monthly',
  utd: 'Up to date (UTD)',
  range: 'Custom',
  all: 'All periods',
};
const KIND_OPTIONS: Array<{ value: MisKind; label: string }> = [
  { value: 'actual', label: 'Execution standard' },
  { value: 'bidding', label: 'Bidding standard' },
  { value: 'both', label: 'Execution & Bidding' },
];
const KIND_NAME: Record<MisKind, string> = {
  actual: 'Execution standard',
  bidding: 'Bidding standard',
  both: 'Execution & Bidding standards',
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
const minStr = (a: string, b: string) => (a < b ? a : b);
const isPeriod = (v: string | undefined): v is MisPeriod => !!v && v in PERIOD_NAME;
const isKind = (v: string | undefined): v is MisKind => !!v && v in KIND_NAME;

/** The dates the report is for: one date, or "start – end". */
const dateText = (from: string, to: string) => (from === to ? fmtDate(to) : `${fmtDate(from)} – ${fmtDate(to)}`);

function Block({
  id,
  title,
  subtitle,
  icon,
  children,
}: {
  id?: string;
  title: string;
  subtitle?: ReactNode;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card id={id} className="scroll-mt-24 break-inside-avoid">
      <CardHeader title={title} subtitle={subtitle} icon={icon} />
      {children}
    </Card>
  );
}

/** A small explanatory line under a section title (shown in print too). */
function Note({ children }: { children: ReactNode }) {
  return (
    <span className="text-ink-500 inline-flex items-center gap-1.5">
      <Info className="size-3.5 shrink-0" />
      <span>{children}</span>
    </span>
  );
}

function CashBlock({
  cash,
  pers,
  reportDate,
  rangeLabel,
  combined,
  drill,
}: {
  drill: Drill;
  cash: Cash;
  pers: OnePeriod[];
  reportDate: string;
  rangeLabel?: string;
  combined: boolean;
}) {
  const c = cash;
  const low = c.inHand !== null && c.alertLimit !== null && c.inHand < c.alertLimit;
  const per = (p: OnePeriod) =>
    c.periods?.[p] ??
    (p === 'today'
      ? { spent: c.today, received: c.received }
      : p === 'range'
        ? { spent: null, received: null }
        : { spent: c[p], received: null });
  const periodName = (p: OnePeriod) =>
    p === 'today'
      ? `on ${fmtDate(reportDate)}`
      : p === 'range'
        ? (rangeLabel ?? 'in the range')
        : `· ${GROUP_LABEL[p]}`;
  return (
    <>
      <MisTableShell minWidth={460}>
        <thead>
          <tr>
            <th className={cn(misTh, 'text-left')}>Period</th>
            <th className={cn(misTh, 'text-right')}>Spent</th>
            <th className={cn(misTh, 'text-right')}>Received</th>
          </tr>
        </thead>
        <tbody>
          {pers.map((p) => (
            <tr key={p}>
              <td className={misTd}>{periodName(p).replace(/^· /, '')}</td>
              <td className={cn(misTd, 'text-right')}>
                <DrillLink href={drill('cash', 'spent')}>{fmtMoney0(per(p).spent)}</DrillLink>
              </td>
              <td className={cn(misTd, 'text-right')}>
                <DrillLink href={drill('cash', 'received')}>{fmtMoney0(per(p).received)}</DrillLink>
              </td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className={misTd}>
              Cash in hand on {fmtDate(reportDate)}
              {combined ? ' · all plants' : ''}
              {c.alertLimit !== null && (
                <span className="text-ink-500 ml-2 text-xs font-normal">Alert below {fmtMoney0(c.alertLimit)}</span>
              )}
            </td>
            <td
              colSpan={2}
              className={cn(misTd, 'text-right', (low || (c.inHand ?? 0) < 0) && 'text-danger-600 font-bold')}
            >
              <DrillLink href={drill('cash', 'inhand')}>{fmtMoney0(c.inHand)}</DrillLink>
            </td>
          </tr>
        </tbody>
      </MisTableShell>
      {c.description && pers.includes('today') && (
        <p className="rounded-inner bg-canvas text-ink-700 mt-3 px-4 py-3 text-xs">
          <span className="font-medium">Today&apos;s expense:</span> {c.description}
        </p>
      )}
    </>
  );
}

/** Staff / safety for the picked period; for Monthly / UTD / Range these are averages of the logged days. */
function snapshot<R>(
  block: { rows: R[]; total: Record<string, number>; periods?: Record<OnePeriod, SnapshotPeriod<R>> },
  p: OnePeriod,
): SnapshotPeriod<R> {
  return block.periods?.[p] ?? { rows: block.rows, total: block.total, dataDays: 1, averaged: false };
}

/**
 * /mis?type=&plant=&date=&from=&period=&kind=
 * The MIS report outside the plant: pick a plant type and one plant or all of them (combined), the dates, the
 * period and the standard. Every section follows the filter; the applied filter is shown above the report.
 */
export function MisView() {
  const auth = useClientAuth();
  const profile = auth.profile;
  const signedIn = auth.status === 'authenticated';
  const sel = usePlantSelection({ allowAll: true });
  const { get, set, sp } = useQueryState();
  const today = todayIST();

  const rawDate = get('date');
  const date = rawDate && isValidISODate(rawDate) && rawDate <= today ? rawDate : null;
  const rawFrom = get('from');
  const rangeStart = rawFrom && isValidISODate(rawFrom) && rawFrom < (date ?? today) ? rawFrom : null;
  const rawPeriod = get('period');
  const rawKind = get('kind');
  // Daily by default; Custom = a from–to range (older links with period=all open as Daily)
  // Yearly = the range 1-Jan → 31-Dec (or today) of the picked year; the tables treat it as a date range
  const yearMode = rawPeriod === 'year';
  const pickYear = (date ?? today).slice(0, 4);
  const yearEnd = minStr(`${pickYear}-12-31`, today);
  const pick: MisPeriod = yearMode
    ? 'range'
    : isPeriod(rawPeriod) && rawPeriod !== 'all'
      ? rawPeriod
      : rangeStart
        ? 'range'
        : 'today';
  const custom = pick === 'range' && !yearMode;
  const uiPeriod = yearMode ? 'year' : pick;
  // a start date only applies to Custom / Yearly: Daily / Monthly / UTD are always for the one picked date
  const from = custom ? rangeStart : yearMode ? `${pickYear}-01-01` : null;
  const kind: MisKind = isKind(rawKind) ? rawKind : 'actual';

  const combined = sel.plant === ALL;
  const ids = sel.selected.map((p) => p.plantId);
  // one plant: no date = its latest day with data (the API decides); several plants: one common date
  const effDate = yearMode ? yearEnd : date;
  const qDate = combined ? (effDate ?? addDays(today, -1)) : effDate;

  const queries = useQueries({
    queries: ids.map((id) => ({
      queryKey: qk.client.mis(id, qDate, from),
      queryFn: () => clientApi.get<MisReport>(`/plants/${id}/mis`, { query: { date: qDate, from: from || undefined } }),
      enabled: signedIn,
      staleTime: 60_000,
      placeholderData: keepPreviousData,
    })),
  });

  const settled = queries.every((q) => !q.isLoading);
  const fetching = queries.some((q) => q.isFetching);
  const placeholder = queries.some((q) => q.isPlaceholderData);
  const dataKey = queries.map((q) => `${q.dataUpdatedAt}:${q.isError ? 1 : 0}`).join('|');
  const parts = useMemo(() => {
    const ok: PlantMis[] = [];
    const notStarted: string[] = [];
    const failed: string[] = [];
    sel.selected.forEach((p, i) => {
      const q = queries[i];
      const m = q?.data;
      if (m) {
        if (m.header.misStart > m.header.reportDate) notStarted.push(p.name);
        else ok.push({ plantId: p.plantId, plantName: p.name, plantCode: p.code, mis: m });
      } else if (q?.isError) failed.push(p.name);
    });
    return { ok, notStarted, failed };
    // `queries` is a new array every render; `dataKey` changes exactly when their data does
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel.selected, dataKey]);

  const label = combined
    ? sel.type === ALL
      ? `All plants (${parts.ok.length})`
      : `All ${typeShort(sel.type)} plants (${parts.ok.length})`
    : (sel.selected[0]?.name ?? '');
  const single = queries[0]?.data;
  const m = useMemo(() => {
    if (!combined) return single;
    if (!settled || parts.ok.length === 0) return undefined;
    return parts.ok.length === 1 ? parts.ok[0]!.mis : combineMis(parts.ok, label);
  }, [combined, single, settled, parts, label]);

  const onePlant = !combined ? sel.selected[0] : undefined;
  const report = useRef<HTMLDivElement>(null);
  const canPdf = !!onePlant && (!!profile?.user.isClientAdmin || can(onePlant.role, 'pdf.generate'));

  const reportDate = m?.header.reportDate ?? qDate ?? addDays(today, -1);
  const rangeFrom = from ? (m?.header.rangeFrom ?? from) : null;
  const hasRange = !!rangeFrom && rangeFrom < reportDate;
  const period: MisPeriod = pick === 'range' && !hasRange ? 'today' : pick;
  const pers = periodsOf(period, hasRange);
  const appliedFrom = hasRange && rangeFrom ? rangeFrom : reportDate;
  const rangeLabel = hasRange ? dateText(appliedFrom, reportDate) : undefined;
  const t = m?.tabs;
  const key = t?.key ?? m?.keyParameters ?? [];
  const chemicals = t?.chemicals ?? m?.chemicals ?? [];
  const lab = t?.compliance.lab ?? m?.lab;
  const registers = t?.compliance.registers ?? m?.registers;
  const cash = t?.administrative.cash ?? m?.cash;
  const logsheet = combined ? null : m?.header.logsheet;
  // staff / safety: one period; "All periods" shows the report day
  const snapPeriod: OnePeriod = pers[0] ?? 'today';
  const staff = m ? snapshot<StaffRow>(m.staff, snapPeriod) : undefined;
  const safety = m ? snapshot<SafetyRow>(m.safety, snapPeriod) : undefined;
  const minDate = parts.ok.map((p) => p.mis.header.misStart).sort()[0];

  /** The dates the picked period covers: Daily = the day, Monthly = month start → day, UTD = MIS start → day. */
  const coveredFrom = !m
    ? appliedFrom
    : period === 'mtd'
      ? addDays(reportDate, -(m.header.mtdDays - 1))
      : period === 'utd'
        ? m.header.misStart
        : appliedFrom;

  const setPeriod = (v: string) => {
    if (v === 'year') set({ period: 'year', date: minStr(`${reportDate.slice(0, 4)}-12-31`, today), from: null });
    else if (v === 'range') {
      // start a Custom range on the last 7 days (never before the MIS start)
      const start = from ?? addDays(reportDate, -6);
      set({ period: 'range', date: reportDate, from: minDate && start < minDate ? minDate : start });
    } else set({ period: v === 'today' ? null : v, from: null });
  };
  // Monthly: pick a month (and year); the report covers that whole month (up to today for the current one)
  const minMonth = (minDate ?? today).slice(0, 7);
  const maxMonth = today.slice(0, 7);
  const selYear = reportDate.slice(0, 4);
  const selMonth = reportDate.slice(5, 7);
  const goMonth = (y: string, mm: string) => {
    const k = `${y}-${mm}` < minMonth ? minMonth : `${y}-${mm}` > maxMonth ? maxMonth : `${y}-${mm}`;
    set({ period: 'mtd', date: minStr(endOfMonth(`${k}-01`), today), from: null });
  };
  const goYear = (y: string) => set({ period: 'year', date: minStr(`${y}-12-31`, today), from: null });
  const firstYear = Number(minMonth.slice(0, 4));
  const yearOptions = Array.from({ length: Number(maxMonth.slice(0, 4)) - firstYear + 1 }, (_, i) => ({
    value: String(firstYear + i),
    label: String(firstYear + i),
  }));
  const monthOptions = MONTH_NAMES.map((n, i) => {
    const k = `${selYear}-${String(i + 1).padStart(2, '0')}`;
    return { value: String(i + 1).padStart(2, '0'), label: n, disabled: k < minMonth || k > maxMonth };
  });
  const selection =
    uiPeriod === 'mtd'
      ? `Monthly · ${MONTH_NAMES[Number(selMonth) - 1]} ${selYear}`
      : uiPeriod === 'year'
        ? `Yearly · ${selYear}`
        : PERIOD_NAME[period];

  // a clicked figure opens its day-by-day values for the dates on screen; the filters travel along for "back"
  const drill: Drill = (view, item, field) => {
    const next = new URLSearchParams(sp.toString());
    next.set('plant', sel.plant);
    next.set('view', view);
    next.set('item', item);
    if (field) next.set('field', field);
    else next.delete('field');
    next.set('dfrom', coveredFrom);
    next.set('dto', reportDate);
    return `/mis/detail?${next.toString()}`;
  };

  const goRange = (r: { from: string; to: string }) =>
    set({ date: r.to, from: r.from < r.to ? r.from : null, period: r.from < r.to ? 'range' : null });

  const snapNote = (s: SnapshotPeriod<unknown>) =>
    s.averaged ? (
      <Note>
        Average of {s.dataDays} logged day{s.dataDays === 1 ? '' : 's'} · {GROUP_LABEL[snapPeriod]}
        {snapPeriod === 'range' && rangeLabel ? ` (${rangeLabel})` : ''}
        {combined ? ' · plants added together' : ''}
      </Note>
    ) : (
      <Note>
        On {fmtDate(reportDate)}
        {combined ? ' · plants added together' : ''}
      </Note>
    );

  /** The tables on screen as records (Excel, and the PDF when there is no server PDF for this view). */
  const misDoc = (): ExportDoc => ({
    title: `MIS report · ${label || 'Plant'}`,
    subtitle: `${dateText(coveredFrom, reportDate)} · ${selection} · ${KIND_NAME[kind]}`,
    sections: report.current ? sectionsFromDom(report.current) : [],
  });
  /** One plant: the server's MIS PDF for exactly the filters picked, shown in the preview before it is saved. */
  const fetchMisPdf = async () => {
    const wait = window.setTimeout(() => toast.message('Preparing your PDF…', { id: 'pdf-wait', duration: 20_000 }), 2500);
    try {
      const { blob } = await clientApi.fetchFile(`/plants/${onePlant?.plantId ?? ''}/pdfs/file`, {
        query: { date: reportDate, type: 'mis', period, kind, from: hasRange ? appliedFrom : undefined },
        fallbackName: `mis-${reportDate}.pdf`,
      });
      return blob;
    } finally {
      window.clearTimeout(wait);
      toast.dismiss('pdf-wait');
    }
  };

  const nothing = sel.plants.length === 0;
  const loadingFirst = !nothing && !m && !settled;
  const failedAll = !nothing && settled && !m;

  return (
    <>
      <PageHeader
        title="MIS report"
        badge={fetching && !loadingFirst ? <Spinner className="size-4" /> : undefined}
        subtitle={
          m
            ? `${combined ? label : `${m.header.plantName} · ${m.header.companyName}`} · ${dateText(appliedFrom, reportDate)}`
            : 'Pick a plant type, a plant (or all of them), the dates, the period and the standard'
        }
        actions={
          <>
            {m &&
              !combined &&
              (logsheet ? (
                <StatusBadge status={logsheet.status} size="sm" />
              ) : (
                <Badge tone="warning" dot>
                  No logsheet
                </Badge>
              ))}
            <ExportActions
              className="no-print"
              fileName={`MIS-${label || 'report'}-${reportDate}`}
              title={`MIS report · ${label || 'Plant'}`}
              disabled={!m}
              doc={misDoc}
              pdf={!combined && canPdf ? fetchMisPdf : undefined}
              print={() => window.print()}
            />
          </>
        }
      />

      {/* filters: Period → Date(s) → Plant type → Plant → Standard */}
      <Card padded={false} className="filter-bar no-print mb-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <FilterField label="Period" className="w-full sm:w-[230px]">
            <Select size="sm" aria-label="Period" value={uiPeriod} onValueChange={setPeriod} options={PERIOD_OPTIONS} />
          </FilterField>
          {uiPeriod === 'mtd' && (
            <>
              <FilterField label="Month" className="w-full sm:w-[180px]">
                <Select
                  size="sm"
                  aria-label="Month"
                  value={selMonth}
                  onValueChange={(mm) => goMonth(selYear, mm)}
                  options={monthOptions}
                />
              </FilterField>
              <FilterField label="Year" className="w-full sm:w-[130px]">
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
          {uiPeriod === 'year' && (
            <FilterField label="Year" className="w-full sm:w-[140px]">
              <Select size="sm" aria-label="Year" value={selYear} onValueChange={goYear} options={yearOptions} />
            </FilterField>
          )}
          {(uiPeriod === 'today' || uiPeriod === 'utd' || custom) && (
            <FilterField label={custom ? 'Dates' : 'Date'}>
              {custom ? (
                <DateRangePicker
                  className="w-full justify-between sm:w-auto"
                  value={{ from: from ?? appliedFrom, to: reportDate }}
                  onChange={goRange}
                  min={minDate}
                  max={today}
                />
              ) : (
                <DateNav value={reportDate} onChange={(d) => set({ date: d, from: null })} min={minDate} max={today} />
              )}
            </FilterField>
          )}
          <PlantFilters selection={sel} allowAll />
          <FilterField label="Standard" className="w-full sm:w-[220px]">
            <Select
              size="sm"
              aria-label="Standard"
              value={kind}
              onValueChange={(v) => set({ kind: v === 'actual' ? null : v })}
              options={KIND_OPTIONS}
            />
          </FilterField>
        </div>
      </Card>
      <p className="no-print text-ink-500 mb-6 px-1 text-sm">
        <span className="text-ink-400">Showing:</span>{' '}
        <span className="text-ink-900 tabular font-semibold">
          {selection} · {dateText(coveredFrom, reportDate)}
        </span>
        <span className="text-ink-400">
          {' '}
          · {label || 'Plant'} · {KIND_NAME[kind]}
        </span>
      </p>

      {/* what a printed page shows in place of the filter bar */}
      <p className="mb-4 hidden text-sm font-semibold print:block">
        {label} · {dateText(coveredFrom, reportDate)} · {selection} · {KIND_NAME[kind]}
      </p>

      {nothing && (
        <Card>
          <EmptyState
            icon={<Factory />}
            title="No plant to report on yet"
            description="The MIS report opens once a plant you have access to has finished its set-up."
          />
        </Card>
      )}
      {loadingFirst && <Skeleton className="rounded-card h-[520px]" />}
      {failedAll && (
        <Card>
          <EmptyState
            icon={<Table2 />}
            title="The MIS report could not be loaded"
            description={
              parts.notStarted.length && !parts.failed.length
                ? `MIS has not started on ${fmtDate(reportDate)} for ${parts.notStarted.join(', ')}. Pick a later date.`
                : errorMessage(queries.find((q) => q.error)?.error)
            }
            action={<Button onClick={() => queries.forEach((q) => void q.refetch())}>Try again</Button>}
          />
        </Card>
      )}

      {m && (
        <div ref={report} className={cn('space-y-6 transition-opacity duration-300', placeholder && 'opacity-60')}>
          <Block id="key" title="Key parameters" icon={<Gauge />}>
            <SimpleParamTable
              drill={drill}
              rows={key}
              period={period}
              kind={kind}
              hasRange={hasRange}
              rangeLabel={rangeLabel}
            />
          </Block>
          {chemicals.length > 0 && (
            <Block id="chemicals" title="Chemicals" icon={<Package />}>
              <SimpleParamTable
                drill={drill}
                rows={chemicals}
                period={period}
                kind={kind}
                hasRange={hasRange}
                rangeLabel={rangeLabel}
                chemicals
              />
            </Block>
          )}
          {lab && (lab.inlet.length > 0 || lab.outlet.length > 0) && (
            <Block
              id="quality"
              title="Quality control"
              icon={<FlaskConical />}
              subtitle={
                pers.some((p) => p !== 'today') ? (
                  <Note>
                    Daily = the day&apos;s result; other periods = the average result, checked against the limit
                    {combined ? ' (averaged across plants)' : ''}
                  </Note>
                ) : undefined
              }
            >
              {lab.inlet.length > 0 && (
                <>
                  <p data-export-heading className="text-ink-400 mb-2 text-[11px] font-medium tracking-wider uppercase">Inlet</p>
                  <LabTable
                    drill={drill}
                    rows={lab.inlet}
                    period={period}
                    kind={kind}
                    hasRange={hasRange}
                    rangeLabel={rangeLabel}
                  />
                </>
              )}
              {lab.outlet.length > 0 && (
                <>
                  <p data-export-heading className="text-ink-400 mt-6 mb-2 text-[11px] font-medium tracking-wider uppercase">Outlet</p>
                  <LabTable
                    drill={drill}
                    rows={lab.outlet}
                    period={period}
                    kind={kind}
                    hasRange={hasRange}
                    rangeLabel={rangeLabel}
                  />
                </>
              )}
            </Block>
          )}
          {registers && (registers.bankGuarantees.length > 0 || registers.insurance.length > 0) && (
            <Block
              id="registers"
              title="Bank guarantees & insurance"
              icon={<ShieldCheck />}
              subtitle={<Note>Status as on {fmtDate(reportDate)}. Validity is a date, so it is not averaged</Note>}
            >
              <RegistersTable registers={registers} />
            </Block>
          )}
          {cash && (
            <Block
              id="cash"
              title="Site cash"
              icon={<Banknote />}
              subtitle={combined ? <Note>All plants added together</Note> : undefined}
            >
              <CashBlock
                drill={drill}
                cash={cash}
                pers={pers}
                reportDate={reportDate}
                rangeLabel={rangeLabel}
                combined={combined}
              />
            </Block>
          )}
          {((staff && staff.rows.length > 0) || (safety && safety.rows.length > 0)) && (
            <div className={cn('grid gap-6', staff?.rows.length && safety?.rows.length ? 'xl:grid-cols-2' : '')}>
              {staff && staff.rows.length > 0 && (
                <Block id="staff" title="Staff" icon={<Users />} subtitle={snapNote(staff)}>
                  <StaffTable drill={drill} staff={staff} decimals={staff.averaged ? 1 : 0} />
                </Block>
              )}
              {safety && safety.rows.length > 0 && (
                <Block id="safety" title="Safety" icon={<HardHat />} subtitle={snapNote(safety)}>
                  <SafetyTable drill={drill} safety={safety} decimals={safety.averaged ? 1 : 0} />
                </Block>
              )}
            </div>
          )}
          <p className="text-ink-400 text-center text-xs">
            Generated {fmtDateTime(m.meta.generatedAt)}
            {logsheet?.submittedBy && ` · logsheet by ${logsheet.submittedBy}`}
          </p>
        </div>
      )}
    </>
  );
}

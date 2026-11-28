'use client';

import { keepPreviousData, useQueries } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Banknote,
  Download,
  Factory,
  FlaskConical,
  Gauge,
  HardHat,
  Info,
  Layers,
  Package,
  Printer,
  ShieldCheck,
  Table2,
  Users,
} from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { DateRangePicker } from '@/components/date/date-range-picker';
import { PageHeader } from '@/components/shell/page-header';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, Skeleton, Spinner } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { clientApi, errorMessage } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { addDays, isValidISODate, todayIST } from '@/lib/dates';
import { fmtDate, fmtDateTime, fmtMoney0 } from '@/lib/format';
import { can } from '@/lib/permissions';
import { qk } from '@/lib/query/keys';
import { cn } from '@/lib/utils';
import {
  ALL,
  AppliedFilters,
  FilterField,
  PlantFilters,
  PLANT_TYPE_LABEL,
  typeShort,
  usePlantSelection,
  useQueryState,
  type AppliedChip,
} from '../company-filter';
import type { CashBlock as Cash, MisReport, OnePeriod, SafetyRow, SnapshotPeriod, StaffRow } from '../engine-types';
import { usePlantPdf } from '../pdf';
import { combineMis, type PlantMis } from './combine';
import {
  GROUP_LABEL,
  LabTable,
  periodsOf,
  RegistersTable,
  SafetyTable,
  SimpleParamTable,
  StaffTable,
  type MisKind,
  type MisPeriod,
} from './mis-tables';

const PERIOD_OPTIONS: Array<{ value: MisPeriod; label: string }> = [
  { value: 'today', label: 'Daily' },
  { value: 'mtd', label: 'Monthly (month to date)' },
  { value: 'utd', label: 'Up to date (UTD)' },
  { value: 'range', label: 'Date range' },
  { value: 'all', label: 'All periods' },
];
const PERIOD_NAME: Record<MisPeriod, string> = {
  today: 'Daily',
  mtd: 'Monthly',
  utd: 'Up to date (UTD)',
  range: 'Date range',
  all: 'All periods',
};
const KIND_OPTIONS: Array<{ value: MisKind; label: string }> = [
  { value: 'actual', label: 'Actual standard' },
  { value: 'bidding', label: 'Bidding standard' },
  { value: 'both', label: 'Actual & Bidding' },
];
const KIND_NAME: Record<MisKind, string> = {
  actual: 'Actual standard',
  bidding: 'Bidding standard',
  both: 'Actual & Bidding standards',
};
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
}: {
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
    <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
      <div className={cn('rounded-inner p-5', low || (c.inHand ?? 0) < 0 ? 'bg-danger-50' : 'bg-premium text-white')}>
        <p className={cn('text-xs font-medium', low ? 'text-danger-600' : 'text-brand-200')}>
          Cash in hand on {fmtDate(reportDate)}
          {combined ? ' · all plants' : ''}
        </p>
        <p className={cn('tabular mt-2 text-3xl font-bold tracking-tight', low ? 'text-danger-600' : 'text-white')}>
          {fmtMoney0(c.inHand)}
        </p>
        {c.alertLimit !== null && (
          <p className={cn('mt-2 text-xs', low ? 'text-danger-600' : 'text-brand-200')}>
            Alert below {fmtMoney0(c.alertLimit)}
          </p>
        )}
      </div>
      <div className={cn('grid gap-3', pers.length > 1 ? 'grid-cols-2 xl:grid-cols-4' : 'grid-cols-2')}>
        {pers.flatMap((p) => [
          <div key={`${p}-s`} className="rounded-inner border-line border p-4">
            <p className="text-ink-500 text-xs">Spent {periodName(p)}</p>
            <p className="text-ink-900 tabular mt-1 text-lg font-semibold">{fmtMoney0(per(p).spent)}</p>
          </div>,
          <div key={`${p}-r`} className="rounded-inner border-line border p-4">
            <p className="text-ink-500 text-xs">Received {periodName(p)}</p>
            <p className="text-ink-900 tabular mt-1 text-lg font-semibold">{fmtMoney0(per(p).received)}</p>
          </div>,
        ])}
        {c.description && pers.includes('today') && (
          <p className="rounded-inner bg-canvas text-ink-700 col-span-full px-4 py-3 text-xs">
            <span className="font-medium">Today&apos;s expense:</span> {c.description}
          </p>
        )}
      </div>
    </div>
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
  const { get, set } = useQueryState();
  const today = todayIST();

  const rawDate = get('date');
  const date = rawDate && isValidISODate(rawDate) && rawDate <= today ? rawDate : null;
  const rawFrom = get('from');
  const from = rawFrom && isValidISODate(rawFrom) && rawFrom < (date ?? today) ? rawFrom : null;
  const rawPeriod = get('period');
  const rawKind = get('kind');
  const pick: MisPeriod = isPeriod(rawPeriod) ? rawPeriod : from ? 'range' : 'today';
  const kind: MisKind = isKind(rawKind) ? rawKind : 'actual';

  const combined = sel.plant === ALL;
  const ids = sel.selected.map((p) => p.plantId);
  // one plant: no date = its latest day with data (the API decides); several plants: one common date
  const qDate = combined ? (date ?? addDays(today, -1)) : date;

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
  const pdf = usePlantPdf(onePlant?.plantId ?? '');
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
  const snapPeriod: OnePeriod = period === 'all' ? 'today' : (pers[0] ?? 'today');
  const staff = m ? snapshot<StaffRow>(m.staff, snapPeriod) : undefined;
  const safety = m ? snapshot<SafetyRow>(m.safety, snapPeriod) : undefined;
  const minDate = parts.ok.map((p) => p.mis.header.misStart).sort()[0];

  const goRange = (r: { from: string; to: string }) =>
    set({
      date: r.to,
      from: r.from < r.to ? r.from : null,
      period: r.from < r.to ? 'range' : period === 'range' ? null : rawPeriod,
    });

  const periodDays = (p: OnePeriod): string => {
    if (!m) return '';
    const h = m.header;
    const n = (days: number, data: number) => `${days} day${days === 1 ? '' : 's'}, ${data} with a logsheet`;
    if (p === 'today') return fmtDate(reportDate);
    if (p === 'mtd') return n(h.mtdDays, h.mtdDataDays);
    if (p === 'utd') return `since ${fmtDate(h.misStart)} · ${n(h.utdDays, h.utdDataDays)}`;
    return `${rangeLabel ?? ''} · ${n(h.rangeDays ?? 0, h.rangeDataDays ?? 0)}`;
  };

  const chips: AppliedChip[] = [
    ...(sel.types.length > 1
      ? [{ label: 'Type', value: sel.type === ALL ? 'All types' : (PLANT_TYPE_LABEL[sel.type] ?? sel.type) }]
      : []),
    { label: combined ? 'Plants' : 'Plant', value: combined ? `${label} · combined` : label || '—' },
    { label: 'Date', value: dateText(appliedFrom, reportDate) },
    {
      label: 'Period',
      value:
        period === 'all'
          ? `All · ${pers.map((p) => GROUP_LABEL[p]).join(' · ')}`
          : `${PERIOD_NAME[period]} · ${periodDays(pers[0] ?? 'today')}`,
    },
    { label: 'Standard', value: KIND_NAME[kind] },
  ];
  const filtered = !!(get('type') || get('plant') || date || from || rawPeriod || rawKind);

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
        {period === 'all' ? ' · pick Monthly, UTD or a range to see period averages' : ''}
        {combined ? ' · plants added together' : ''}
      </Note>
    );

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
            <Button variant="secondary" className="no-print" disabled={!m} onClick={() => window.print()}>
              <Printer />
              {combined ? 'Print / save PDF' : 'Print'}
            </Button>
            {!combined && canPdf && (
              <Button
                className="no-print"
                loading={pdf.busy}
                disabled={!m}
                onClick={() =>
                  void pdf.download(reportDate, 'mis', { period, kind, from: hasRange ? appliedFrom : null })
                }
              >
                <Download />
                Download PDF
              </Button>
            )}
          </>
        }
      />

      {/* filters: all dropdowns */}
      <Card padded={false} className="no-print mb-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <PlantFilters selection={sel} allowAll />
          <FilterField label="Dates">
            <DateRangePicker
              className="w-full justify-between sm:w-auto"
              value={{ from: appliedFrom, to: reportDate }}
              onChange={goRange}
              min={minDate}
              max={today}
            />
          </FilterField>
          <FilterField label="Period" className="w-full sm:w-[210px]">
            <Select
              size="sm"
              aria-label="Period"
              value={period}
              onValueChange={(v) => set({ period: v === 'today' && !from ? null : v })}
              options={PERIOD_OPTIONS.map((o) => ({
                ...o,
                disabled: o.value === 'range' && !hasRange,
                hint: o.value === 'range' && !hasRange ? 'pick 2 dates' : undefined,
              }))}
            />
          </FilterField>
          <FilterField label="Standard" className="w-full sm:w-[190px]">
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
      <AppliedFilters
        className="no-print mb-6 px-1"
        chips={chips}
        onReset={
          filtered
            ? () => set({ type: null, plant: null, date: null, from: null, period: null, kind: null })
            : undefined
        }
      />

      {/* what a printed page shows in place of the filter bar */}
      <p className="mb-4 hidden text-sm font-semibold print:block">
        {label} · {dateText(appliedFrom, reportDate)} · {PERIOD_NAME[period]} · {KIND_NAME[kind]}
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
        <div className={cn('space-y-6 transition-opacity duration-300', placeholder && 'opacity-60')}>
          {combined && (
            <Card className="break-inside-avoid">
              <CardHeader
                title="Plants in this report"
                icon={<Layers />}
                subtitle={
                  <Note>
                    Totals (flow, power, chemicals, revenue, cash, staff) are added; levels (pH, BOD, COD…) are averaged
                    across plants. &ldquo;Limit exceeded&rdquo; counts plant-days.
                  </Note>
                }
              />
              <div className="flex flex-wrap gap-2">
                {parts.ok.map((p) => (
                  <button
                    key={p.plantId}
                    type="button"
                    title={`Open the MIS of ${p.plantName} only`}
                    onClick={() => sel.setPlant(p.plantId)}
                    className="border-line hover:border-ink-300 group inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] transition-colors"
                  >
                    <span className="text-ink-900 font-medium">{p.plantName}</span>
                    {p.mis.header.logsheet ? (
                      <StatusBadge status={p.mis.header.logsheet.status} size="sm" />
                    ) : (
                      <Badge tone="warning" size="sm" dot>
                        No logsheet
                      </Badge>
                    )}
                    <ArrowUpRight className="text-ink-300 group-hover:text-ink-700 size-3.5" />
                  </button>
                ))}
              </div>
              {(parts.notStarted.length > 0 || parts.failed.length > 0) && (
                <p className="text-ink-500 mt-3 text-xs">
                  {parts.notStarted.length > 0 &&
                    `Not included (MIS not started on ${fmtDate(reportDate)}): ${parts.notStarted.join(', ')}. `}
                  {parts.failed.length > 0 && `Could not be loaded: ${parts.failed.join(', ')}.`}
                </p>
              )}
            </Card>
          )}

          <Block id="key" title="Key parameters" icon={<Gauge />}>
            <SimpleParamTable rows={key} period={period} kind={kind} hasRange={hasRange} rangeLabel={rangeLabel} />
          </Block>
          {chemicals.length > 0 && (
            <Block id="chemicals" title="Chemicals" icon={<Package />}>
              <SimpleParamTable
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
                  <p className="text-ink-400 mb-2 text-[11px] font-medium tracking-wider uppercase">Inlet</p>
                  <LabTable rows={lab.inlet} period={period} kind={kind} hasRange={hasRange} rangeLabel={rangeLabel} />
                </>
              )}
              {lab.outlet.length > 0 && (
                <>
                  <p className="text-ink-400 mt-6 mb-2 text-[11px] font-medium tracking-wider uppercase">Outlet</p>
                  <LabTable rows={lab.outlet} period={period} kind={kind} hasRange={hasRange} rangeLabel={rangeLabel} />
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
              <CashBlock cash={cash} pers={pers} reportDate={reportDate} rangeLabel={rangeLabel} combined={combined} />
            </Block>
          )}
          {((staff && staff.rows.length > 0) || (safety && safety.rows.length > 0)) && (
            <div className={cn('grid gap-6', staff?.rows.length && safety?.rows.length ? 'xl:grid-cols-2' : '')}>
              {staff && staff.rows.length > 0 && (
                <Block id="staff" title="Staff" icon={<Users />} subtitle={snapNote(staff)}>
                  <StaffTable staff={staff} decimals={staff.averaged ? 1 : 0} />
                </Block>
              )}
              {safety && safety.rows.length > 0 && (
                <Block id="safety" title="Safety" icon={<HardHat />} subtitle={snapNote(safety)}>
                  <SafetyTable safety={safety} decimals={safety.averaged ? 1 : 0} />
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

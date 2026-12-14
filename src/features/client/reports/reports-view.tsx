'use client';

import {
  BarChart3,
  Beaker,
  CalendarCheck2,
  ChartLine,
  ClipboardList,
  FlaskConical,
  Package,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { BarChart } from '@/components/charts/bar-chart';
import { C } from '@/components/charts/theme';
import { TrendChart } from '@/components/charts/trend-chart';
import { StatCard } from '@/components/data/stat-card';
import { PageHeader } from '@/components/shell/page-header';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox, EmptyState, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { errorMessage } from '@/lib/api';
import { fmtCompact, fmtDate, fmtDay, fmtMoney0, fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { FilterField, PlantFilters, usePlantSelection, useQueryState } from '../company-filter';
import { DailySheet, MisBanner } from '../mis/daily-sheet';
import { REPORTS, reportHref } from '../nav';
import { usePlant } from '../plant-context';
import {
  ExportButtons,
  ParamPicker,
  ReportTableCard,
  useParamOptions,
  useReport,
  useReportPeriod,
  useStockItems,
  useUrlState,
  type Query,
  type Row,
} from './report-kit';
import { TrendTable, type TrendParamMeta } from './trend-table';

type Slug = (typeof REPORTS)[number]['slug'];
const META: Record<Slug, { icon: LucideIcon; text: string }> = {
  monthly: { icon: BarChart3, text: 'Daily values and running totals of up to 4 parameters for one month.' },
  trend: { icon: ChartLine, text: 'One parameter day by day against its standard, with events.' },
  'stock-ledger': { icon: Package, text: 'Opening, received, consumed, adjustments and closing; days of stock left.' },
  'cash-book': { icon: Wallet, text: 'Site cash in, out and in hand, with descriptions.' },
  'lab-compliance': { icon: FlaskConical, text: 'Every lab result outside its limit, by parameter.' },
  submissions: { icon: CalendarCheck2, text: "Who submitted each day's logsheet and which days are missing." },
};

/** Header shared by the 7 reports: title, report switcher, filters and Excel/PDF. */
/** Changing plant keeps the dates but drops picks that belong to the old plant (parameters, stock item). */
const PLANT_SCOPED = { params: null, param: null, item: null };

/** Type + Plant dropdowns of every report page. */
function usePlantFilter() {
  const sel = usePlantSelection({ allowAll: false });
  const filters = (
    <PlantFilters
      selection={sel}
      allowAll={false}
      onTypeChange={(t) => sel.setType(t, PLANT_SCOPED)}
      onPlantChange={(id) => sel.setPlant(id, PLANT_SCOPED)}
    />
  );
  return { filters, sel };
}

/**
 * v1.1: which standard the report is judged against. Omitted from the URL (and from the request) means
 * the plant's own primary standard, so the default keeps matching the MIS and the dashboard.
 */
const STANDARD_OPTIONS = [
  { value: 'primary', label: 'Primary standard' },
  { value: 'bidding', label: 'Bidding' },
  { value: 'actual', label: 'Execution' },
];
function useStandardState() {
  const { get, set } = useQueryState();
  const raw = get('standard');
  const standard = raw === 'bidding' || raw === 'actual' ? raw : 'primary';
  const field = (
    <FilterField label="Standard">
      <Select
        size="sm"
        className="w-[210px]"
        aria-label="Standard"
        value={standard}
        onValueChange={(v) => set({ standard: v === 'primary' ? undefined : v })}
        options={STANDARD_OPTIONS}
      />
    </FilterField>
  );
  return { standard, field, param: standard === 'primary' ? undefined : standard };
}

function Shell({
  slug,
  period,
  filters,
  aboveFilters,
  query,
  ready = true,
  summary,
  children,
}: {
  slug: Slug;
  /** The Period + date controls; first in the bar, as on the MIS report. */
  period: ReactNode;
  filters?: ReactNode;
  /** A section rendered above the Filter Period bar, e.g. the trend report's Standards Category. */
  aboveFilters?: ReactNode;
  query: Query;
  ready?: boolean;
  /** What the filters add up to, in one short line under the filter bar. */
  summary?: string;
  children: ReactNode;
}) {
  const { plant } = usePlant();
  const pf = usePlantFilter();
  const { get } = useQueryState();
  const type = get('type');
  const r = REPORTS.find((x) => x.slug === slug)!;
  return (
    <>
      <PageHeader
        title={r.label}
        subtitle={`${plant.name} · ${META[slug].text}`}
        crumbs={[{ label: 'Reports', href: reportHref(null, plant.id, type) }, { label: r.label }]}
        actions={<ExportButtons slug={slug} query={query} disabled={!ready} />}
      />
      <div className="scrollbar-none -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4">
        {REPORTS.map((x, i) => {
          const active = x.slug === slug;
          const Icon = META[x.slug].icon;
          return (
            <motion.div
              key={x.slug}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: i * 0.03 }}
            >
              <Link
                href={reportHref(x.slug, plant.id, type)}
                className={cn(
                  'relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors',
                  active ? 'text-white' : 'text-ink-600 hover:bg-canvas hover:text-ink-900',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="report-tab-pill"
                    className="bg-ink-900 absolute inset-0 rounded-full"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <Icon className="relative size-[15px]" strokeWidth={1.85} />
                <span className="relative">{x.label}</span>
              </Link>
            </motion.div>
          );
        })}
      </div>
      {aboveFilters}
      {/*
        One filter bar, no "Showing" chip row under it: the controls already read back what is selected,
        so repeating them as chips only doubled the height of every report page.
      */}
      <Card padded={false} className="filter-bar mb-6 p-4">
        <div className="flex flex-col gap-x-5 gap-y-4 sm:flex-row sm:flex-wrap sm:items-end">
          {period}
          {pf.filters}
          {filters}
        </div>
      </Card>
      {summary && (
        <p className="text-ink-500 -mt-3 mb-5 px-1 text-sm">
          <span className="text-ink-400">Showing:</span>{' '}
          <span className="text-ink-900 tabular font-semibold">{summary}</span>
          <span className="text-ink-400"> · {plant.name}</span>
        </p>
      )}
      <div className="space-y-6">{children}</div>
    </>
  );
}

/** Shown instead of an endless skeleton while a required filter is still empty. */
function PickFirst({ text }: { text: string }) {
  return (
    <Card>
      <EmptyState compact icon={<ClipboardList />} title={text} />
    </Card>
  );
}

const num = (v: unknown) => (typeof v === 'number' ? v : v === null || v === undefined || v === '' ? null : Number(v));

// ---------------------------------------------------------------- RPT-01…03 monthly
function Monthly() {
  const { get, set } = useUrlState();
  const period = useReportPeriod('mtd');
  const opts = useParamOptions('sum');
  const params = (
    get('params') ??
    opts
      .slice(0, 2)
      .map((o) => o.value)
      .join(',')
  )
    .split(',')
    .filter(Boolean)
    .slice(0, 4);
  const query = { ...period.query, params: params.join(',') };
  const q = useReport('monthly', query, params.length > 0);
  const first = params[0];
  const colours = [C.brand, C.purple, C.teal, C.warning];
  const { plant } = usePlant();
  // same banner titles as the MIS report
  const sheetTitle = {
    today: `Daily Report – ${fmtDate(period.to)}`,
    mtd: `Monthly Report – ${period.to.slice(0, 7)}`,
    year: `Yearly Report – ${period.to.slice(0, 4)}`,
    utd: 'Up to date Report',
    range: `Report – ${fmtDate(period.from)} – ${fmtDate(period.to)}`,
  }[period.period];
  return (
    <Shell
      slug="monthly"
      period={period.field}
      summary={period.summary}
      query={query}
      ready={params.length > 0}
      filters={
        <>
          <FilterField label="Parameters">
            <ParamPicker
              options={opts}
              value={params}
              onChange={(next) => set({ params: next.join(',') || undefined })}
              max={4}
            />
          </FilterField>
        </>
      }
    >
      {params.length === 0 ? (
        <PickFirst text={opts.length ? 'Pick at least one parameter' : 'Loading parameters…'} />
      ) : q.error ? (
        <Card>
          <EmptyState icon={<ClipboardList />} title="Could not load the report" description={errorMessage(q.error)} />
        </Card>
      ) : q.data ? (
        <div className={cn('space-y-3 transition-opacity', q.isFetching && 'opacity-60')}>
          <MisBanner title={sheetTitle} plant={plant.name} />
          <DailySheet table={q.data} />
        </div>
      ) : (
        <Skeleton className="rounded-card h-96" />
      )}
      {q.data && first && (
        <Card>
          <CardHeader
            title="Running total"
            subtitle="Cumulative over the period (days without data keep the total flat)"
          />
          <TrendChart
            data={q.data.rows}
            xKey="date"
            xFormat={(d) => String(Number(String(d).slice(8)))}
            height={260}
            series={params.map((p, i) => ({
              key: `${p}_cum`,
              label: opts.find((o) => o.value === p)?.label ?? p,
              color: colours[i],
              fill: i === 0,
            }))}
          />
        </Card>
      )}
    </Shell>
  );
}

// ---------------------------------------------------------------- RPT-07 trend
const TREND_COLOURS = [C.brand, C.purple, C.teal, C.warning];

/**
 * v1.2: exactly one of Bidding / Execution standard is always in force (never "Actual" — that wording
 * never appears) and never both at once; drawn as two checkboxes above the Filter Period bar rather than
 * folded into it, per the client's change request for this report.
 */
function useStandardsCategory() {
  const { get, set } = useQueryState();
  const standard: 'bidding' | 'actual' = get('standard') === 'actual' ? 'actual' : 'bidding';
  const section = (
    <Card padded={false} className="filter-bar mb-4 p-4">
      <p className="text-ink-900 mb-3 text-sm font-semibold">Standards Category</p>
      <div className="flex flex-wrap gap-6">
        <label className="text-ink-700 flex cursor-pointer items-center gap-2.5 text-[13px]">
          <Checkbox checked={standard === 'bidding'} onCheckedChange={() => set({ standard: undefined })} aria-label="Bidding Standard" />
          Bidding Standard
        </label>
        <label className="text-ink-700 flex cursor-pointer items-center gap-2.5 text-[13px]">
          <Checkbox checked={standard === 'actual'} onCheckedChange={() => set({ standard: 'actual' })} aria-label="Execution Standard" />
          Execution Standard
        </label>
      </div>
    </Card>
  );
  return { standard, section };
}

function Trend() {
  const { get, set } = useUrlState();
  const period = useReportPeriod('range', 60);
  const opts = useParamOptions('any');
  const category = useStandardsCategory();
  const params = (get('params') ?? (opts[0] ? opts[0].value : ''))
    .split(',')
    .filter(Boolean)
    .slice(0, 4);
  const query = { params: params.join(','), ...period.query, standard: category.standard };
  const q = useReport('trend', query, params.length > 0);
  const rows: Row[] = q.data?.rows ?? [];
  const metaParams = ((q.data?.meta ?? {}) as { params?: TrendParamMeta[] }).params ?? [];
  return (
    <Shell
      slug="trend"
      period={period.field}
      summary={period.summary}
      query={query}
      aboveFilters={category.section}
      filters={
        <FilterField label="Parameters">
          <ParamPicker
            options={opts}
            value={params}
            onChange={(next) => set({ params: next.join(',') || undefined })}
            max={4}
          />
        </FilterField>
      }
    >
      {params.length === 0 ? (
        <PickFirst text={opts.length ? 'Pick at least one parameter' : 'Loading parameters…'} />
      ) : (
        <>
          {(metaParams.length ? metaParams : params.map((code) => ({ code }) as Partial<TrendParamMeta>)).map((p) => (
            <div key={p.code} className="space-y-3">
              {metaParams.length > 1 && <p className="text-ink-900 text-sm font-semibold">{p.name}</p>}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:grid-cols-5">
                <StatCard
                  title="Standard Per Day (MLD)"
                  value={p.standardPerDay ?? null}
                  format={(v) => fmtNum(v, 2)}
                  loading={!q.data}
                  iconTone="purple"
                />
                <StatCard
                  title="Average Per Day (MLD)"
                  value={p.averagePerDay ?? null}
                  format={(v) => fmtNum(v, 2)}
                  loading={!q.data}
                />
                <StatCard
                  title="Minimum Per Day (MLD)"
                  value={p.minimumPerDay ?? null}
                  format={(v) => fmtNum(v, 2)}
                  loading={!q.data}
                  iconTone="success"
                />
                <StatCard
                  title="Maximum Per Day (MLD)"
                  value={p.maximumPerDay ?? null}
                  format={(v) => fmtNum(v, 2)}
                  loading={!q.data}
                  iconTone="warning"
                />
                <StatCard
                  title="Limit Exceed Events (Days)"
                  value={p.limitExceedEvents ?? null}
                  loading={!q.data}
                  iconTone={p.limitExceedEvents ? 'danger' : 'success'}
                  caption="days outside the standard"
                />
              </div>
            </div>
          ))}
          <Card>
            <CardHeader title={q.data?.title ?? 'Trend'} subtitle="Actual against the standard, day by day" />
            <TrendChart
              data={rows}
              xKey="date"
              xFormat={(d) => fmtDay(String(d))}
              height={320}
              series={metaParams.flatMap((p, i) => [
                {
                  key: `${p.code}_value`,
                  label: `Actual ${p.name}`,
                  color: TREND_COLOURS[i % TREND_COLOURS.length],
                  fill: i === 0,
                },
                {
                  key: `${p.code}_std`,
                  label: `Standard ${p.name}`,
                  color: TREND_COLOURS[i % TREND_COLOURS.length],
                  dashed: true,
                },
              ])}
            />
          </Card>
          <Card>
            <CardHeader title="Day by day" subtitle={q.data?.subtitle} />
            <TrendTable rows={rows} footer={q.data?.footer} params={metaParams} loading={q.isFetching} error={q.error} />
          </Card>
        </>
      )}
    </Shell>
  );
}

// ---------------------------------------------------------------- RPT-08/09 stock ledger
function StockLedger() {
  const { get, set } = useUrlState();
  const period = useReportPeriod('mtd');
  const items = useStockItems();
  const item = get('item') ?? items[0]?.value;
  const query = { item, ...period.query };
  const q = useReport('stock-ledger', query, !!item);
  const meta = (q.data?.meta ?? {}) as { daysOfStockLeft?: number | null; avgDailyConsumption?: number };
  const last = q.data?.rows.at(-1);
  const left = meta.daysOfStockLeft ?? null;
  return (
    <Shell
      slug="stock-ledger"
      period={period.field}
      summary={period.summary}
      query={query}
      filters={
        <>
          <FilterField label="Stock item">
            <Select
              size="sm"
              className="w-[230px]"
              aria-label="Stock item"
              value={item}
              placeholder="No stock items"
              disabled={items.length === 0}
              onValueChange={(v) => set({ item: v })}
              options={items.map((i) => ({ value: i.value, label: i.label }))}
            />
          </FilterField>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <StatCard title="Closing stock" value={num(last?.closing)} format={(v) => fmtNum(v, 2)} loading={!q.data} />
        <StatCard
          title="Average use / day"
          value={meta.avgDailyConsumption ?? null}
          format={(v) => fmtNum(v, 2)}
          loading={!q.data}
          caption="last 30 days with data"
        />
        <StatCard
          title="Days of stock left"
          value={left}
          format={(v) => fmtNum(v, 0)}
          loading={!q.data}
          iconTone={left !== null && left < 7 ? 'danger' : left !== null && left < 15 ? 'warning' : 'success'}
        />
      </div>
      <Card>
        <CardHeader title="Closing balance" subtitle={q.data?.subtitle} />
        <TrendChart
          data={q.data?.rows ?? []}
          xKey="date"
          xFormat={(d) => fmtDay(String(d))}
          height={240}
          series={[
            { key: 'closing', label: 'Closing', color: C.brand, fill: true },
            { key: 'consumed', label: 'Consumed', color: C.warning },
          ]}
        />
      </Card>
      {item ? (
        <ReportTableCard table={q.data} loading={q.isFetching} error={q.error} />
      ) : (
        <PickFirst text="No stock items are linked on this plant (Settings → Stock)" />
      )}
    </Shell>
  );
}

// ---------------------------------------------------------------- RPT-10 cash book
function CashBook() {
  const period = useReportPeriod('mtd');
  const query = period.query;
  const q = useReport('cash-book', query);
  const f = q.data?.footer?.[0];
  return (
    <Shell slug="cash-book" period={period.field} summary={period.summary} query={query}>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <StatCard title="Received" value={num(f?.received)} format={fmtMoney0} loading={!q.data} iconTone="success" />
        <StatCard title="Spent" value={num(f?.expense)} format={fmtMoney0} loading={!q.data} iconTone="warning" />
        <StatCard
          title="In hand at the end"
          value={num(q.data?.rows.at(-1)?.closing)}
          format={fmtMoney0}
          loading={!q.data}
        />
      </div>
      <Card>
        <CardHeader title="Daily expenses" subtitle={q.data?.subtitle} />
        <BarChart
          height={220}
          highlight="max"
          seriesLabel="Expense"
          format={(v) => fmtCompact(v, { money: true })}
          data={(q.data?.rows ?? []).map((r) => ({ label: fmtDay(String(r.date)), value: num(r.expense) }))}
        />
      </Card>
      <ReportTableCard table={q.data} loading={q.isFetching} error={q.error} />
    </Shell>
  );
}

// ---------------------------------------------------------------- RPT-11 lab compliance
const SIDE_LABEL = { outlet: 'Outlet', inlet: 'Inlet', both: 'Inlet & outlet' } as const;
function LabCompliance() {
  const { get, set } = useUrlState();
  const period = useReportPeriod('range', 90);
  const rawSide = get('side');
  const side: keyof typeof SIDE_LABEL = rawSide === 'inlet' || rawSide === 'both' ? rawSide : 'outlet';
  const std = useStandardState();
  const query = { side, ...period.query, standard: std.param };
  const q = useReport('lab-compliance', query);
  const summary = ((q.data?.meta ?? {}) as { summary?: Record<string, number> }).summary ?? {};
  const bars = Object.entries(summary).map(([label, value]) => ({ label, value }));
  return (
    <Shell
      slug="lab-compliance"
      period={period.field}
      summary={period.summary}
      query={query}
      filters={
        <>
          <FilterField label="Samples">
            <Select
              size="sm"
              className="w-[210px]"
              aria-label="Samples"
              value={side}
              onValueChange={(v) => set({ side: v === 'outlet' ? undefined : v })}
              options={Object.entries(SIDE_LABEL).map(([value, label]) => ({ value, label }))}
            />
          </FilterField>
          {std.field}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <StatCard
          title="Exceedances"
          icon={<Beaker />}
          value={q.data?.rows.length ?? null}
          loading={!q.data}
          iconTone={(q.data?.rows.length ?? 0) > 0 ? 'danger' : 'success'}
          caption={(q.data?.rows.length ?? 0) > 0 ? 'results outside their limit' : 'every result within its limit'}
        />
        <Card>
          <CardHeader title="By parameter" />
          {bars.length ? (
            <BarChart
              height={180}
              highlight="max"
              seriesLabel="Exceedances"
              color={C.danger}
              format={(v) => fmtNum(v, 0)}
              data={bars}
            />
          ) : (
            <p className="text-ink-500 py-10 text-center text-sm">No exceedance in this period.</p>
          )}
        </Card>
      </div>
      <ReportTableCard table={q.data} loading={q.isFetching} error={q.error} />
    </Shell>
  );
}

// ---------------------------------------------------------------- RPT-12 submissions
const SUBMISSION_STATUSES = ['all', 'submitted', 'draft', 'returned', 'missing'] as const;
type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];
const SUBMISSION_LABEL: Record<SubmissionStatus, string> = {
  all: 'All days',
  submitted: 'Submitted',
  draft: 'Draft',
  returned: 'Returned',
  missing: 'Missing',
};

function Submissions() {
  const { get, set } = useUrlState();
  const period = useReportPeriod('mtd');
  const raw = get('status');
  const status: SubmissionStatus = SUBMISSION_STATUSES.includes(raw as SubmissionStatus)
    ? (raw as SubmissionStatus)
    : 'all';
  const query = { ...period.query, status: status === 'all' ? undefined : status };
  const q = useReport('submissions', query);
  // Counts come from meta so they stay over the whole range; the status filter narrows the table only.
  const meta = (q.data?.meta ?? {}) as Partial<Record<SubmissionStatus | 'total', number>>;
  return (
    <Shell
      slug="submissions"
      period={period.field}
      summary={period.summary}
      query={query}
      filters={
        <>
          <FilterField label="Status">
            <Select
              size="sm"
              className="w-[210px]"
              aria-label="Status"
              value={status}
              onValueChange={(v) => set({ status: v === 'all' ? undefined : v })}
              options={SUBMISSION_STATUSES.map((v) => {
                const n = v === 'all' ? meta.total : meta[v];
                return { value: v, label: SUBMISSION_LABEL[v], hint: n === undefined ? undefined : String(n) };
              })}
            />
          </FilterField>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Submitted"
          value={meta.submitted ?? null}
          loading={!q.data}
          iconTone="success"
          caption={meta.total === undefined ? undefined : `of ${meta.total} days`}
        />
        <StatCard title="Missing" value={meta.missing ?? null} loading={!q.data} iconTone="danger" />
        <StatCard title="Drafts" value={meta.draft ?? null} loading={!q.data} iconTone="warning" />
        <StatCard
          title="Returned"
          value={meta.returned ?? null}
          loading={!q.data}
          iconTone="purple"
          caption="sent back by the checker"
        />
      </div>
      <ReportTableCard table={q.data} loading={q.isFetching} error={q.error} />
    </Shell>
  );
}

const VIEWS: Record<Slug, () => ReactNode> = {
  monthly: () => <Monthly />,
  trend: () => <Trend />,
  'stock-ledger': () => <StockLedger />,
  'cash-book': () => <CashBook />,
  'lab-compliance': () => <LabCompliance />,
  submissions: () => <Submissions />,
};

function ReportsIndex() {
  const { plant } = usePlant();
  const pf = usePlantFilter();
  const { get } = useQueryState();
  const type = get('type');
  return (
    <>
      <PageHeader title="Reports" subtitle={`${plant.name} · every report exports to Excel and PDF`} />
      <Card padded={false} className="filter-bar mb-6 p-4">
        <div className="flex flex-col gap-x-5 gap-y-4 sm:flex-row sm:flex-wrap sm:items-end">{pf.filters}</div>
      </Card>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r, i) => {
          const m = META[r.slug];
          return (
            <motion.div
              key={r.slug}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Link href={reportHref(r.slug, plant.id, type)} className="block h-full">
                <Card interactive className="h-full">
                  <span className="bg-brand-50 text-brand-500 grid size-11 place-items-center rounded-2xl">
                    <m.icon className="size-5" />
                  </span>
                  <p className="text-ink-900 mt-4 text-base font-semibold">{r.label}</p>
                  <p className="text-ink-500 mt-1 text-sm">{m.text}</p>
                </Card>
              </Link>
            </motion.div>
          );
        })}
        <Link href={`/plants/${plant.id}/logsheet`} className="block">
          <Card interactive className="h-full border-dashed">
            <span className="bg-muted-bg text-ink-500 grid size-11 place-items-center rounded-2xl">
              <ClipboardList className="size-5" />
            </span>
            <p className="text-ink-900 mt-4 text-base font-semibold">Logsheet calendar</p>
            <p className="text-ink-500 mt-1 text-sm">Open or fill a day&apos;s logsheet.</p>
          </Card>
        </Link>
      </div>
    </>
  );
}

/** /reports and /reports/:slug?plant= (PRD §16, RPT-01…12); the plant comes from the filter (CompanyReports). */
export function ReportsView() {
  const params = useParams<{ slug?: string[] }>();
  const slug = params.slug?.[0];
  if (!slug) return <ReportsIndex />;
  const view = VIEWS[slug as Slug];
  if (!view || (params.slug?.length ?? 0) > 1) notFound();
  return <>{view()}</>;
}

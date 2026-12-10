'use client';

import { CircleCheck, Factory, Search } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Sparkline } from '@/components/charts/sparkline';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/misc';
import { DataTable, type Column } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { DASH, fmtCompact, fmtNum, fmtPct } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { PortfolioRow, PortfolioSummary } from '../engine-types';
import { EXTRA_LOGSHEET, HEALTH_META, canOpenPlant, urgency } from './portfolio-ui';
import { useStickyState } from '@/lib/ui-memory';

type HealthFilter = 'all' | 'attention' | 'ok' | 'inactive';
const needsAttention = (r: PortfolioRow) => r.health === 'critical' || r.health === 'warning';

const Muted = ({ children }: { children: ReactNode }) => <span className="text-ink-300 text-xs">{children}</span>;
const Sub = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('text-ink-400 mt-0.5 text-[11px] whitespace-nowrap', className)}>{children}</div>
);

function LogsheetCell({ r }: { r: PortfolioRow }) {
  const s = r.logsheetStatus;
  if (s === 'not_due' || s === 'not_live' || s === 'unavailable') {
    return (
      <Badge tone={s === 'unavailable' ? 'danger' : 'neutral'} size="sm">
        {EXTRA_LOGSHEET[s]}
      </Badge>
    );
  }
  return <StatusBadge status={s} size="sm" />;
}

/** ₹ variance: negative = behind contract. Colour-coded. */
function VarianceCell({ r }: { r: PortfolioRow }) {
  if (r.revenueVariance === null || !r.revenue) return <Muted>{DASH}</Muted>;
  const v = r.revenueVariance; // already in ₹ millions
  const formatted = fmtCompact(v * 1e6, { money: true });
  const isNeg = v < 0;
  const isPos = v > 0;
  return (
    <div className="text-right">
      <div
        className={cn('tabular font-medium', isNeg ? 'text-danger-600' : isPos ? 'text-success-600' : 'text-ink-600')}
      >
        {isPos ? '+' : ''}
        {formatted}
      </div>
      {r.revenue.achievementPct !== null && (
        <Sub className={cn(r.revenue.achievementPct < 90 && 'text-danger-600')}>
          {fmtPct(r.revenue.achievementPct, 0)} of std
        </Sub>
      )}
    </div>
  );
}

/** Compliance rate over the period + consecutive breach-free streak. */
function ComplianceCell({ r }: { r: PortfolioRow }) {
  if (!r.hasData) return <Muted>{DASH}</Muted>;
  const c = r.compliance;

  // Period compliance rate
  const rateDisplay =
    c.ratePeriod !== null ? (
      <div
        className={cn(
          'tabular font-medium',
          c.ratePeriod >= 1 ? 'text-success-600' : c.ratePeriod >= 0.9 ? 'text-warning-600' : 'text-danger-600',
        )}
      >
        {fmtPct(c.ratePeriod * 100, 0)}
      </div>
    ) : (
      <Muted>No data</Muted>
    );

  // Outlet status badge
  const outlet =
    c.outletToday === 'exceeded' ? (
      <Badge tone="danger" size="sm" dot>
        {c.outletFailingToday} exceeded
      </Badge>
    ) : c.outletToday === 'within' ? (
      <Badge tone="success" size="sm" dot>
        Within
      </Badge>
    ) : null;

  return (
    <div>
      {rateDisplay}
      <Sub>
        {c.streakClean > 0 && <span className="text-success-600">{c.streakClean}d clean</span>}
        {c.streakClean > 0 && outlet && ' · '}
        {outlet}
      </Sub>
    </div>
  );
}

/** Contract runway: days to omEnd, year X/Y, remaining ₹. */
function RunwayCell({ r }: { r: PortfolioRow }) {
  const rw = r.contractRunway;
  if (!rw) return <Muted>{DASH}</Muted>;
  const daysLabel = rw.daysToEnd <= 90 ? 'text-warning-600' : '';
  return (
    <div className="text-xs whitespace-nowrap">
      <div className={cn('tabular font-medium', daysLabel)}>{fmtNum(rw.daysToEnd, 0)}d</div>
      <Sub>
        {rw.contractYear !== null && rw.totalYears !== null && (
          <span>
            Yr {rw.contractYear}/{rw.totalYears}
          </span>
        )}
        {rw.remainingValue !== null && (
          <>
            {rw.contractYear !== null && ' · '}
            {fmtCompact(rw.remainingValue * 1e6, { money: true })} left
          </>
        )}
      </Sub>
    </div>
  );
}

function SparkCell({ r }: { r: PortfolioRow }) {
  if (!r.spark || r.spark.length === 0) return <Muted>{DASH}</Muted>;
  return (
    <div className="w-[72px]">
      <Sparkline values={r.spark.map((s) => s.value)} height={28} />
    </div>
  );
}

function MaintenanceCell({ r }: { r: PortfolioRow }) {
  const m = r.maintenance;
  if (!m.enabled) return <Muted>Not enabled</Muted>;
  return (
    <div className="text-xs whitespace-nowrap">
      <div className="font-medium">
        <span className={cn('tabular', m.openBreakdowns > 0 ? 'text-ink-900' : 'text-success-600')}>
          {m.openBreakdowns} open
        </span>
        {m.criticalOpen > 0 && <span className="text-danger-600 ml-1">· {m.criticalOpen} critical</span>}
      </div>
      <Sub>
        {m.availabilityMtd !== null ? `${fmtPct(m.availabilityMtd * 100, 1)} available` : 'No equipment'}
        {m.longestOpenDays !== null && m.openBreakdowns > 0 && ` · oldest ${m.longestOpenDays}d`}
      </Sub>
    </div>
  );
}

function IssuesCell({ r }: { r: PortfolioRow }) {
  if (r.issues.critical === 0 && r.issues.warning === 0) {
    return r.health === 'inactive' ? (
      <Muted>{DASH}</Muted>
    ) : (
      <CircleCheck className="text-success-500 ml-auto size-4" aria-label="No issues" />
    );
  }
  return (
    <div className="flex justify-end gap-1">
      {r.issues.critical > 0 && (
        <Badge tone="danger" size="sm">
          {r.issues.critical}
        </Badge>
      )}
      {r.issues.warning > 0 && (
        <Badge tone="warning" size="sm">
          {r.issues.warning}
        </Badge>
      )}
    </div>
  );
}

const columns: Column<PortfolioRow>[] = [
  {
    key: 'name',
    header: 'Plant',
    sortKey: 'name',
    cell: (r) => {
      const h = HEALTH_META[r.health];
      return (
        <div className="flex min-w-[200px] items-center gap-3">
          <span title={h.label} className={cn('size-2.5 shrink-0 rounded-full ring-4', h.dot, h.ring)} />
          <div className="min-w-0">
            <div className={cn('truncate font-medium', canOpenPlant(r) ? 'text-ink-900' : 'text-ink-500')}>
              {r.name}
            </div>
            <div className="text-ink-400 mt-0.5 flex items-center gap-1.5 text-[11px] whitespace-nowrap">
              {r.code} · {r.type} · {fmtNum(r.capacityMld, 1)} MLD
              {r.accountState !== 'active' && <StatusBadge status={r.accountState} size="sm" />}
              {r.setupStatus !== 'live' && <StatusBadge status={r.setupStatus} size="sm" />}
            </div>
          </div>
        </div>
      );
    },
  },
  { key: 'logsheet', header: 'Logsheet', sortKey: 'logsheet', cell: (r) => <LogsheetCell r={r} /> },
  {
    key: 'variance',
    header: '₹ Variance',
    align: 'right',
    sortKey: 'variance',
    cell: (r) => <VarianceCell r={r} />,
  },
  { key: 'compliance', header: 'Compliance', cell: (r) => <ComplianceCell r={r} /> },
  {
    key: 'runway',
    header: 'Contract',
    cell: (r) => <RunwayCell r={r} />,
    hideBelow: 'lg',
  },
  { key: 'maintenance', header: 'Maintenance', cell: (r) => <MaintenanceCell r={r} />, hideBelow: 'md' },
  {
    key: 'spark',
    header: 'Trend',
    cell: (r) => <SparkCell r={r} />,
    hideBelow: 'lg',
  },
  { key: 'issues', header: 'Issues', align: 'right', sortKey: 'issues', cell: (r) => <IssuesCell r={r} /> },
];

const LOGSHEET_RANK: Record<PortfolioRow['logsheetStatus'], number> = {
  unavailable: 0,
  missing: 1,
  returned: 2,
  draft: 3,
  submitted: 4,
  corrected: 5,
  checked: 6,
  verified: 7,
  not_due: 8,
  not_live: 9,
};
const SORTERS: Record<string, (a: PortfolioRow, b: PortfolioRow) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  issues: (a, b) => urgency(a) - urgency(b),
  logsheet: (a, b) => LOGSHEET_RANK[a.logsheetStatus] - LOGSHEET_RANK[b.logsheetStatus],
  variance: (a, b) => (a.revenueVariance ?? -Infinity) - (b.revenueVariance ?? -Infinity),
};

/** One row per plant with ₹ variance, compliance, contract runway, sparkline, issues. */
export function PortfolioTable({
  rows,
  summary,
  loading,
  onOpen,
}: {
  rows: PortfolioRow[];
  summary: PortfolioSummary | undefined;
  loading: boolean;
  onOpen: (plantId: string) => void;
}) {
  const [filter, setFilter] = useStickyState<HealthFilter>('filter', 'all');
  const [search, setSearch] = useStickyState('search', '');
  const [sort, setSort] = useStickyState('sort', '-variance');

  const counts = useMemo(
    () => ({
      attention: rows.filter(needsAttention).length,
      ok: rows.filter((r) => r.health === 'ok').length,
      inactive: rows.filter((r) => r.health === 'inactive').length,
    }),
    [rows],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (q && !`${r.name} ${r.code} ${r.city ?? ''} ${r.type}`.toLowerCase().includes(q)) return false;
      if (filter === 'attention') return needsAttention(r);
      if (filter === 'ok') return r.health === 'ok';
      if (filter === 'inactive') return r.health === 'inactive';
      return true;
    });
    const desc = sort.startsWith('-');
    const cmp = SORTERS[sort.replace(/^-/, '')] ?? SORTERS.name!;
    return [...list].sort((a, b) => (desc ? cmp(b, a) : cmp(a, b)) || a.name.localeCompare(b.name));
  }, [rows, filter, search, sort]);

  const capacity = rows.reduce((a, r) => a + r.capacityMld, 0);
  const rev = summary?.revenueMtd;

  return (
    <Card>
      <CardHeader
        icon={<Factory />}
        title="Plants"
        subtitle={
          loading ? 'Loading…' : `${visible.length} of ${rows.length} shown · click a plant to open its dashboard`
        }
        action={null}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:w-64">
          <Input
            leading={<Search />}
            placeholder="Find a plant…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10"
          />
        </div>
        <Segmented
          size="sm"
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'all', label: 'All', count: rows.length },
            { value: 'attention', label: 'Needs attention', count: counts.attention },
            { value: 'ok', label: 'Healthy', count: counts.ok },
            { value: 'inactive', label: 'Not reporting', count: counts.inactive },
          ]}
        />
      </div>

      <DataTable
        columns={columns}
        rows={visible}
        rowKey={(r) => r.plantId}
        loading={loading}
        skeletonRows={4}
        sort={sort}
        onSortChange={setSort}
        onRowClick={(r) => canOpenPlant(r) && onOpen(r.plantId)}
        empty={
          <EmptyState
            compact
            icon={<Factory />}
            title={rows.length ? 'No plant matches' : 'No plants yet'}
            description={
              rows.length
                ? 'Change the filter or the search.'
                : 'Plants appear here once the platform team adds them to your account.'
            }
          />
        }
      />

      {!loading && summary && rows.length > 0 && (
        <div className="bg-canvas/70 rounded-inner mt-4 grid grid-cols-2 gap-x-6 gap-y-3 px-4 py-3 sm:grid-cols-4">
          <Total label="Total capacity" value={`${fmtNum(capacity, 1)} MLD`} hint={`${summary.plants} plants`} />
          <Total
            label="Logsheets"
            value={`${summary.logsheets.submitted} / ${summary.logsheets.expected}`}
            hint={
              summary.logsheets.expected === summary.logsheets.submitted
                ? 'All submitted'
                : `${summary.logsheets.missing} missing · ${summary.logsheets.draft + summary.logsheets.returned} pending`
            }
          />
          <Total
            label="Revenue (period)"
            value={rev ? fmtCompact(rev.act * 1e6, { money: true }) : DASH}
            hint={rev ? `of ${fmtCompact(rev.std * 1e6, { money: true })} standard` : 'No revenue data'}
          />
          <Total
            label="Open breakdowns"
            value={fmtNum(summary.breakdowns.open, 0)}
            hint={summary.breakdowns.critical ? `${summary.breakdowns.critical} critical` : 'None critical'}
            danger={summary.breakdowns.critical > 0}
          />
        </div>
      )}
    </Card>
  );
}

function Total({ label, value, hint, danger }: { label: string; value: string; hint: string; danger?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-ink-400 text-[11px] font-medium tracking-wider uppercase">{label}</div>
      <div className="text-ink-900 tabular mt-0.5 text-[15px] font-semibold">{value}</div>
      <div className={cn('truncate text-xs', danger ? 'text-danger-600' : 'text-ink-500')}>{hint}</div>
    </div>
  );
}

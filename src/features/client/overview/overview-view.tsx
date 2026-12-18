'use client';

import { AlertTriangle, CreditCard, Factory } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useMemo } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, Skeleton, Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { fmtCompact, fmtDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useQueryState } from '../company-filter';
import { useOverview } from '../engine-queries';
import type { ActionItem, BillingCard, OverviewPlant } from '../engine-types';
import { parseFilters, resolvePeriod, totalsOf, useAnalytics } from './analytics';
import { OverviewFilterBar } from './filters';
import { PortfolioSections } from './portfolio-sections';
import { PlantStatus, SummaryTable } from './sections';
import { BillingSummarySection } from '../om-billing/billing-summary';
import { useOmSummary } from '../om-billing/hooks';
import { GroupHead } from './cards';

function greeting(): string {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(new Date()),
  );
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// --- Submission chip colours ---
const CHIP_COLOURS: Record<OverviewPlant['expected']['status'], string> = {
  submitted: 'bg-success-100 text-success-700 hover:bg-success-200',
  corrected: 'bg-success-100 text-success-700 hover:bg-success-200',
  checked: 'bg-success-100 text-success-700 hover:bg-success-200',
  verified: 'bg-success-100 text-success-700 hover:bg-success-200',
  returned: 'bg-danger-100 text-danger-700 hover:bg-danger-200',
  draft: 'bg-warning-100 text-warning-700 hover:bg-warning-200',
  missing: 'bg-danger-100 text-danger-700 hover:bg-danger-200',
  not_due: 'bg-muted-bg text-ink-500 hover:bg-ink-100',
};

const LC_STATE_LABEL: Record<string, string> = {
  active: 'Active',
  grace: 'Grace period',
  read_only: 'Read-only',
  suspended: 'Suspended',
  terminated: 'Terminated',
  expired: 'Expired',
};

// --- One-liner summary ---
function SummaryLine({ o }: { o: { expectedDate: string; totals: { expected: number; submitted: number } } }) {
  const { expected, submitted } = o.totals;
  const missing = expected - submitted;
  if (expected === 0) return <p className="text-ink-600 text-sm">No logsheets are due yet.</p>;
  return (
    <p className="text-ink-700 text-[15px]">
      <span className="text-ink-900 font-semibold">
        {submitted} of {expected}
      </span>{' '}
      logsheets in for <span className="font-medium">{fmtDay(o.expectedDate)}</span>.
      {missing > 0 ? (
        <>
          {' '}
          <span className="text-danger-600 font-medium">
            {missing} plant{missing === 1 ? '' : 's'} need{missing === 1 ? 's' : ''} you.
          </span>
        </>
      ) : (
        <>
          {' '}
          <span className="text-success-600 font-medium">All submitted.</span>
        </>
      )}
    </p>
  );
}

// --- Submission chips row ---
function SubmissionChips({ plants, expectedDate }: { plants: OverviewPlant[]; expectedDate: string }) {
  const due = plants.filter((p) => p.expected.status !== 'not_due');
  if (due.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {due.map((p) => (
        <Link
          key={p.plantId}
          href={`/plants/${p.plantId}/logsheet/${expectedDate}`}
          className={cn(
            'rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
            CHIP_COLOURS[p.expected.status],
          )}
          title={`${p.name} · ${p.expected.status}`}
        >
          {p.code}
        </Link>
      ))}
    </div>
  );
}

// --- Action queue ---
function ActionQueue({ actions }: { actions: ActionItem[] }) {
  if (actions.length === 0) {
    return <EmptyState compact title="All clear" description="Nothing actionable right now." />;
  }
  return (
    <ul className="divide-line divide-y">
      {actions.slice(0, 8).map((a) => (
        <li key={a.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          <span
            className={cn(
              'mt-1 size-2 shrink-0 rounded-full',
              a.level === 'critical' ? 'bg-danger-500' : 'bg-warning-500',
            )}
          />
          <div className="min-w-0 flex-1">
            <p className="text-ink-900 text-sm font-medium">{a.title}</p>
            <p className="text-ink-500 mt-0.5 text-xs">{a.detail}</p>
          </div>
        </li>
      ))}
      {actions.length > 8 && <li className="text-ink-500 pt-3 text-xs font-medium">+{actions.length - 8} more</li>}
    </ul>
  );
}

// --- Billing card ---
function BillingCardView({ billing }: { billing: BillingCard }) {
  if (billing.state === 'active' && billing.overdueAmount === 0) return null;

  const parts: string[] = [];
  if (billing.daysToNextChange !== null && billing.nextState) {
    parts.push(
      `${LC_STATE_LABEL[billing.nextState] ?? billing.nextState} in ${billing.daysToNextChange} day${billing.daysToNextChange === 1 ? '' : 's'}`,
    );
  }
  if (billing.overdueAmount > 0) {
    parts.push(`${fmtCompact(billing.overdueAmount, { money: true })} overdue`);
  }

  const tone =
    billing.state === 'suspended' || billing.state === 'terminated'
      ? 'danger'
      : billing.state === 'read_only' || billing.state === 'expired'
        ? 'warning'
        : billing.overdueAmount > 0
          ? 'warning'
          : 'neutral';

  return (
    <Card
      className={cn(
        'border-l-4',
        tone === 'danger' && 'border-l-danger-500 bg-danger-50/50',
        tone === 'warning' && 'border-l-warning-500 bg-warning-50/50',
        tone === 'neutral' && 'border-l-brand-500',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <CreditCard
            className={cn(
              'mt-0.5 size-5 shrink-0',
              tone === 'danger' ? 'text-danger-500' : tone === 'warning' ? 'text-warning-500' : 'text-brand-500',
            )}
          />
          <div>
            <p className="text-ink-900 text-sm font-semibold">Account & billing</p>
            <p className="text-ink-600 mt-1 text-sm">{parts.length > 0 ? parts.join(' · ') : 'All dues cleared.'}</p>
          </div>
        </div>
        {billing.overdueAmount > 0 && (
          <Button asChild size="sm">
            <Link href="/billing">Pay now</Link>
          </Button>
        )}
      </div>
    </Card>
  );
}

/**
 * Company home: the portfolio overview. Reporting period + plant selection + dashboard sections decide the period
 * totals, the water quality, the plant cards and the summary table. Total and quality cards open a day-by-day popup;
 * plant cards open the plant report.
 * The day's logsheet status, billing and action queue stay below.
 */
export function OverviewView() {
  const { profile } = useClientAuth();
  const q = useOverview();
  const { get, set, sp } = useQueryState();
  const o = q.data;
  const f = useMemo(() => parseFilters(get), [get]);
  const period = useMemo(() => resolvePeriod(f.period), [f.period]);
  const a = useAnalytics(period.from, period.to);
  const omQuery = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to]);
  const omSummary = useOmSummary(omQuery);

  const meta = useMemo(() => new Map((o?.plants ?? []).map((p) => [p.plantId, p])), [o]);
  const options = useMemo(
    () =>
      (o?.plants ?? [])
        .filter((p) => p.setupStatus === 'live')
        .map((p) => ({ plantId: p.plantId, name: p.name, type: p.type })),
    [o],
  );
  const minDate = useMemo(
    () => (o?.plants ?? []).map((p) => p.misStart).sort()[0] ?? `${new Date().getFullYear() - 2}-01-01`,
    [o],
  );
  const selected = useMemo(
    () =>
      (a.data?.plants ?? []).filter(
        (p) => (f.type === 'all' || p.type === f.type) && (f.plant === 'all' || p.plantId === f.plant),
      ),
    [a.data, f.type, f.plant],
  );
  const totals = useMemo(() => totalsOf(selected), [selected]);
  const context = `Selected period · ${period.dates}`;

  /** Link of a card's report: the same filters plus what was clicked. */
  const open = useCallback(
    (kind: string, extra: Record<string, string> = {}) => {
      const next = new URLSearchParams(sp.toString());
      next.set('kind', kind);
      for (const [k, v] of Object.entries(extra)) next.set(k, v);
      return `/overview/detail?${next.toString()}`;
    },
    [sp],
  );

  const first = profile?.user.name.split(' ')[0] ?? '';

  return (
    <>
      <PageHeader
        title={`${greeting()}${first ? `, ${first}` : ''}`}
        subtitle={
          o
            ? `${profile?.tenant.displayName} · Portfolio overview · ${period.name} · ${period.dates}`
            : profile?.tenant.displayName
        }
        badge={a.isFetching && a.data ? <Spinner className="size-4" /> : undefined}
        actions={
          o && (
            <div className="flex flex-col gap-2 lg:items-end">
              <SummaryLine o={o} />
              <SubmissionChips plants={o.plants} expectedDate={o.expectedDate} />
            </div>
          )
        }
      />

      {q.isError && !o && (
        <Card>
          <EmptyState icon={<Factory />} title="The overview could not be loaded" description={errorMessage(q.error)} />
        </Card>
      )}

      {o && <OverviewFilterBar filters={f} plants={options} minDate={minDate} apply={(patch) => set(patch)} />}

      {(q.isLoading || (a.isLoading && !a.data)) && !q.isError ? (
        <div className="mt-6 space-y-4">
          <Skeleton className="rounded-card h-40" />
          <Skeleton className="rounded-card h-64" />
        </div>
      ) : a.isError && !a.data ? (
        <Card className="mt-6">
          <EmptyState
            icon={<Factory />}
            title="The period figures could not be loaded"
            description={errorMessage(a.error)}
            action={<Button onClick={() => void a.refetch()}>Try again</Button>}
          />
        </Card>
      ) : selected.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            icon={<Factory />}
            title="No plant matches"
            description={
              o?.plants.length ? 'Change the plant selection or the reporting period.' : 'No live plants yet.'
            }
          />
        </Card>
      ) : (
        <div className={cn('transition-opacity duration-300', a.isPlaceholderData && 'opacity-60')}>
          <PortfolioSections f={f} plants={selected} from={period.from} to={period.to} dates={period.dates} />
          <PlantStatus f={f} plants={selected} meta={meta} context={context} open={open} />
          <SummaryTable f={f} plants={selected} totals={totals} meta={meta} />

          {f.sections.includes('billing') && (
            <>
              <GroupHead
                title="Billing & Payment"
                text="O&M contract billing summary, aging and balance tracking"
              />
              <BillingSummarySection
                summary={omSummary.data}
                loading={omSummary.isLoading}
                error={omSummary.isError}
                showPlantBreakdown
                query={omQuery}
              />
            </>
          )}
        </div>
      )}

      {/* billing + action queue */}
      <div className="mt-2 grid items-start gap-6 xl:grid-cols-2">
        {o?.billing && <BillingCardView billing={o.billing} />}
        <Card>
          <CardHeader title="Action queue" subtitle="Things that need doing" icon={<AlertTriangle />} />
          {q.isLoading ? <Skeleton className="rounded-inner h-24" /> : <ActionQueue actions={o?.actions ?? []} />}
        </Card>
      </div>
    </>
  );
}

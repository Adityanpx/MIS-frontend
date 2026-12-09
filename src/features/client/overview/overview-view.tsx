'use client';

import {
  AlertTriangle,
  ArrowRight,
  CreditCard,
  Factory,
  Search,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/tabs';
import { errorMessage } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { fmtCompact, fmtDate, fmtDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useOverview } from '../engine-queries';
import type { ActionItem, BillingCard, OverviewPlant } from '../engine-types';
import { PlantCard } from './plant-card';

type Filter = 'all' | 'attention' | 'live' | 'setup';

function greeting(): string {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(new Date()),
  );
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const needsAttention = (p: OverviewPlant) =>
  p.alertCount.critical > 0 ||
  ['missing', 'draft', 'returned'].includes(p.expected.status) ||
  !['active'].includes(p.accountState);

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
function SummaryLine({ o }: { o: { expectedDate: string; totals: { expected: number; submitted: number; live: number } }; }) {
  const { expected, submitted, live } = o.totals;
  const missing = expected - submitted;
  if (expected === 0) return <p className="text-ink-600 text-sm">No logsheets are due yet.</p>;
  return (
    <p className="text-ink-700 text-[15px]">
      <span className="text-ink-900 font-semibold">{submitted} of {expected}</span> logsheets in for{' '}
      <span className="font-medium">{fmtDay(o.expectedDate)}</span>.
      {missing > 0
        ? <>{' '}<span className="text-danger-600 font-medium">{missing} plant{missing === 1 ? '' : 's'} need{missing === 1 ? 's' : ''} you.</span></>
        : <>{' '}<span className="text-success-600 font-medium">All submitted.</span></>
      }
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
    return (
      <EmptyState
        compact
        title="All clear"
        description="Nothing actionable right now."
      />
    );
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
      {actions.length > 8 && (
        <li className="text-ink-500 pt-3 text-xs font-medium">+{actions.length - 8} more</li>
      )}
    </ul>
  );
}

// --- Billing card ---
function BillingCardView({ billing }: { billing: BillingCard }) {
  if (billing.state === 'active' && billing.overdueAmount === 0) return null;

  const parts: string[] = [];
  if (billing.daysToNextChange !== null && billing.nextState) {
    parts.push(`${LC_STATE_LABEL[billing.nextState] ?? billing.nextState} in ${billing.daysToNextChange} day${billing.daysToNextChange === 1 ? '' : 's'}`);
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
    <Card className={cn(
      'border-l-4',
      tone === 'danger' && 'border-l-danger-500 bg-danger-50/50',
      tone === 'warning' && 'border-l-warning-500 bg-warning-50/50',
      tone === 'neutral' && 'border-l-brand-500',
    )}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <CreditCard className={cn(
            'mt-0.5 size-5 shrink-0',
            tone === 'danger' ? 'text-danger-500' : tone === 'warning' ? 'text-warning-500' : 'text-brand-500',
          )} />
          <div>
            <p className="text-ink-900 text-sm font-semibold">Account & billing</p>
            <p className="text-ink-600 mt-1 text-sm">
              {parts.length > 0 ? parts.join(' · ') : 'All dues cleared.'}
            </p>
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

/** Company home (PRD CA-01): one-liner, submission chips, action queue, billing card, short plant cards. */
export function OverviewView() {
  const { profile } = useClientAuth();
  const q = useOverview();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const o = q.data;

  const plants = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (o?.plants ?? []).filter((p) => {
      if (s && !`${p.name} ${p.code} ${p.city ?? ''}`.toLowerCase().includes(s)) return false;
      if (filter === 'attention') return needsAttention(p);
      if (filter === 'live') return p.setupStatus === 'live';
      if (filter === 'setup') return p.setupStatus === 'settings_pending';
      return true;
    });
  }, [o, filter, search]);

  const first = profile?.user.name.split(' ')[0] ?? '';

  return (
    <>
      <PageHeader
        title={`${greeting()}${first ? `, ${first}` : ''}`}
        subtitle={
          o
            ? `${profile?.tenant.displayName} · logsheets expected for ${fmtDate(o.expectedDate)}`
            : profile?.tenant.displayName
        }
        actions={
          <>
            <div className="w-56">
              <Input
                leading={<Search />}
                placeholder="Find a plant…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-10"
              />
            </div>
            <Segmented
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'all', label: 'All', count: o?.plants.length },
                { value: 'attention', label: 'Attention', count: o?.plants.filter(needsAttention).length },
                { value: 'live', label: 'Live' },
                { value: 'setup', label: 'Setup' },
              ]}
            />
          </>
        }
      />

      {q.isError && !o && (
        <Card>
          <EmptyState icon={<Factory />} title="The overview could not be loaded" description={errorMessage(q.error)} />
        </Card>
      )}

      {/* One-liner summary + submission chips */}
      {o && (
        <div className="space-y-3">
          <SummaryLine o={o} />
          <SubmissionChips plants={o.plants} expectedDate={o.expectedDate} />
        </div>
      )}

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {/* Plant cards grid */}
        <div>
          {q.isLoading ? (
            <div className="grid gap-6 md:grid-cols-2">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="rounded-card h-[220px]" />
              ))}
            </div>
          ) : plants.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Factory />}
                title={o?.plants.length ? 'No plant matches' : 'No plants yet'}
                description={
                  o?.plants.length
                    ? 'Change the filter or the search.'
                    : 'Plants appear here once the platform team adds them to your account.'
                }
              />
            </Card>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {plants.map((p) => (
                <PlantCard key={p.plantId} p={p} />
              ))}
            </div>
          )}
        </div>

        {/* Sidebar: billing card + action queue */}
        <div className="space-y-6">
          {o?.billing && <BillingCardView billing={o.billing} />}

          <Card>
            <CardHeader
              title="Action queue"
              subtitle="Things that need doing"
              icon={<AlertTriangle />}
            />
            {q.isLoading ? (
              <Skeleton className="rounded-inner h-24" />
            ) : (
              <ActionQueue actions={o?.actions ?? []} />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

'use client';

import {
  AlertCircle,
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  FilePenLine,
  FileSpreadsheet,
  PencilLine,
} from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Donut } from '@/components/charts/donut';
import { C } from '@/components/charts/theme';
import { StatCard } from '@/components/data/stat-card';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ProgressBar, Skeleton } from '@/components/ui/misc';
import { Tooltip } from '@/components/ui/popover';
import { Select } from '@/components/ui/select';
import { errorMessage } from '@/lib/api';
import { addDays, endOfMonth, todayIST } from '@/lib/dates';
import { fmtDate, fmtDateTime, fmtDay, fmtPct } from '@/lib/format';
import { cn } from '@/lib/utils';
import { weekday } from '../engine-ui';
import { usePlantDate } from '../plant-date';
import { usePlant } from '../plant-context';
import { ImportDialog } from './import-dialog';
import { useLogCalendarAll } from './queries';
import { BLOCK_REASON_TEXT, type CalendarDay, type DayStatus } from './types';

export const DAY_STYLE: Record<DayStatus, { tile: string; dot: string; label: string }> = {
  submitted: {
    tile: 'border-success-100 bg-success-50/70 hover:border-success-400',
    dot: 'bg-success-500',
    label: 'Submitted',
  },
  corrected: { tile: 'border-teal-500/25 bg-teal-50 hover:border-teal-500/60', dot: 'bg-teal-500', label: 'Corrected' },
  checked: { tile: 'border-brand-100 bg-brand-50 hover:border-brand-300', dot: 'bg-brand-500', label: 'Checked' },
  verified: {
    tile: 'border-purple-500/20 bg-purple-50 hover:border-purple-500/50',
    dot: 'bg-purple-500',
    label: 'Verified',
  },
  returned: { tile: 'border-danger-100 bg-danger-50 hover:border-danger-500', dot: 'bg-danger-500', label: 'Returned' },
  draft: { tile: 'border-warning-100 bg-warning-50 hover:border-warning-500', dot: 'bg-warning-500', label: 'Draft' },
  missing: {
    tile: 'border-dashed border-danger-500/45 bg-surface hover:bg-danger-50/60',
    dot: 'bg-danger-500',
    label: 'Missing',
  },
  future: { tile: 'border-line bg-canvas/60 text-ink-300', dot: 'bg-ink-200', label: 'Not open' },
  not_allowed: { tile: 'border-line bg-canvas/60 text-ink-300 dot-grid', dot: 'bg-ink-200', label: 'Closed' },
};
const DONE: DayStatus[] = ['submitted', 'corrected', 'checked', 'verified'];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Same cap as the API (CAL-ALL): ~6 years of days in one request. */
const HISTORY_MAX_DAYS = 2300;

function DayTile({ d, href, today }: { d: CalendarDay; href: string | null; today: boolean }) {
  const s = DAY_STYLE[d.status];
  const n = Number(d.date.slice(8));
  const body = (
    <div
      className={cn(
        'rounded-inner group relative flex h-full min-h-[76px] flex-col justify-between border p-2 transition-[border-color,background,box-shadow,transform] duration-200 sm:min-h-[92px] sm:p-2.5',
        s.tile,
        href && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgb(16_24_40/0.06)]',
        today && 'ring-brand-500 ring-2 ring-offset-2',
      )}
    >
      <div className="flex items-start justify-between">
        <span className={cn('tabular text-sm font-semibold sm:text-base', href ? 'text-ink-900' : 'text-ink-400')}>
          {n}
        </span>
        {DONE.includes(d.status) && <CheckCircle2 className="text-success-600 size-4 opacity-80" />}
        {d.status === 'draft' && <PencilLine className="text-warning-500 size-4" />}
        {d.status === 'missing' && <AlertCircle className="text-danger-500 size-4" />}
      </div>
      <div className="min-w-0">
        <span className="hidden items-center gap-1.5 text-[11px] font-semibold sm:inline-flex">
          <span className={cn('size-1.5 rounded-full', s.dot)} />
          <span className={cn(d.status === 'future' || d.status === 'not_allowed' ? 'text-ink-400' : 'text-ink-700')}>
            {s.label}
          </span>
        </span>
        {/* The person who submitted the day, not a plant: without "by" the bare name reads as a plant code. */}
        {d.submittedBy && (
          <p className="text-ink-400 hidden truncate text-[10px] xl:block">
            by <span className="text-ink-500">{d.submittedBy}</span>
          </p>
        )}
        <span className={cn('block size-1.5 rounded-full sm:hidden', s.dot)} />
      </div>
    </div>
  );
  const tip =
    d.reason && !DONE.includes(d.status)
      ? BLOCK_REASON_TEXT[d.reason]?.title
      : d.submittedAt
        ? `${s.label} by ${d.submittedBy ?? '—'} · ${fmtDateTime(d.submittedAt)}`
        : `${weekday(d.date)} ${fmtDate(d.date)} · ${s.label}`;
  return (
    <Tooltip content={tip}>
      {href ? (
        <Link href={href} aria-label={`${fmtDate(d.date)} — ${s.label}`} className="block h-full">
          {body}
        </Link>
      ) : (
        <div aria-label={`${fmtDate(d.date)} — ${s.label}`} className="h-full">
          {body}
        </div>
      )}
    </Tooltip>
  );
}

/** "Nov-2026" for a YYYY-MM month. */
const monthTitle = (m: string) => fmtDate(`${m}-01`).replace(/^\d{1,2}-/, '');

interface MonthGroup {
  month: string;
  days: CalendarDay[];
  done: number;
  due: number;
  missing: number;
}

/** One month of the history: sticky title with its own score, then the Mon–Sun grid. */
function MonthSection({ g, today, hrefFor }: { g: MonthGroup; today: string; hrefFor: (d: string) => string }) {
  const lead = (new Date(`${g.month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  const pct = g.due ? g.done / g.due : 1;
  return (
    <section id={`m-${g.month}`} className="scroll-mt-2">
      <div className="bg-surface/95 sticky top-0 z-[2] flex items-center justify-between gap-3 py-2.5 backdrop-blur">
        <h3 className="text-ink-900 text-sm font-semibold">{monthTitle(g.month)}</h3>
        <div className="flex items-center gap-3">
          {g.missing > 0 && <span className="text-danger-600 text-xs font-medium">{g.missing} missing</span>}
          <span className="text-ink-500 tabular text-xs">
            {g.done}/{g.due} submitted
          </span>
          <ProgressBar
            className="hidden w-20 sm:block"
            value={g.done}
            max={Math.max(g.due, 1)}
            tone={pct >= 1 ? 'success' : g.missing ? 'warning' : 'brand'}
            height={5}
          />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {Array.from({ length: lead }, (_, i) => (
          <div key={`e${i}`} />
        ))}
        {g.days.map((d) => {
          const open = d.status !== 'future' && d.status !== 'not_allowed';
          return <DayTile key={d.date} d={d} today={d.date === today} href={open ? hrefFor(d.date) : null} />;
        })}
      </div>
    </section>
  );
}

/**
 * The logsheet history (LOG-01/02): every day since the MIS start, newest month first, in one scrolling list —
 * who submitted what, what is missing, and where to continue. "Jump to month" scrolls to any month.
 */
export function LogsheetCalendar() {
  const { plant, can } = usePlant();
  const pd = usePlantDate('logsheet');
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const today = todayIST();
  const [importOpen, setImportOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  // whole history: MIS start → end of the current (or last O&M) month
  const to = endOfMonth(pd.max < plant.misStart ? plant.misStart : pd.max);
  const earliest = addDays(to, -(HISTORY_MAX_DAYS - 1));
  const from = plant.misStart < earliest ? earliest : plant.misStart;
  const q = useLogCalendarAll(plant.id, from, to);

  const groups = useMemo<MonthGroup[]>(() => {
    const m = new Map<string, CalendarDay[]>();
    for (const d of q.data ?? []) {
      const k = d.date.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), d]);
    }
    return [...m.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([month, days]) => {
        const count = (st: DayStatus[]) => days.filter((d) => st.includes(d.status)).length;
        const done = count(DONE);
        const missing = count(['missing']);
        return { month, days, done, missing, due: done + missing + count(['draft', 'returned']) };
      });
  }, [q.data]);

  const stats = useMemo(() => {
    const days = q.data ?? [];
    const count = (st: DayStatus[]) => days.filter((d) => st.includes(d.status)).length;
    const done = count(DONE);
    const missing = count(['missing']);
    const drafts = count(['draft']);
    const due = done + missing + drafts + count(['returned']);
    return { done, missing, drafts, due, corrected: count(['corrected']), pct: due ? done / due : 0 };
  }, [q.data]);

  // newest first: what to do now is at the top
  const attention = (q.data ?? [])
    .filter((d) => d.status === 'missing' || d.status === 'draft' || d.status === 'returned')
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const continueDay = attention.find((d) => d.status === 'draft') ?? attention[0];

  const jump = (month: string) => {
    const el = scroller.current?.querySelector<HTMLElement>(`#m-${month}`);
    if (el && scroller.current) scroller.current.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' });
    router.replace(`${pathname}?month=${month}`, { scroll: false });
  };

  // ?month= (links, "back" from a day): open the history at that month
  const qMonth = sp.get('month');
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !qMonth || groups.length === 0) return;
    const el = scroller.current?.querySelector<HTMLElement>(`#m-${qMonth}`);
    if (el && scroller.current) scroller.current.scrollTop = el.offsetTop - 8;
    jumped.current = true;
  }, [qMonth, groups.length]);

  return (
    <>
      <PageHeader
        title="Daily logsheet"
        subtitle={`${plant.name} · every day since ${fmtDate(from)} · saved as you type`}
        actions={
          <>
            {groups.length > 1 && (
              <div className="w-44">
                <Select
                  size="sm"
                  aria-label="Jump to month"
                  value={undefined}
                  placeholder="Jump to month"
                  onValueChange={jump}
                  options={groups.map((g) => ({
                    value: g.month,
                    label: monthTitle(g.month),
                    hint: g.missing ? `${g.missing} missing` : undefined,
                  }))}
                />
              </div>
            )}
            {can('logsheet.edit') && (
              <Button variant="secondary" onClick={() => setImportOpen(true)}>
                <FileSpreadsheet />
                Import Excel
              </Button>
            )}
            {continueDay && can('logsheet.edit') && (
              <Button asChild>
                <Link href={pd.hrefFor('logsheet', continueDay.date)}>
                  <FilePenLine />
                  {continueDay.status === 'draft' ? 'Continue' : 'Fill'} {fmtDay(continueDay.date)}
                </Link>
              </Button>
            )}
          </>
        }
      />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Submitted"
          icon={<CalendarCheck2 />}
          iconTone="success"
          value={stats.done}
          loading={q.isLoading}
          caption={`of ${stats.due} days due since ${fmtDate(from)}`}
        />
        <StatCard
          title="Missing"
          icon={<AlertCircle />}
          iconTone="danger"
          value={stats.missing}
          loading={q.isLoading}
          caption={stats.missing ? 'days without a logsheet' : 'nothing missing — well done'}
        />
        <StatCard
          title="Drafts"
          icon={<PencilLine />}
          iconTone="warning"
          value={stats.drafts}
          loading={q.isLoading}
          caption="started, not submitted yet"
        />
        <StatCard
          title="Completion"
          icon={<CheckCircle2 />}
          value={stats.pct * 100}
          format={(n) => fmtPct(n, 0)}
          loading={q.isLoading}
          caption="since the MIS start"
          footer={
            <ProgressBar
              value={stats.done}
              max={Math.max(stats.due, 1)}
              tone={stats.pct >= 1 ? 'success' : 'brand'}
              height={6}
            />
          }
        />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader
            title="All days"
            subtitle={`${groups.length} month${groups.length === 1 ? '' : 's'} · newest first · scroll for older days`}
            action={
              <div className="hidden flex-wrap gap-3 md:flex">
                {(['submitted', 'corrected', 'draft', 'missing', 'future'] as DayStatus[]).map((st) => (
                  <span key={st} className="text-ink-500 inline-flex items-center gap-1.5 text-xs">
                    <span className={cn('size-2 rounded-full', DAY_STYLE[st].dot)} />
                    {DAY_STYLE[st].label}
                  </span>
                ))}
              </div>
            }
          />
          {q.isError ? (
            <EmptyState
              icon={<AlertCircle />}
              title="Could not load the logsheet history"
              description={errorMessage(q.error)}
              action={<Button onClick={() => void q.refetch()}>Try again</Button>}
            />
          ) : (
            <>
              <div className="border-line grid grid-cols-7 gap-1.5 border-b pb-2 sm:gap-2.5">
                {WEEK.map((w) => (
                  <div key={w} className="text-ink-400 text-center text-[11px] font-medium tracking-wider uppercase">
                    {w}
                  </div>
                ))}
              </div>
              <div
                ref={scroller}
                className="scrollbar-thin relative -mr-2 max-h-[min(72vh,760px)] space-y-6 overflow-y-auto pr-2 pb-2"
              >
                {q.isLoading ? (
                  <div className="grid grid-cols-7 gap-1.5 pt-10 sm:gap-2.5">
                    {Array.from({ length: 35 }, (_, i) => (
                      <Skeleton key={i} className="rounded-inner h-[76px] sm:h-[92px]" />
                    ))}
                  </div>
                ) : (
                  groups.map((g, i) => (
                    <motion.div
                      key={g.month}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: Math.min(i, 3) * 0.06 }}
                    >
                      <MonthSection g={g} today={today} hrefFor={(d) => pd.hrefFor('logsheet', d)} />
                    </motion.div>
                  ))
                )}
                {!q.isLoading && groups.length > 0 && (
                  <p className="text-ink-400 pt-2 text-center text-xs">
                    MIS started on {fmtDate(plant.misStart)}
                    {from > plant.misStart ? ` · showing the last ${HISTORY_MAX_DAYS} days` : ''}
                  </p>
                )}
              </div>
            </>
          )}
        </Card>

        <div className="space-y-6 lg:sticky lg:top-6">
          <Card>
            <CardHeader title="Since MIS start" subtitle={`${stats.done} of ${stats.due} days complete`} />
            {q.isLoading ? (
              <Skeleton className="mx-auto size-[170px] rounded-full" />
            ) : (
              <Donut
                size={170}
                legend={false}
                centre={fmtPct(stats.pct * 100, 0)}
                centreLabel="complete"
                data={[
                  { label: 'Submitted', value: stats.done - stats.corrected, color: C.success },
                  { label: 'Corrected', value: stats.corrected, color: C.teal },
                  { label: 'Draft', value: stats.drafts, color: C.warning },
                  { label: 'Missing', value: stats.missing, color: C.danger },
                ].filter((x) => x.value > 0)}
              />
            )}
          </Card>
          <Card>
            <CardHeader
              title="Needs attention"
              subtitle={attention.length ? `${attention.length} day(s) · newest first` : 'All caught up'}
            />
            {attention.length === 0 ? (
              <EmptyState
                compact
                icon={<CheckCircle2 />}
                title="Nothing pending"
                description="Every open day since the MIS start has a logsheet."
              />
            ) : (
              <ul className="scrollbar-thin -mr-2 max-h-[360px] space-y-1.5 overflow-y-auto pr-2">
                {attention.map((d) => (
                  <li key={d.date}>
                    <Link
                      href={pd.hrefFor('logsheet', d.date)}
                      className="hover:bg-canvas group flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors"
                    >
                      <span className={cn('size-2 rounded-full', DAY_STYLE[d.status].dot)} />
                      <span className="text-ink-900 tabular flex-1 text-[13px] font-medium">
                        {weekday(d.date)} {fmtDate(d.date)}
                      </span>
                      <span className="text-ink-500 text-xs">{DAY_STYLE[d.status].label}</span>
                      <ChevronRight className="text-ink-300 group-hover:text-ink-700 size-4 transition-colors" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

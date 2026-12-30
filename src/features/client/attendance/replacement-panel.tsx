'use client';

import { Download, Repeat, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DateField } from '@/components/date/date-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { errorMessage } from '@/lib/api';
import { todayIST } from '@/lib/dates';
import { fmtDate, fmtMoney0, fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAttendanceWrite } from './hooks';
import { addDaysIso, ATTENDANCE_STATUSES, calendarDays, candidatesOn, monthLabel, pad2, payDays, proratedPay } from './logic';
import type { RegisterData, RegisterRow } from './types';

const OTHER = '__other__';
const th = 'bg-brand-800 border-b border-brand-700 px-2.5 py-2 text-center text-xs font-semibold whitespace-nowrap text-white';
const td = 'border-line border-b px-2.5 py-1.5';

/** Replacement history, the "record a replacement" form and the month's salary sheet. */
export function ReplacementPanel({
  data, rows, month, plantId, plantName, canWrite, dirty,
}: {
  data: RegisterData;
  /** Register rows with unsaved attendance applied. */
  rows: RegisterRow[];
  month: string;
  plantId: string;
  plantName: string;
  canWrite: boolean;
  dirty: boolean;
}) {
  return (
    <div className="space-y-6">
      {canWrite && <ReplacementForm data={data} plantId={plantId} />}
      <History data={data} plantId={plantId} canWrite={canWrite} />
      <SalarySheet data={data} rows={rows} month={month} plantId={plantId} plantName={plantName} canWrite={canWrite} dirty={dirty} />
    </div>
  );
}

/* ------------------------------------------------------------------ form */

function ReplacementForm({ data, plantId }: { data: RegisterData; plantId: string }) {
  const write = useAttendanceWrite();
  const today = todayIST();
  const [from, setFrom] = useState<string | null>(today);
  const [last, setLast] = useState<string | null>(null);
  const [slot, setSlot] = useState('');
  const [name, setName] = useState('');
  const [post, setPost] = useState('');
  const [custom, setCustom] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const end = last ?? (from ? addDaysIso(from, -1) : '');
  const candidates = useMemo(() => (end ? candidatesOn(data.assignments, end) : []), [data.assignments, end]);
  const chosen = candidates.some((c) => String(c.slot) === slot) ? slot : '';
  const finalPost = post === OTHER ? custom.trim() : post;

  const submit = async () => {
    setErr(null);
    if (!chosen || !from || name.trim().length < 2 || !finalPost) return setErr('Select the existing staff and enter a valid date, new name and designation.');
    if (!window.confirm('Record this replacement? Attendance after the previous staff member’s last day is archived and cleared for the new employee.')) return;
    try {
      await write.mutateAsync({
        method: 'post', plantId, path: '/replacements',
        body: { category: data.category, slot: Number(chosen), name: name.trim(), post: finalPost, from, ...(last ? { last } : {}) },
        done: 'Replacement recorded.',
      });
      setName('');
      setPost('');
      setCustom('');
      setLast(null);
      setSlot('');
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  return (
    <Card className="p-4 sm:p-5">
      <h3 className="text-ink-900 text-base font-semibold">Record a Replacement</h3>
      <p className="text-ink-500 mt-0.5 text-xs">Link the departing employee and the new employee to the same staff slot.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <fieldset className="border-line space-y-3 rounded-2xl border p-4">
          <legend className="text-brand-600 px-1.5 text-sm font-semibold">Previous staff</legend>
          <Field label="Previous staff name">
            <Select
              value={chosen || undefined}
              onValueChange={setSlot}
              placeholder={candidates.length ? 'Select staff' : 'No assigned staff on this date'}
              options={candidates.map((c) => ({ value: String(c.slot), label: `${pad2(c.slot)} · ${c.name} · ${c.post || 'Designation not entered'}` }))}
              disabled={!candidates.length}
            />
          </Field>
          <Field label="Last working date" hint="Optional. Leave blank if they worked until the day before the new start date.">
            <DateField value={last} onChange={setLast} min="2025-04-01" max={today} clearable />
          </Field>
        </fieldset>
        <fieldset className="border-line space-y-3 rounded-2xl border p-4">
          <legend className="text-brand-600 px-1.5 text-sm font-semibold">New staff</legend>
          <Field label="Full name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter employee name" />
          </Field>
          <Field label="Designation">
            <Select
              value={post || undefined}
              onValueChange={setPost}
              placeholder="Select designation"
              options={[...data.designations.map((d) => ({ value: d, label: d })), { value: OTHER, label: 'Other designation' }]}
            />
          </Field>
          {post === OTHER && (
            <Field label="New designation">
              <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Enter designation" />
            </Field>
          )}
          <Field label="First working date">
            <DateField value={from} onChange={setFrom} min="2025-04-01" max={today} />
          </Field>
        </fieldset>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-500 text-xs">Attendance after the previous employee’s last day is archived and reassigned.</p>
        <Button onClick={() => void submit()} loading={write.isPending} disabled={!candidates.length}>
          <Repeat /> Record Replacement
        </Button>
      </div>
      {err && <p className="text-danger-600 mt-2 text-sm">{err}</p>}
    </Card>
  );
}

/* ------------------------------------------------------------------ history */

function History({ data, plantId, canWrite }: { data: RegisterData; plantId: string; canWrite: boolean }) {
  const write = useAttendanceWrite();
  const [post, setPost] = useState('');
  const changes = data.assignments
    .filter((a) => a.replacesFrom)
    .sort((a, b) => b.from.localeCompare(a.from))
    .filter((a) => !post || a.post === post);
  const latestOf = (slot: number) => data.assignments.filter((a) => a.slot === slot).sort((a, b) => b.from.localeCompare(a.from))[0];
  const previousOf = (a: (typeof data.assignments)[number]) =>
    data.assignments.find((x) => x.slot === a.slot && x.from === a.replacesFrom);

  const undo = (slot: number) => {
    if (!window.confirm('Undo the latest replacement and restore its archived attendance? Attendance entered for the replacement will be removed.')) return;
    write.mutate(
      { method: 'post', plantId, path: '/replacements/undo', body: { category: data.category, slot }, done: 'Replacement undone.' },
      { onError: (e) => toast.error(errorMessage(e)) },
    );
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <h3 className="text-ink-900 text-base font-semibold">Replacement history</h3>
        <Field label="Designation" className="w-56">
          <Select
            size="sm"
            value={post || '__all__'}
            onValueChange={(v) => setPost(v === '__all__' ? '' : v)}
            options={[{ value: '__all__', label: 'All designations' }, ...data.designations.map((d) => ({ value: d, label: d }))]}
          />
        </Field>
      </div>
      <div className="border-line scrollbar-thin overflow-auto rounded-xl border">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr>
              {['First working date', 'Slot', 'Previous staff', 'New staff', 'Designation', 'Correction'].map((h) => (
                <th key={h} className={th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {changes.length === 0 ? (
              <tr><td colSpan={6} className={cn(td, 'text-ink-500 text-center')}>{post ? 'No replacements for this designation.' : 'No replacements recorded.'}</td></tr>
            ) : (
              changes.map((a) => (
                <tr key={a.id} className="even:bg-brand-50/40">
                  <td className={td}>{fmtDate(a.from)}</td>
                  <td className={cn(td, 'text-center')}>{pad2(a.slot)}</td>
                  <td className={td}>{previousOf(a)?.name ?? '—'}</td>
                  <td className={td}>{a.name}</td>
                  <td className={td}>{a.post}</td>
                  <td className={cn(td, 'text-center')}>
                    {canWrite && latestOf(a.slot)?.id === a.id && (
                      <Button size="xs" variant="secondary" onClick={() => undo(a.slot)} disabled={write.isPending}>
                        <Undo2 /> Undo latest
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ salary */

function SalarySheet({
  data, rows, month, plantId, plantName, canWrite, dirty,
}: {
  data: RegisterData;
  rows: RegisterRow[];
  month: string;
  plantId: string;
  plantName: string;
  canWrite: boolean;
  dirty: boolean;
}) {
  const write = useAttendanceWrite();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const policy = data.policy;
  const paid = rows.filter((r) => !r.vacant && r.assignmentId);
  const rateOf = (r: RegisterRow): number | null => {
    const e = edits[r.assignmentId!];
    if (e !== undefined) return e === '' ? null : Number(e);
    return r.monthlySalary;
  };
  const pay = (r: RegisterRow) => {
    const rate = rateOf(r);
    return rate === null || !Number.isFinite(rate) ? null : proratedPay(rate, payDays(r, policy), month);
  };
  const total = paid.reduce((n, r) => n + (pay(r) ?? 0), 0);
  const anyAbsent = rows.some((r) => r.totals.Absent > 0);

  const setPolicy = (patch: Partial<typeof policy>) =>
    write.mutate(
      { method: 'put', plantId, path: '/pay-policy', body: { category: data.category, month, ...policy, ...patch } },
      { onError: (e) => toast.error(errorMessage(e)) },
    );

  const saveSalaries = () => {
    const items = Object.entries(edits).map(([assignmentId, v]) => ({ assignmentId, monthlySalary: v === '' ? null : Number(v) }));
    if (items.some((i) => i.monthlySalary !== null && !Number.isFinite(i.monthlySalary)))
      return toast.error('Enter the monthly salary as a number.');
    write.mutate(
      { method: 'put', plantId, path: '/salaries', body: { category: data.category, month, items }, done: 'Salaries saved.' },
      { onSuccess: () => setEdits({}), onError: (e) => toast.error(errorMessage(e)) },
    );
  };

  const exportCsv = () => {
    const head = ['Plant', 'Category', 'Month', 'Slot', 'Staff name', 'Designation', 'From', 'To', ...ATTENDANCE_STATUSES, 'Unmarked', 'Payable days', 'Calendar days', 'Monthly salary INR', 'Estimated pay INR'];
    const lines = [head];
    for (const r of paid) {
      const rate = rateOf(r);
      lines.push([
        plantName, data.category, month, pad2(r.slot), r.name, r.post, fmtDate(r.dates[0]), fmtDate(r.dates.at(-1)),
        ...ATTENDANCE_STATUSES.map((s) => String(r.totals[s])), String(r.unmarked), String(payDays(r, policy)),
        String(calendarDays(month)), rate === null ? '' : String(rate), pay(r) === null ? '' : String(pay(r)),
      ]);
    }
    const csv = lines.map((l) => l.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `Salary-Attendance-${data.category}-${month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-ink-900 text-base font-semibold">Monthly salary calculations · {monthLabel(month)}</h3>
          <p className="text-ink-500 mt-0.5 max-w-3xl text-xs">
            Estimated pay = monthly salary × payable days ÷ {calendarDays(month)} calendar days. The current month shows pay accrued through today.
            Verify the attendance before paying salaries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={exportCsv} disabled={!paid.length}>
            <Download /> Salary Summary (CSV)
          </Button>
          {canWrite && (
            <Button size="sm" onClick={saveSalaries} loading={write.isPending} disabled={!Object.keys(edits).length}>
              Save Salaries
            </Button>
          )}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-x-6 gap-y-2">
        <label className="text-ink-700 flex items-center gap-2 text-[13px]">
          <Switch checked={policy.leavePaid} onCheckedChange={(v) => setPolicy({ leavePaid: v })} disabled={!canWrite} aria-label="On-Leave days are paid" />
          On-Leave days are paid
        </label>
        <label className="text-ink-700 flex items-center gap-2 text-[13px]">
          <Switch checked={policy.weekOffPaid} onCheckedChange={(v) => setPolicy({ weekOffPaid: v })} disabled={!canWrite} aria-label="Week-Off days are paid" />
          Week-Off days are paid
        </label>
        {dirty && <span className="text-warning-600 text-xs">Unsaved attendance changes are included in these figures.</span>}
      </div>

      <div className="border-line scrollbar-thin overflow-auto rounded-xl border">
        <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr>
              {['Slot', 'Staff name', 'Designation', 'Service dates'].map((h) => <th key={h} className={th}>{h}</th>)}
              {ATTENDANCE_STATUSES.map((s) => (
                <th key={s} className={cn(th, s === 'Absent' && anyAbsent && 'text-danger-100')}>{s}</th>
              ))}
              {['Unmarked', 'Payable days', 'Monthly salary (₹)', 'Estimated pay'].map((h) => <th key={h} className={th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {paid.length === 0 ? (
              <tr><td colSpan={13} className={cn(td, 'text-ink-500 text-center')}>No staff in this month.</td></tr>
            ) : (
              paid.map((r) => {
                const e = pay(r);
                const value = edits[r.assignmentId!] ?? (r.monthlySalary === null ? '' : String(r.monthlySalary));
                return (
                  <tr key={r.key} className="even:bg-brand-50/40">
                    <td className={cn(td, 'text-center')}>{pad2(r.slot)}</td>
                    <td className={td}>{r.name}</td>
                    <td className={td}>{r.post}</td>
                    <td className={cn(td, 'whitespace-nowrap')}>{fmtDate(r.dates[0])} – {fmtDate(r.dates.at(-1))}</td>
                    {ATTENDANCE_STATUSES.map((s) => (
                      <td key={s} className={cn(td, 'tabular text-center', s === 'Absent' && r.totals[s] > 0 && 'text-danger-600 font-bold')}>{r.totals[s]}</td>
                    ))}
                    <td className={cn(td, 'tabular text-center')}>{r.unmarked}</td>
                    <td className={cn(td, 'tabular text-center font-semibold')}>{payDays(r, policy)}</td>
                    <td className={cn(td, 'w-36')}>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={!canWrite}
                        value={value}
                        placeholder={r.salaryInherited ? 'carried over' : '₹ / month'}
                        aria-label={`Monthly salary for ${r.name}`}
                        onChange={(ev) => setEdits((x) => ({ ...x, [r.assignmentId!]: ev.target.value }))}
                        className="border-line bg-canvas focus:border-brand-500 focus:ring-brand-500/12 tabular h-8 w-full rounded-full border px-3 text-right text-[13px] focus:ring-4 focus:outline-none disabled:opacity-60"
                      />
                    </td>
                    <td className={cn(td, 'tabular text-right font-semibold')}>{e === null ? '—' : fmtMoney0(e)}</td>
                  </tr>
                );
              })
            )}
          </tbody>
          {paid.length > 0 && (
            <tfoot>
              <tr className="bg-brand-100 font-semibold">
                <td colSpan={12} className={cn(td, 'text-right')}>Total estimated pay</td>
                <td className={cn(td, 'tabular text-right')}>{fmtMoney0(total)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="text-ink-500 mt-2 text-xs">Staff counted: {fmtNum(paid.length, 0)}</p>
    </div>
  );
}

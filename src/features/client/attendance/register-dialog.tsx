'use client';

import { CheckCheck, FileSpreadsheet, Save, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DateField } from '@/components/date/date-field';
import { MonthNav } from '@/components/date/date-nav';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Segmented } from '@/components/ui/tabs';
import { errorMessage } from '@/lib/api';
import { todayIST } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { ExcelPanel } from './excel-panel';
import { useAttendanceAccess, useAttendanceWrite, useRegister } from './hooks';
import {
  ATTENDANCE_STATUSES,
  CATEGORY_TITLE,
  STATUS_CODE,
  STATUS_TONE,
  rowNumber,
} from './logic';
import { ReplacementPanel } from './replacement-panel';
import type { AttendanceStatus, RegisterData, RegisterRow, StaffCategory } from './types';

export interface PlantOption {
  plantId: string;
  name: string;
}
type View = 'register' | 'staff' | 'excel';
/** Unsaved cell changes: 'slot|date' → the new status ('' clears the mark). */
export type Draft = Record<string, AttendanceStatus | ''>;

const CATEGORIES: StaffCategory[] = ['Payroll', 'FTC', 'TP'];
const CODES: Array<[AttendanceStatus | '', string]> = [['', '—'], ...ATTENDANCE_STATUSES.map((s): [AttendanceStatus, string] => [s, STATUS_CODE[s]])];

/** The register's rows with the unsaved changes applied, so totals and pay follow what is on screen. */
export function applyDraft(rows: RegisterRow[], draft: Draft): RegisterRow[] {
  if (!Object.keys(draft).length) return rows;
  return rows.map((r) => {
    if (r.vacant) return r;
    const cells: RegisterRow['cells'] = {};
    const totals = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, 0])) as RegisterRow['totals'];
    let unmarked = 0;
    for (const d of r.dates) {
      const k = `${r.slot}|${d}`;
      const st = k in draft ? draft[k]! || null : (r.cells[d] ?? null);
      cells[d] = st;
      if (st) totals[st]++;
      else unmarked++;
    }
    return { ...r, cells, totals, unmarked };
  });
}

export function AttendanceRegisterDialog({
  open,
  onOpenChange,
  plants,
  plantId: initialPlant,
  category: initialCategory,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  plants: PlantOption[];
  plantId?: string;
  category: StaffCategory;
}) {
  const canWriteOn = useAttendanceAccess();
  const [plantId, setPlantId] = useState(initialPlant ?? plants[0]?.plantId ?? '');
  const [category, setCategory] = useState<StaffCategory>(initialCategory);
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const [view, setView] = useState<View>('register');
  const [draft, setDraft] = useState<Draft>({});
  const [adding, setAdding] = useState(false);
  const save = useAttendanceWrite();

  useEffect(() => {
    if (!open) return;
    setPlantId(initialPlant ?? plants[0]?.plantId ?? '');
    setCategory(initialCategory);
    setMonth(todayIST().slice(0, 7));
    setView('register');
    setDraft({});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open, initialPlant, initialCategory]);

  const q = useRegister(plantId, category, month, open);
  const data = q.data;
  const canWrite = canWriteOn(plantId);
  const dirty = Object.keys(draft).length;
  const plantName = plants.find((p) => p.plantId === plantId)?.name ?? '';
  const rows = useMemo(() => applyDraft(data?.rows ?? [], draft), [data, draft]);

  /** Moving to another plant, category or month keeps nothing half-saved. */
  const leave = (go: () => void) => {
    if (!dirty || window.confirm('Discard the unsaved attendance changes?')) {
      setDraft({});
      go();
    }
  };
  const close = (o: boolean) => {
    if (o) return onOpenChange(true);
    if (!dirty || window.confirm('Discard the unsaved attendance changes?')) {
      setDraft({});
      onOpenChange(false);
    }
  };

  const mark = (slot: number, date: string, status: AttendanceStatus | '') => {
    const key = `${slot}|${date}`;
    const row = data?.rows.find((r) => r.slot === slot && r.dates.includes(date));
    const saved = row?.cells[date] ?? '';
    setDraft((d) => {
      const next = { ...d };
      if (status === saved) delete next[key];
      else next[key] = status;
      return next;
    });
  };

  const fillPresent = () => {
    setDraft((d) => {
      const next = { ...d };
      for (const r of data?.rows ?? []) {
        if (r.vacant) continue;
        for (const date of r.dates) {
          const key = `${r.slot}|${date}`;
          if (!(key in next) && !r.cells[date]) next[key] = 'Present';
        }
      }
      return next;
    });
  };

  const persist = async () => {
    const marks = Object.entries(draft).map(([key, status]) => {
      const [slot, date] = key.split('|') as [string, string];
      return { slot: Number(slot), date, status: status || null };
    });
    try {
      for (let i = 0; i < marks.length; i += 4000)
        await save.mutateAsync({
          method: 'put', plantId, path: '/marks', body: { category, marks: marks.slice(i, i + 4000) },
          done: i + 4000 >= marks.length ? `${CATEGORY_TITLE[category]} attendance saved.` : undefined,
        });
      setDraft({});
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const plantOptions = plants.map((p) => ({ value: p.plantId, label: p.name }));
  const header = (
    <div className="flex flex-wrap items-end gap-3">
      {plants.length > 1 && (
        <Field label="Plant" className="w-56">
          <Select size="sm" value={plantId} onValueChange={(v) => leave(() => setPlantId(v))} options={plantOptions} />
        </Field>
      )}
      <Field label="Staff category" className="w-64">
        <Select
          size="sm"
          value={category}
          onValueChange={(v) => leave(() => setCategory(v as StaffCategory))}
          options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_TITLE[c] }))}
        />
      </Field>
      <div>
        <p className="text-ink-700 mb-1.5 text-[13px] font-medium">Month</p>
        <MonthNav
          value={month}
          onChange={(m) => leave(() => setMonth(m))}
          min="2025-04"
          max={todayIST().slice(0, 7)}
        />
      </div>
      <Segmented
        size="sm"
        className="ml-auto"
        value={view}
        onChange={setView}
        items={[
          { value: 'register', label: 'Attendance Register' },
          { value: 'staff', label: 'Staff Replacement & Salary' },
          { value: 'excel', label: 'Excel Export / Import' },
        ]}
      />
    </div>
  );

  return (
    <Modal
      open={open}
      onOpenChange={close}
      size="3xl"
      title="Attendance Register"
      description={`${CATEGORY_TITLE[category]}${plantName ? ` · ${plantName}` : ''}`}
      icon={<CheckCheck />}
    >
      {header}

      <div className="mt-4">
        {q.isLoading && !data ? (
          <Skeleton className="rounded-card h-72" />
        ) : q.isError && !data ? (
          <EmptyState
            title="The register could not be loaded"
            description={errorMessage(q.error)}
            action={<Button onClick={() => void q.refetch()}>Try again</Button>}
          />
        ) : data ? (
          view === 'register' ? (
            <RegisterGrid
              data={data}
              rows={rows}
              draft={draft}
              canWrite={canWrite}
              dirty={dirty}
              saving={save.isPending}
              onMark={mark}
              onFill={fillPresent}
              onSave={() => void persist()}
              onAdd={() => setAdding(true)}
              plantId={plantId}
            />
          ) : view === 'staff' ? (
            <ReplacementPanel data={data} rows={rows} month={month} plantId={plantId} plantName={plantName} canWrite={canWrite} dirty={dirty > 0} />
          ) : (
            <ExcelPanel
              data={data}
              rows={rows}
              plantName={plantName}
              canWrite={canWrite}
              onStage={(entries) => {
                setDraft((d) => {
                  const next = { ...d };
                  for (const e of entries) {
                    const row = data.rows.find((r) => r.slot === e.slot && r.dates.includes(e.date));
                    const saved = row?.cells[e.date] ?? '';
                    if (e.status === saved) delete next[`${e.slot}|${e.date}`];
                    else next[`${e.slot}|${e.date}`] = e.status;
                  }
                  return next;
                });
                setView('register');
              }}
            />
          )
        ) : null}
      </div>

      <AddStaffModal
        open={adding}
        onOpenChange={setAdding}
        plantId={plantId}
        category={category}
        month={month}
        designations={data?.designations ?? []}
      />
    </Modal>
  );
}

/* ------------------------------------------------------------------ the monthly grid */

function RegisterGrid({
  data, rows, draft, canWrite, dirty, saving, onMark, onFill, onSave, onAdd, plantId,
}: {
  data: RegisterData;
  rows: RegisterRow[];
  draft: Draft;
  canWrite: boolean;
  dirty: number;
  saving: boolean;
  onMark: (slot: number, date: string, status: AttendanceStatus | '') => void;
  onFill: () => void;
  onSave: () => void;
  onAdd: () => void;
  plantId: string;
}) {
  const write = useAttendanceWrite();
  const editIdentity = (assignmentId: string, patch: { name?: string; post?: string }) =>
    write.mutate(
      { method: 'patch', plantId, path: `/staff/${assignmentId}`, body: patch },
      { onError: (e) => toast.error(errorMessage(e)) },
    );
  const head = 'bg-brand-800 sticky top-0 z-[3] border-b border-brand-700 px-1 py-2 text-center text-xs font-semibold text-white';
  const stick = 'sticky z-[2] bg-surface';
  const hasUnmarked = rows.some((r) => !r.vacant && r.unmarked > 0);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="text-ink-500 text-xs">
          {ATTENDANCE_STATUSES.map((s) => `${STATUS_CODE[s]} ${s}`).join(' · ')} · — Unmarked
        </p>
        {canWrite && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={onAdd}>
              <UserPlus /> Add Staff
            </Button>
            <Button size="sm" variant="secondary" onClick={onFill} disabled={!hasUnmarked}>
              <CheckCheck /> Mark unmarked days Present
            </Button>
            <Button size="sm" onClick={onSave} loading={saving} disabled={!dirty}>
              <Save /> Save {dirty ? `(${dirty})` : ''}
            </Button>
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet />}
          title="No staff in this register yet"
          description={canWrite ? 'Add the staff of this category to start marking attendance.' : 'No staff have been added yet.'}
          action={canWrite ? <Button onClick={onAdd}><UserPlus /> Add Staff</Button> : undefined}
        />
      ) : (
        <div className="border-line scrollbar-thin max-h-[62vh] overflow-auto rounded-xl border">
          <table className="border-separate border-spacing-0 text-[13px]" style={{ minWidth: 380 + data.dates.length * 46 }}>
            <thead>
              <tr>
                <th className={cn(head, 'left-0 w-[46px]', 'sticky')}>Slot</th>
                <th className={cn(head, 'left-[46px] w-[170px] text-left pl-2')}>Staff name</th>
                <th className={cn(head, 'left-[216px] w-[150px] text-left pl-2')}>Designation</th>
                {data.dates.map((d) => (
                  <th key={d} className={cn(head, 'w-[46px]')} title={d}>{d.slice(-2)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className={cn('even:bg-brand-50/40', r.vacant && 'opacity-70')}>
                  <th scope="row" className={cn(stick, 'border-line left-0 border-b px-1 text-center font-semibold')}>
                    {rowNumber(data.category, i, r.slot)}
                  </th>
                  <td className={cn(stick, 'border-line left-[46px] border-b px-1')}>
                    {r.vacant || !r.assignmentId || !canWrite ? (
                      <span className={cn('block px-2 py-1.5', r.vacant && 'text-ink-500 italic')}>{r.name}</span>
                    ) : (
                      <IdentityInput value={r.name} label={`Name of slot ${r.slot}`} onCommit={(name) => editIdentity(r.assignmentId!, { name })} />
                    )}
                  </td>
                  <td className={cn(stick, 'border-line left-[216px] border-b px-1')}>
                    {r.vacant || !r.assignmentId || !canWrite ? (
                      <span className="block px-2 py-1.5">{r.post}</span>
                    ) : (
                      <IdentityInput value={r.post} label={`Designation of slot ${r.slot}`} onCommit={(post) => editIdentity(r.assignmentId!, { post })} />
                    )}
                  </td>
                  {data.dates.map((d) => {
                    if (!r.dates.includes(d)) return <td key={d} className="border-line text-ink-300 border-b text-center">—</td>;
                    const key = `${r.slot}|${d}`;
                    const value = r.cells[d] ?? '';
                    return (
                      <td key={d} className="border-line border-b px-0.5 py-1 text-center">
                        {r.vacant ? (
                          <span className="text-ink-300">—</span>
                        ) : (
                          <select
                            value={value}
                            disabled={!canWrite}
                            aria-label={`${r.name}, ${d}`}
                            onChange={(e) => onMark(r.slot, d, e.target.value as AttendanceStatus | '')}
                            className={cn(
                              'h-8 w-[38px] cursor-pointer appearance-none rounded-md border text-center text-xs font-semibold focus:ring-2 focus:ring-brand-500/30 focus:outline-none disabled:cursor-default',
                              value ? STATUS_TONE[value] : 'border-line bg-surface text-ink-400',
                              key in draft && 'ring-2 ring-brand-400',
                            )}
                          >
                            {CODES.map(([s, c]) => (
                              <option key={c} value={s}>{c}</option>
                            ))}
                          </select>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** A name or designation that saves when the user leaves the box. */
function IdentityInput({ value, label, onCommit }: { value: string; label: string; onCommit: (v: string) => void }) {
  return (
    <input
      key={value}
      defaultValue={value}
      aria-label={label}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v && v !== value) onCommit(v);
        else e.target.value = value;
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="focus:border-brand-500 focus:ring-brand-500/12 hover:border-line w-full rounded-md border border-transparent bg-transparent px-2 py-1.5 focus:ring-4 focus:outline-none"
    />
  );
}

/* ------------------------------------------------------------------ add staff */

function AddStaffModal({
  open, onOpenChange, plantId, category, month, designations,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  plantId: string;
  category: StaffCategory;
  month: string;
  designations: string[];
}) {
  const write = useAttendanceWrite();
  const today = todayIST();
  const firstOfMonth = `${month}-01` > today ? today : `${month}-01`;
  const [name, setName] = useState('');
  const [post, setPost] = useState('');
  const [from, setFrom] = useState<string | null>(firstOfMonth);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setName('');
      setPost('');
      setFrom(firstOfMonth);
      setErr(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when opened
  }, [open]);

  const submit = async () => {
    if (name.trim().length < 2 || !post.trim() || !from) return setErr('Enter the name, the designation and the first working date.');
    try {
      await write.mutateAsync({
        method: 'post', plantId, path: '/staff',
        body: { category, name: name.trim(), post: post.trim(), from },
        done: 'Staff member added.',
      });
      onOpenChange(false);
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Add Staff"
      description={`A new ${CATEGORY_TITLE[category]} position.`}
      icon={<UserPlus />}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => void submit()} loading={write.isPending}>Add Staff</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Full name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter employee name" />
        </Field>
        <Field label="Designation" required>
          <Input value={post} onChange={(e) => setPost(e.target.value)} list="att-designations" placeholder="e.g. Operator" />
          <datalist id="att-designations">
            {designations.map((d) => <option key={d} value={d} />)}
          </datalist>
        </Field>
        <Field label="First working date" required>
          <DateField value={from} onChange={setFrom} min="2025-04-01" max={today} />
        </Field>
        {err && <p className="text-danger-600 text-sm">{err}</p>}
      </div>
    </Modal>
  );
}

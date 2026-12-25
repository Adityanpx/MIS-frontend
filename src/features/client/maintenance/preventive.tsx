'use client';

import { Fragment, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { Input, inputClass } from '@/components/ui/input';
import { errorMessage } from '@/lib/api';
import { todayIST } from '@/lib/dates';
import { exportExcel, exportPdf } from './export';
import { usePermissions, useSave } from './hooks';
import { dmy, FREQUENCIES, label, missedRows, PM_STATES, pmSchedule, type PmRow } from './logic';
import type { Frequency, PmState } from './types';
import { Choose, F, formGrid, Pill, Small, Table, textareaClass } from './ui';
import type { PmMetric, ViewProps } from './views';

const TONE = { scheduled: 'blue', in_progress: 'amber', completed: 'green', cancelled: 'grey', overdue: 'red' } as const;

/** Planned actions falling inside the reporting period. */
export const pmInPeriod = (data: ViewProps['data'], range: ViewProps['range']) =>
  pmSchedule(data.pmTasks, data.pmUpdates, range.to).filter((r) => r.due >= range.from);

export function pmFilter(rows: PmRow[], metric: PmMetric): PmRow[] {
  if (metric === 'completed') return rows.filter((r) => r.status === 'completed');
  if (metric === 'upcoming') return rows.filter((r) => r.status === 'scheduled' && r.due >= todayIST());
  if (metric === 'overdue') return rows.filter((r) => r.shown === 'overdue');
  return metric === 'all' || metric === 'rate' ? rows.filter((r) => r.status !== 'cancelled') : rows;
}

export function PmRegisterView({ data }: ViewProps) {
  const many = data.plants.length > 1;
  const groups = [...new Set(data.pmTasks.map((t) => t.equipmentName))];
  return (
    <div className="space-y-3">
      <p className="text-ink-500 text-xs">{data.pmTasks.length} tasks · {groups.length} equipment groups</p>
      <Table head={['Name of Part', 'Action to be Taken', 'Schedule', 'Responsibility', ...(many ? ['Plant Name'] : [])]} empty="No preventive tasks yet. Use Add Equipment or Copy Source Plan.">
        {groups.map((g) => (
          <Fragment key={g}>
            <tr><td colSpan={many ? 5 : 4} className="bg-brand-50 text-ink-900 font-bold">{g}</td></tr>
            {data.pmTasks.filter((t) => t.equipmentName === g).map((t) => (
              <tr key={t.id}>
                <td>{t.part}</td><td>{t.action}</td><td>{label(t.frequency)}</td><td>{t.owner}</td>
                {many && <td>{data.plants.find((p) => p.id === t.plantId)?.name}</td>}
              </tr>
            ))}
          </Fragment>
        ))}
      </Table>
    </div>
  );
}

export function PmPlanView({ data, range, metric, go }: ViewProps & { metric: PmMetric }) {
  const can = usePermissions();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const many = data.plants.length > 1;
  const plantName = (id: string) => data.plants.find((p) => p.id === id)?.name ?? '—';
  const missed = useMemo(() => (metric === 'missed' ? missedRows(data.pmTasks, data.pmUpdates, range.from, range.to) : []), [data, range, metric]);
  const base: PmRow[] = metric === 'missed' ? missed : pmFilter(pmInPeriod(data, range), metric);
  const rows = base
    .filter((r) => !status || r.shown === status)
    .filter((r) => !q.trim() || [r.actionId, r.task.equipmentName, r.task.equipmentTag, r.task.part, r.task.action, r.owner, plantName(r.task.plantId), dmy(r.due)]
      .join(' ').toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.task.equipmentName.localeCompare(b.task.equipmentName) || a.due.localeCompare(b.due) || a.task.seq - b.task.seq);
  const groups = [...new Set(rows.map((r) => r.task.equipmentName))];
  const head = metric === 'missed'
    ? [...(many ? ['Plant Name'] : []), 'Previous Due', 'Next Due', 'Part / Action', 'Status', 'Completed On', 'Action']
    : ['Planned Date', 'Action ID', 'Name of Part', 'Action to Be Taken', 'Responsibility', ...(many ? ['Plant Name'] : []), 'Frequency', 'Status', 'Action'];
  const shownStatus = (r: PmRow) => (metric === 'missed' ? ((r as PmRow & { late: boolean }).late ? 'Completed Late' : 'Missed') : label(r.shown));
  const plantCell = (r: PmRow) => (many ? [plantName(r.task.plantId)] : []);
  const cells = (r: PmRow) => (metric === 'missed'
    ? [...plantCell(r), dmy(r.due), dmy((r as PmRow & { nextDue: string }).nextDue), `${r.task.part}\n${r.task.action}\n${r.actionId}`, shownStatus(r), dmy(r.completedOn)]
    : [dmy(r.due), r.actionId, r.task.part, r.task.action, r.owner, ...plantCell(r), label(r.task.frequency), shownStatus(r)]);
  const sections = () => groups.map((g) => ({ heading: g, head: head.slice(0, -1), rows: rows.filter((r) => r.task.equipmentName === g).map(cells) }));

  return (
    <div className="space-y-3">
      <p className="text-ink-500 text-xs">
        {metric === 'missed' ? 'Next due date in the reporting period, plus unresolved earlier misses' : `${dmy(range.from)} to ${dmy(range.to)}`} · {rows.length} actions
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" className={`${inputClass} max-w-64`} placeholder="Search actions" value={q} onChange={(e) => setQ(e.target.value)} />
        {metric !== 'missed' && (
          <div className="w-44">
            <Choose value={status} placeholder="All statuses" onChange={setStatus} options={['scheduled', 'in_progress', 'overdue', 'completed', 'cancelled'].map((v) => ({ value: v, label: label(v) }))} />
          </div>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {metric !== 'all' && <Button variant="secondary" onClick={() => go({ kind: 'pmPlan', metric: 'all' })}>All Actions</Button>}
          {data.plants.some((p) => can.works(p.id)) && (
            <>
              <Button variant="secondary" onClick={() => go({ kind: 'pmNew' })}>Add Equipment</Button>
              <Button variant="secondary" onClick={() => go({ kind: 'pmCopy' })}>Copy Source Plan</Button>
            </>
          )}
          <Button variant="secondary" disabled={!rows.length} onClick={() => exportExcel('PM Plan', sections())}>Export Excel</Button>
          <Button variant="secondary" disabled={!rows.length} onClick={() => exportPdf('PM Plan', sections())}>Export PDF</Button>
        </div>
      </div>
      <Table head={head} minWidth={1000} empty="No matching actions.">
        {groups.map((g) => (
          <Fragment key={g}>
            <tr><td colSpan={head.length} className="bg-brand-50 text-ink-900 font-bold">{g}</td></tr>
            {rows.filter((r) => r.task.equipmentName === g).map((r) => {
              const values = cells(r);
              const statusAt = values.indexOf(shownStatus(r));
              return (
                <tr key={r.key}>
                  {values.map((v, i) => (
                    <td key={i} className={v.includes('\n') ? 'whitespace-pre-line' : i === 0 ? 'font-bold whitespace-nowrap' : 'whitespace-nowrap'}>
                      {i === statusAt ? <Pill tone={metric === 'missed' ? (v === 'Missed' ? 'red' : 'green') : TONE[r.shown]}>{v}</Pill> : v}
                    </td>
                  ))}
                  <td>{can.works(r.task.plantId) && <Small onClick={() => go({ kind: 'pmEdit', key: r.key })}>Update</Small>}</td>
                </tr>
              );
            })}
          </Fragment>
        ))}
      </Table>
    </div>
  );
}

export function PmEditView({ data, range, id, go }: ViewProps & { id: string }) {
  const save = useSave();
  const through = range.to > todayIST() ? range.to : todayIST();
  const row = useMemo(() => pmSchedule(data.pmTasks, data.pmUpdates, through).find((r) => r.key === id), [data, through, id]);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({
    status: row?.status ?? ('scheduled' as PmState), completedOn: row?.completedOn ?? '', owner: row?.owner ?? '', notes: row?.notes ?? '',
  });
  if (!row) return null;
  const back = () => go({ kind: 'pmPlan', metric: 'all' });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await save.mutateAsync({
        method: 'put', plantId: row!.task.plantId, path: '/pm/actions', done: 'PM action saved',
        body: { taskId: row!.task.id, due: row!.due, ...f, completedOn: f.status === 'completed' ? f.completedOn || todayIST() : null },
      });
      back();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  const fixed = (v: string) => <input className={inputClass} readOnly disabled value={v} />;

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-ink-500 text-xs">{row.actionId} · {data.plants.find((p) => p.id === row.task.plantId)?.name}</p>
      <div className={formGrid}>
        <F label="Equipment Group">{fixed(row.task.equipmentName)}</F>
        <F label="Name of Part">{fixed(row.task.part)}</F>
        <F label="Action">{fixed(row.task.action)}</F>
        <F label="Planned Date">{fixed(dmy(row.due))}</F>
        <F label="Status">
          <Choose value={f.status} options={PM_STATES.map((v) => ({ value: v, label: label(v) }))}
            onChange={(v) => setF((s) => ({ ...s, status: v as PmState, completedOn: v === 'completed' && !s.completedOn ? todayIST() : s.completedOn }))} />
        </F>
        <F label="Completed On"><Input type="date" max={todayIST()} disabled={f.status !== 'completed'} value={f.completedOn} onChange={(e) => setF((s) => ({ ...s, completedOn: e.target.value }))} /></F>
        <F label="Responsibility"><Input required value={f.owner} onChange={(e) => setF((s) => ({ ...s, owner: e.target.value }))} /></F>
        <F label="Notes" wide><textarea className={textareaClass} value={f.notes} onChange={(e) => setF((s) => ({ ...s, notes: e.target.value }))} /></F>
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={back}>Back to Plan</Button>
        <Button type="submit" loading={save.isPending}>Save Update</Button>
      </div>
    </form>
  );
}

const blank = () => ({ part: '', action: '', frequency: 'weekly' as Frequency, firstDue: todayIST(), owner: 'Maintenance Team' });

export function PmNewView({ data, go }: ViewProps) {
  const can = usePermissions();
  const save = useSave();
  const plants = data.plants.filter((p) => can.works(p.id));
  const [plantId, setPlantId] = useState(plants[0]?.id ?? '');
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [rows, setRows] = useState(() => Array.from({ length: 5 }, blank));
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const set = (i: number, k: keyof ReturnType<typeof blank>, v: string) => setRows((all) => all.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const actions = rows.filter((r) => r.part.trim() || r.action.trim());
    if (actions.some((r) => !r.part.trim() || !r.action.trim() || !r.firstDue || !r.owner.trim())) {
      return setError('Complete the part, action, date and responsibility for each entered row.');
    }
    if (!actions.length) return setError('Enter an equipment name and at least one complete action.');
    try {
      await save.mutateAsync({ method: 'post', plantId, path: '/pm/equipment', body: { name, tag: tag || null, actions }, done: 'Equipment added to the PM plan' });
      setAdded(name);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (added) {
    return (
      <div className="space-y-4">
        <h3 className="text-ink-900 text-[15px] font-bold">Equipment Added</h3>
        <p className="text-ink-600 text-[13px]">{added} is now part of the preventive maintenance plan.</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => go({ kind: 'pmRegister' })}>View PM Register</Button>
          <Button variant="secondary" onClick={() => go({ kind: 'pmPlan', metric: 'all' })}>View PM Plan</Button>
          <Button variant="secondary" onClick={() => { setAdded(null); setName(''); setTag(''); setRows(Array.from({ length: 5 }, blank)); }}>Add Equipment</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className={formGrid}>
        {plants.length > 1 && <F label="Plant Name"><Choose value={plantId} onChange={setPlantId} options={plants.map((p) => ({ value: p.id, label: p.name }))} /></F>}
        <F label="Equipment Name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></F>
        <F label="Equipment Tag Number">
          <Input list="pm-tags" placeholder="Optional tag number" value={tag} onChange={(e) => setTag(e.target.value)} />
          <datalist id="pm-tags">{data.equipment.filter((x) => x.plantId === plantId).map((x) => <option key={x.id} value={x.tag}>{x.type}</option>)}</datalist>
        </F>
      </div>
      <div className="flex items-center justify-between">
        <h3 className="text-ink-900 text-[15px] font-bold">PM Actions</h3>
        <Small disabled={rows.length >= 5} onClick={() => setRows((all) => [...all, blank()])}>Add Action</Small>
      </div>
      <Table head={['Name of Part', 'Action to Be Taken', 'Frequency', 'First Planned Date', 'Responsibility', '']} empty="" minWidth={900}>
        {rows.map((r, i) => (
          <tr key={i}>
            <td><Input aria-label="Name of Part" placeholder="Part or component" value={r.part} onChange={(e) => set(i, 'part', e.target.value)} /></td>
            <td><Input aria-label="Action to be Taken" placeholder="Action to be taken" value={r.action} onChange={(e) => set(i, 'action', e.target.value)} /></td>
            <td className="w-36"><Choose value={r.frequency} onChange={(v) => set(i, 'frequency', v)} options={FREQUENCIES.map((v) => ({ value: v, label: label(v) }))} /></td>
            <td className="w-44"><Input aria-label="First Planned Date" type="date" value={r.firstDue} onChange={(e) => set(i, 'firstDue', e.target.value)} /></td>
            <td><Input aria-label="Responsibility" value={r.owner} onChange={(e) => set(i, 'owner', e.target.value)} /></td>
            <td><Small onClick={() => setRows((all) => all.filter((_, j) => j !== i))}>Remove</Small></td>
          </tr>
        ))}
      </Table>
      <p className="text-ink-500 text-xs">Enter up to 5 actions. Blank rows are skipped. Each action repeats according to its frequency.</p>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => go({ kind: 'pmPlan', metric: 'all' })}>Back to Plan</Button>
        <Button type="submit" loading={save.isPending} disabled={!plantId}>Save Equipment</Button>
      </div>
    </form>
  );
}

export function PmCopyView({ data, go }: ViewProps) {
  const can = usePermissions();
  const save = useSave();
  const plants = data.plants.filter((p) => can.works(p.id));
  const [plantId, setPlantId] = useState(plants[0]?.id ?? '');
  const [startDate, setStartDate] = useState(todayIST());
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const r = await save.mutateAsync({ method: 'post', plantId, path: '/pm/source-plan', body: { startDate }, done: 'Source plan copied' });
      if (r.added === 0) return setError('This plant already has every task of the source plan.');
      go({ kind: 'pmPlan', metric: 'all' });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-ink-600 text-[13px]">
        Adds the standard plan (sewage transfer pumps, air blowers, centrifuge machines) to a plant as scheduled actions.
        Existing copies are skipped. Review equipment applicability before copying.
      </p>
      <div className={formGrid}>
        <F label="Destination Plant"><Choose value={plantId} onChange={setPlantId} options={plants.map((p) => ({ value: p.id, label: p.name }))} /></F>
        <F label="First Planned Date"><Input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} /></F>
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => go({ kind: 'pmPlan', metric: 'all' })}>Back to Plan</Button>
        <Button type="submit" loading={save.isPending} disabled={!plantId}>Copy Plan</Button>
      </div>
    </form>
  );
}

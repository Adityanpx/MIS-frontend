'use client';

import { Fragment, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { Input, inputClass } from '@/components/ui/input';
import { errorMessage } from '@/lib/api';
import { todayIST } from '@/lib/dates';
import { fmtNum } from '@/lib/format';
import { exportExcel, exportPdf, type ExportSection } from './export';
import { usePermissions, useSave } from './hooks';
import {
  ACTION_STATES, ACTION_TYPES, actionsFor, BREAKDOWN_STATES, CATEGORIES, code, costOf, dmy, healthOf, hoursOf,
  IMPACT_LABEL, incidentsFor, isClosed, isOpenAction, label, nowLocal, PRIORITIES, type Metric,
} from './logic';
import type { ActionState, Breakdown, BreakdownState, FollowUp, Priority } from './types';
import { Choose, F, formGrid, Pill, Section, Small, Table, Tag, textareaClass } from './ui';
import type { View, ViewProps } from './views';

const opts = (values: readonly string[]) => values.map((v) => ({ value: v, label: label(v) }));
const rupees = (v: number) => `₹ ${fmtNum(v, 0)}`;
const healthTone = { Overdue: 'red', 'Due soon': 'amber', 'On track': 'blue', Completed: 'green', Cancelled: 'grey' } as const;

function lookups(data: ViewProps['data']) {
  const equipment = new Map(data.equipment.map((e) => [e.id, e]));
  const breakdowns = new Map(data.breakdowns.map((b) => [b.id, b]));
  const plants = new Map(data.plants.map((p) => [p.id, p.name]));
  return { equipment, breakdowns, plant: (id: string) => plants.get(id) ?? '—' };
}

/** Incidents reported in the chosen period. */
export const inPeriod = (data: ViewProps['data'], range: ViewProps['range']) =>
  data.breakdowns.filter((b) => b.startedAt.slice(0, 10) >= range.from && b.startedAt.slice(0, 10) <= range.to);
export const actionsOf = (actions: FollowUp[], rows: Breakdown[]) => {
  const ids = new Set(rows.map((r) => r.id));
  return actions.filter((a) => ids.has(a.breakdownId));
};

/* ------------------------------------------------------------------ card details */

export function DetailView({ data, range, metric, sub, go }: ViewProps & { metric: Metric; sub: string | null }) {
  const L = lookups(data);
  const rows = inPeriod(data, range);
  const isActions = metric === 'overdue';
  const isCost = metric === 'cost';
  const head = isActions
    ? ['Action ID', 'Incident ID', 'Action', 'Owner', 'Due date', 'Status']
    : isCost
      ? ['Incident ID', 'Failure start', 'Equipment', 'Status', 'Parts Cost (₹)', 'Labour Cost (₹)', 'Other Cost (₹)', 'Selected Amount (₹)']
      : ['Incident ID', 'Failure start', 'Equipment', 'Priority', 'Status', 'Restored', 'Downtime (h)', 'Cost (₹)'];

  const sections = data.plants.map((plant) => {
    const mine = rows.filter((r) => r.plantId === plant.id);
    let body: Array<{ id: string; breakdownId: string; cells: string[] }>;
    if (isActions) {
      body = actionsFor(sub, actionsOf(data.actions, mine)).map((a) => ({
        id: a.id, breakdownId: a.breakdownId,
        cells: [code('ACT', a.number), code('BD', L.breakdowns.get(a.breakdownId)?.number ?? 0), a.description, a.owner, dmy(a.dueDate), healthOf(a)],
      }));
    } else {
      body = incidentsFor(metric, sub, mine).map((r) => {
        const tag = L.equipment.get(r.equipmentId)?.tag ?? '—';
        const picked = sub === 'Parts' ? r.partsCost : sub === 'Labour' ? r.labourCost : sub === 'Other' ? r.otherCost : costOf(r);
        return {
          id: r.id, breakdownId: r.id,
          cells: isCost
            ? [code('BD', r.number), dmy(r.startedAt), tag, label(r.status), rupees(r.partsCost), rupees(r.labourCost), rupees(r.otherCost), rupees(picked)]
            : [code('BD', r.number), dmy(r.startedAt), tag, label(r.priority), label(r.status), dmy(r.restoredAt), fmtNum(hoursOf(r), 0), rupees(costOf(r))],
        };
      });
    }
    return { heading: plant.name, body };
  }).filter((s) => s.body.length > 0);

  const out: ExportSection[] = sections.map((s) => ({ heading: s.heading, head, rows: s.body.map((r) => r.cells) }));
  const title = sub ?? 'Breakdown details';
  const shutdown = metric === 'incidents' && sub === 'Plants affected';
  const counts: string[][] = shutdown ? sections.map((s) => [s.heading, String(s.body.length)]) : [];
  const countHead = ['Plant Name', 'Full Shutdown Breakdowns'];
  if (shutdown && counts.length) out.unshift({ heading: 'Plants affected', head: countHead, rows: counts });

  return (
    <div className="space-y-4">
      <p className="text-ink-500 text-xs">Tracker records · {dmy(range.from)} to {dmy(range.to)}</p>
      {sections.length === 0 && <Table head={head} empty="No records found for the selected plants and dates.">{[]}</Table>}
      {shutdown && counts.length > 0 && (
        <Table blocks head={countHead} empty="" minWidth={420}>
          {counts.map(([plant, n]) => <tr key={plant}><td>{plant}</td><td>{n}</td></tr>)}
        </Table>
      )}
      {sections.map((s) => (
        <Section key={s.heading} title={s.heading}>
          <Table blocks head={[...head, 'Details']} empty="">
            {s.body.map((r) => (
              <tr key={r.id}>
                {r.cells.map((c, i) => <td key={i}>{c}</td>)}
                <td>
                  <Small onClick={() => go(isActions
                    ? { kind: 'actionRead', id: r.id, back: { kind: 'detail', metric, sub } }
                    : { kind: 'incidentRead', id: r.breakdownId, back: { kind: 'detail', metric, sub } })}>
                    Details
                  </Small>
                </td>
              </tr>
            ))}
          </Table>
        </Section>
      ))}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={!out.length} onClick={() => exportExcel(title, out)}>Export Excel</Button>
        <Button variant="secondary" disabled={!out.length} onClick={() => exportPdf(title, out)}>Export PDF</Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ read-only details */

function Facts({ title, rows }: { title: string; rows: Array<[string, string]> }) {
  return (
    <Section tone="blue" title={title}>
      <dl className="mt-2 grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-ink-500 text-[11px]">{k}</dt>
            <dd className="text-[13px] font-semibold break-words whitespace-pre-wrap text-[#17465a]">{v || '—'}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

const actionFacts = (a: FollowUp): Array<[string, string]> => [
  ['Action', a.description], ['Owner', a.owner], ['Due Date', dmy(a.dueDate)], ['Status', label(a.status)],
  ['Action Type', label(a.type)], ['Completed On', dmy(a.completedOn)],
];

export function IncidentReadView({ data, id, back, go }: ViewProps & { id: string; back: View }) {
  const L = lookups(data);
  const b = L.breakdowns.get(id);
  if (!b) return null;
  const e = L.equipment.get(b.equipmentId);
  const actions = data.actions.filter((a) => a.breakdownId === b.id);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Tag>Plant Name · {L.plant(b.plantId)}</Tag>
        <Tag quiet>Incident ID · {code('BD', b.number)}</Tag>
      </div>
      <Facts title="Equipment Details" rows={[
        ['Equipment Name', e?.type ?? ''], ['Equipment Tag Number', e?.tag ?? ''], ['Equipment Serial Number', e?.serial ?? ''],
        ['Area', e?.area ?? ''], ['Criticality', e ? label(e.criticality) : ''],
      ]} />
      <Facts title="Breakdown Reporting" rows={[
        ['Failure Start', dmy(b.startedAt)], ['Status', label(b.status)], ['Priority', label(b.priority)],
        ['Category', label(b.category)], ['Production Impact', IMPACT_LABEL[b.impact] ?? b.impact],
      ]} />
      <Facts title="Repair Details" rows={[
        ['Repair Started', dmy(b.repairStartedAt)], ['Repair Finished', dmy(b.repairFinishedAt)], ['Work Order Number', b.workOrder ?? ''],
        ["Contractor's Name", b.contractor ?? ''], ['Root Cause', b.rootCause ?? ''], ['Repair Performed', b.repairPerformed ?? ''],
      ]} />
      <Facts title="Costs" rows={[
        ['Parts Cost', rupees(b.partsCost)], ['Labour Cost', rupees(b.labourCost)], ['Other Cost', rupees(b.otherCost)], ['Total Cost', rupees(costOf(b))],
      ]} />
      <Facts title="Incident Closer" rows={[['Status', label(b.status)], ['Restored At', dmy(b.restoredAt)]]} />
      {actions.length === 0 && <Section tone="blue" title="Follow-Up Actions" hint="No follow-up actions recorded.">{null}</Section>}
      {actions.map((a) => <Facts key={a.id} title={`Follow-Up Action ${code('ACT', a.number)}`} rows={actionFacts(a)} />)}
      <div className="flex justify-end"><Button variant="secondary" onClick={() => go(back)}>Back</Button></div>
    </div>
  );
}

export function ActionReadView({ data, id, back, go }: ViewProps & { id: string; back: View }) {
  const L = lookups(data);
  const a = data.actions.find((x) => x.id === id);
  if (!a) return null;
  const b = L.breakdowns.get(a.breakdownId);
  return (
    <div className="space-y-3">
      <Facts title="Action Details" rows={[
        ['Action ID', code('ACT', a.number)], ['Incident ID', b ? code('BD', b.number) : ''], ['Plant Name', L.plant(a.plantId)],
        ...actionFacts(a), ['Due Status', healthOf(a)],
      ]} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => go(back)}>Back</Button>
        {b && <Button onClick={() => go({ kind: 'incidentRead', id: b.id, back: { kind: 'actionRead', id, back } })}>View Incident Details</Button>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ status update */

export function StatusView({ data, go }: ViewProps) {
  const L = lookups(data);
  const can = usePermissions();
  const open = data.breakdowns.filter((b) => !isClosed(b));
  const actions = data.actions.filter(isOpenAction);
  const many = data.plants.length > 1;
  const stats: Array<[string, number, boolean]> = [
    ['Open Breakdowns', open.length, false], ['Open Follow-Up Actions', actions.length, false],
    ['Overdue Actions', actions.filter((a) => healthOf(a) === 'Overdue').length, true],
  ];
  return (
    <div className="space-y-4">
      <p className="text-ink-500 text-xs">Open items from the start of plant O&amp;M, across the selected plants.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map(([text, n, bad]) => (
          <div key={text} className="border-line rounded-2xl border p-4">
            <p className="text-ink-600 text-[13px]">{text}</p>
            <p className={bad && n ? 'text-danger-600 text-2xl font-extrabold' : 'text-ink-900 text-2xl font-extrabold'}>{n}</p>
          </div>
        ))}
      </div>
      <Section title="Open Breakdowns" hint="View details to record progress or completion.">
        <Table blocks head={['Failure Start', 'Incident', ...(many ? ['Plant Name'] : []), 'Equipment Name', 'Equipment Tag Number', 'Status', 'Update']} empty="No open breakdowns recorded.">
          {open.map((b) => (
            <tr key={b.id}>
              <td>{dmy(b.startedAt)}</td>
              <td>{code('BD', b.number)}</td>
              {many && <td>{L.plant(b.plantId)}</td>}
              <td>{L.equipment.get(b.equipmentId)?.type}</td>
              <td>{L.equipment.get(b.equipmentId)?.tag}</td>
              <td><Pill tone="blue">{label(b.status)}</Pill></td>
              <td>{can.works(b.plantId) && <Small onClick={() => go({ kind: 'breakdown', id: b.id })}>Update</Small>}</td>
            </tr>
          ))}
        </Table>
      </Section>
      <Section title="Open Follow-Up Actions" hint="Actions are listed by due date.">
        <Table blocks head={['Action ID', 'Incident', ...(many ? ['Plant Name'] : []), 'Action', 'Owner', 'Due Date', 'Status', 'Update']} empty="No open follow-up actions recorded.">
          {actions.map((a) => (
            <tr key={a.id}>
              <td>{code('ACT', a.number)}</td>
              <td>{code('BD', L.breakdowns.get(a.breakdownId)?.number ?? 0)}</td>
              {many && <td>{L.plant(a.plantId)}</td>}
              <td>{a.description}</td>
              <td>{a.owner}</td>
              <td>{dmy(a.dueDate)}</td>
              <td>
                <Pill tone={healthTone[healthOf(a)]}>{healthOf(a) === 'Overdue' ? 'Overdue' : label(a.status)}</Pill>
              </td>
              <td>{can.works(a.plantId) && <Small onClick={() => go({ kind: 'action', id: a.id, breakdownId: a.breakdownId, from: 'status' })}>Update</Small>}</td>
            </tr>
          ))}
        </Table>
      </Section>
      {data.plants.some((p) => can.records(p.id)) && (
        <Button variant="secondary" onClick={() => go({ kind: 'breakdown' })}>Add Breakdown</Button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ add / update breakdown */

export function BreakdownForm({ data, id, go }: ViewProps & { id?: string }) {
  const L = lookups(data);
  const can = usePermissions();
  const save = useSave();
  const existing = id ? L.breakdowns.get(id) : undefined;
  const current = existing ? L.equipment.get(existing.equipmentId) : undefined;
  const plants = data.plants.filter((p) => can.records(p.id));
  const [plantId, setPlantId] = useState(existing?.plantId ?? plants[0]?.id ?? '');
  const [type, setType] = useState(current?.type ?? '');
  const [equipmentId, setEquipmentId] = useState(existing?.equipmentId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState(() => ({
    // While closed, "Status" shows Monitoring and the closure field carries Completed / Closed.
    startedAt: existing?.startedAt ?? nowLocal(),
    status: (existing ? (isClosed(existing) ? 'monitoring' : existing.status) : 'reported') as BreakdownState,
    closure: existing && isClosed(existing) ? existing.status : '',
    priority: existing?.priority ?? ('medium' as Priority), category: existing?.category ?? 'mechanical',
    impact: existing?.impact ?? 'none', workOrder: existing?.workOrder ?? '', contractor: existing?.contractor ?? '',
    repairStartedAt: existing?.repairStartedAt ?? '', repairFinishedAt: existing?.repairFinishedAt ?? '',
    restoredAt: existing?.restoredAt ?? '', rootCause: existing?.rootCause ?? '', repairPerformed: existing?.repairPerformed ?? '',
    partsCost: String(existing?.partsCost ?? 0), labourCost: String(existing?.labourCost ?? 0), otherCost: String(existing?.otherCost ?? 0),
  }));
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  const onPlant = data.equipment.filter((e) => e.plantId === plantId);
  const types = [...new Set(onPlant.map((e) => e.type))].sort();
  const equipment = L.equipment.get(equipmentId);
  const editable = !!plantId && (existing ? can.works(plantId) : can.records(plantId));
  const related = data.actions.filter((a) => a.breakdownId === existing?.id);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!equipmentId) return setError('Select the Equipment Name and Equipment Tag Number.');
    const { closure, ...values } = f;
    if (closure && !f.restoredAt) return setError('Enter the restoration date and time before closing.');
    try {
      await save.mutateAsync({
        method: existing ? 'patch' : 'post', plantId, path: existing ? `/breakdowns/${existing.id}` : '/breakdowns',
        done: 'Breakdown saved',
        body: {
          ...values, equipmentId, status: closure || f.status,
          repairStartedAt: f.repairStartedAt || null, repairFinishedAt: f.repairFinishedAt || null, restoredAt: f.restoredAt || null,
          partsCost: Number(f.partsCost || 0), labourCost: Number(f.labourCost || 0), otherCost: Number(f.otherCost || 0),
        },
      });
      go(closure ? { kind: 'status' } : null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const readOnly = (v: string) => <input className={inputClass} value={v} readOnly disabled />;
  const when = (k: 'startedAt' | 'repairStartedAt' | 'repairFinishedAt' | 'restoredAt', required = false) => (
    <Input type="datetime-local" value={f[k]} required={required} max={nowLocal()} onChange={(e) => set(k)(e.target.value)} />
  );

  if (!existing && plants.length === 0) return <p className="text-ink-600 text-sm">Breakdowns are recorded by the plant&rsquo;s own staff.</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Tag>Plant Name · {L.plant(plantId)}</Tag>
        <Tag quiet>Incident ID · {existing ? code('BD', existing.number) : 'given on saving'}</Tag>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Section tone="blue" title="1. Equipment Details" hint="Choose the equipment from the register.">
          <div className={formGrid}>
            {!existing && plants.length > 1 && (
              <F label="Plant Name">
                <Choose value={plantId} onChange={(v) => { setPlantId(v); setType(''); setEquipmentId(''); }} options={plants.map((p) => ({ value: p.id, label: p.name }))} />
              </F>
            )}
            <F label="Equipment Name">
              <Choose required value={type} placeholder={types.length ? 'Select equipment name' : 'Add equipment in the register first'}
                onChange={(v) => { setType(v); setEquipmentId(''); }} options={types.map((t) => ({ value: t, label: t }))} />
            </F>
            <F label="Equipment Tag Number">
              <Choose required value={equipmentId} disabled={!type} placeholder={type ? 'Select equipment tag' : 'Select equipment name first'}
                onChange={setEquipmentId} options={onPlant.filter((x) => x.type === type).map((x) => ({ value: x.id, label: x.tag }))} />
            </F>
            <F label="Equipment Serial Number">{readOnly(equipment?.serial ?? '')}</F>
            <F label="Area">{readOnly(equipment?.area ?? '')}</F>
            <F label="Criticality">{readOnly(equipment ? label(equipment.criticality) : '')}</F>
          </div>
        </Section>
        <Section tone="blue" title="2. Breakdown Reporting" hint="Record when the failure started and its current status.">
          <div className={formGrid}>
            <F label="Failure Start">{when('startedAt', true)}</F>
            <F label="Status"><Choose value={f.status} onChange={set('status')} options={opts(BREAKDOWN_STATES.filter((s) => s !== 'completed' && s !== 'closed'))} /></F>
            <F label="Priority"><Choose value={f.priority} onChange={set('priority')} options={opts(PRIORITIES)} /></F>
            <F label="Category"><Choose value={f.category} onChange={set('category')} options={opts(CATEGORIES)} /></F>
            <F label="Production Impact">
              <Choose value={f.impact} onChange={set('impact')} options={Object.entries(IMPACT_LABEL).map(([value, l]) => ({ value, label: l }))} />
            </F>
          </div>
        </Section>
        <Section tone="blue" title="3. Repair Details" hint="Enter repair information, work order and costs.">
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <F label="Repair Started">{when('repairStartedAt')}</F>
              <F label="Repair Finished">{when('repairFinishedAt')}</F>
              <F label="Work Order Number"><Input value={f.workOrder} onChange={(e) => set('workOrder')(e.target.value)} /></F>
              <F label="Contractor's Name"><Input value={f.contractor} onChange={(e) => set('contractor')(e.target.value)} /></F>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {([['partsCost', 'Parts Cost (₹)'], ['labourCost', 'Labour Cost (₹)'], ['otherCost', 'Other Cost (₹)']] as const).map(([k, l]) => (
                <F key={k} label={l}><Input type="number" min="0" step="0.01" value={f[k]} onChange={(e) => set(k)(e.target.value)} /></F>
              ))}
            </div>
            <div className="grid gap-3">
              <F label="Root Cause"><textarea className={textareaClass} value={f.rootCause} onChange={(e) => set('rootCause')(e.target.value)} /></F>
              <F label="Repair Performed"><textarea className={textareaClass} value={f.repairPerformed} onChange={(e) => set('repairPerformed')(e.target.value)} /></F>
            </div>
          </div>
        </Section>
        <Section tone="teal" title="4. Incident Closer" hint="Select Completed or Closed once restoration is confirmed. A restoration date and time are required to close the incident.">
          <div className={formGrid}>
            <F label="Closure Status">
              <Choose value={f.closure} onChange={set('closure')} options={[{ value: '', label: 'Not Closed' }, ...opts(['completed', 'closed'])]} />
            </F>
            <F label="Restored At">{when('restoredAt')}</F>
          </div>
        </Section>
        <FormError message={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => go({ kind: 'status' })}>Manage Records</Button>
          <Button type="button" variant="secondary" disabled={!equipmentId} onClick={() => go({ kind: 'history', equipmentId })}>Equipment History</Button>
          {editable && <Button type="submit" loading={save.isPending}>Save Breakdown</Button>}
        </div>
      </form>
      {existing && (
        <Section title="Follow-Up Actions">
          <div className="mt-2 space-y-2">
            {related.length === 0 && <p className="text-ink-500 text-[13px]">No follow-up actions recorded.</p>}
            {related.map((a) => (
              <div key={a.id} className="border-line bg-surface flex items-center justify-between gap-3 rounded-xl border p-3">
                <div className="min-w-0">
                  <p className="text-ink-900 text-[13px] font-bold">{a.description}</p>
                  <p className="text-ink-500 mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <Pill tone={healthTone[healthOf(a)]}>{healthOf(a)}</Pill>
                    <span>Owner: {a.owner}</span><span>Due: {dmy(a.dueDate)}</span>
                  </p>
                </div>
                {editable && <Small onClick={() => go({ kind: 'action', id: a.id, breakdownId: existing.id, from: 'breakdown' })}>Update</Small>}
              </div>
            ))}
            {editable && !isClosed(existing) && <Small onClick={() => go({ kind: 'action', breakdownId: existing.id, from: 'breakdown' })}>Add Action</Small>}
            {editable && isClosed(existing) && <p className="text-ink-500 text-xs">Reopen the incident before adding or reopening follow-up actions.</p>}
          </div>
        </Section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ follow-up action */

export function ActionForm({ data, id, breakdownId, from, go }: ViewProps & { id?: string; breakdownId: string; from: 'status' | 'breakdown' }) {
  const L = lookups(data);
  const save = useSave();
  const existing = data.actions.find((a) => a.id === id);
  const incident = L.breakdowns.get(breakdownId);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({
    description: existing?.description ?? '', owner: existing?.owner ?? '', dueDate: existing?.dueDate ?? '',
    status: existing?.status ?? ('open' as ActionState), type: existing?.type ?? 'corrective', completedOn: existing?.completedOn ?? '',
  });
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const back = () => go(from === 'status' ? { kind: 'status' } : { kind: 'breakdown', id: breakdownId });
  if (!incident) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (isClosed(incident!) && f.status !== 'completed' && f.status !== 'cancelled') {
      return setError('Reopen the incident before adding or reopening follow-up actions.');
    }
    try {
      await save.mutateAsync({
        method: existing ? 'patch' : 'post', plantId: incident!.plantId, done: 'Action saved',
        path: existing ? `/breakdown-actions/${existing.id}` : `/breakdowns/${breakdownId}/actions`,
        body: { ...f, completedOn: f.completedOn || null },
      });
      back();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-ink-500 text-xs">Breakdown {code('BD', incident.number)}{existing ? ` · Action ${code('ACT', existing.number)}` : ''}</p>
      <div className={formGrid}>
        <F label="Action Description" wide>
          <textarea className={textareaClass} required placeholder="Describe the action to be taken" value={f.description} onChange={(e) => set('description')(e.target.value)} />
        </F>
        <F label="Owner"><Input required value={f.owner} onChange={(e) => set('owner')(e.target.value)} /></F>
        <F label="Due Date"><Input type="date" required value={f.dueDate} onChange={(e) => set('dueDate')(e.target.value)} /></F>
        <F label="Status">
          <Choose value={f.status} options={opts(ACTION_STATES)}
            onChange={(v) => setF((s) => ({ ...s, status: v as ActionState, completedOn: v === 'completed' && !s.completedOn ? todayIST() : s.completedOn }))} />
        </F>
        <F label="Action Type"><Choose value={f.type} onChange={set('type')} options={opts(ACTION_TYPES)} /></F>
        {(f.status === 'completed' || f.completedOn) && (
          <F label="Completed On"><Input type="date" max={todayIST()} value={f.completedOn} onChange={(e) => set('completedOn')(e.target.value)} /></F>
        )}
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => go({ kind: 'breakdown', id: breakdownId })}>Back to Breakdown</Button>
        <Button type="submit" loading={save.isPending}>Save Action</Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ equipment repair history */

export function HistoryView({ data, equipmentId }: ViewProps & { equipmentId?: string }) {
  const L = lookups(data);
  const start = equipmentId ? L.equipment.get(equipmentId) : undefined;
  const [plantId, setPlantId] = useState(start?.plantId ?? '');
  const [type, setType] = useState(start?.type ?? '');
  const [eq, setEq] = useState(equipmentId ?? '');
  const [openId, setOpenId] = useState<string | null>(null);
  const pool = data.equipment.filter((e) => !plantId || e.plantId === plantId);
  const rows = data.breakdowns.filter((b) => {
    const e = L.equipment.get(b.equipmentId);
    return (!plantId || b.plantId === plantId) && (!type || e?.type === type) && (!eq || b.equipmentId === eq);
  });
  const many = data.plants.length > 1;

  return (
    <div className="space-y-4">
      <div className={formGrid}>
        {many && (
          <F label="Plant Name">
            <Choose value={plantId} placeholder="All Selected Plants" onChange={(v) => { setPlantId(v); setType(''); setEq(''); }}
              options={data.plants.map((p) => ({ value: p.id, label: p.name }))} />
          </F>
        )}
        <F label="Equipment Name">
          <Choose value={type} placeholder="All Equipment Names" onChange={(v) => { setType(v); setEq(''); }}
            options={[...new Set(pool.map((e) => e.type))].sort().map((t) => ({ value: t, label: t }))} />
        </F>
        <F label="Equipment Tag Number">
          <Choose value={eq} placeholder="All Equipment Tags" onChange={setEq}
            options={pool.filter((e) => !type || e.type === type).map((e) => ({ value: e.id, label: e.tag }))} />
        </F>
        <F label="Equipment Serial Number"><input className={inputClass} readOnly disabled value={L.equipment.get(eq)?.serial ?? ''} /></F>
      </div>
      <p className="text-ink-500 text-xs">All repairs since plant O&amp;M began.</p>
      <h3 className="text-ink-900 text-[15px] font-bold">Repair Records · {rows.length}</h3>
      <Table blocks head={[...(many ? ['Plant Name'] : []), 'Failure Start', 'Incident', 'Equipment Tag Number', 'Status', 'Details']} empty="No repairs match the selected equipment.">
        {rows.map((b) => {
          const e = L.equipment.get(b.equipmentId);
          const details: Array<[string, string]> = [
            ['Equipment Name', e?.type ?? '—'], ['Equipment Serial Number', e?.serial || '—'], ['Work Order Number', b.workOrder || '—'],
            ['Restored At', b.restoredAt ? dmy(b.restoredAt) : 'Not restored'], ['Cost', rupees(costOf(b))],
            ['Root Cause', b.rootCause || '—'], ['Repair Performed', b.repairPerformed || '—'],
          ];
          return (
            <Fragment key={b.id}>
              <tr>
                {many && <td>{L.plant(b.plantId)}</td>}
                <td>{dmy(b.startedAt)}</td>
                <td>{code('BD', b.number)}</td>
                <td>{e?.tag}</td>
                <td><Pill tone={isClosed(b) ? 'green' : 'blue'}>{label(b.status)}</Pill></td>
                <td><Small onClick={() => setOpenId(openId === b.id ? null : b.id)}>{openId === b.id ? 'Hide' : 'Details'}</Small></td>
              </tr>
              {openId === b.id && (
                <tr>
                  <td colSpan={many ? 6 : 5}>
                    <dl className="grid gap-3 sm:grid-cols-3">
                      {details.map(([k, v]) => (
                        <div key={k}><dt className="text-ink-500 text-[11px]">{k}</dt><dd className="text-ink-900 font-bold">{v}</dd></div>
                      ))}
                    </dl>
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </Table>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/lib/api';
import { usePermissions, useSave } from './hooks';
import { code, label, PRIORITIES } from './logic';
import type { EquipmentValues, Priority } from './types';
import { Choose, F, formGrid, Pill, Small, Table } from './ui';
import type { ViewProps } from './views';

const FIELDS: Array<[keyof EquipmentValues, string]> = [
  ['tag', 'Equipment Tag Number'], ['serial', 'Equipment Serial Number'], ['type', 'Equipment Name'],
  ['area', 'Area'], ['criticality', 'Criticality'],
];

export function RegisterView({ data, go }: ViewProps) {
  const can = usePermissions();
  const [plant, setPlant] = useState('');
  const many = data.plants.length > 1;
  const pending = data.requests.filter((r) => r.status === 'pending').length;
  const rows = data.equipment.filter((e) => !plant || e.plantId === plant);
  const nameOf = (id: string) => data.plants.find((p) => p.id === id)?.name ?? '—';

  return (
    <div className="space-y-4">
      <Pill tone="blue">{can.admin ? 'Client Admin' : many ? `${data.plants.length} plants` : `Plant Name · ${data.plants[0]?.name ?? '—'}`}</Pill>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-ink-500 text-xs">
          Equipment records cannot be deleted. {can.admin ? 'Update equipment and review change requests here.' : 'Submit equipment changes for Client Admin approval.'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {many && <div className="w-48"><Choose value={plant} placeholder="All Plants" onChange={setPlant} options={data.plants.map((p) => ({ value: p.id, label: p.name }))} /></div>}
          {data.plants.some((p) => can.works(p.id)) && <Button onClick={() => go({ kind: 'equipment' })}>Add Equipment</Button>}
          {can.admin && <Button variant="secondary" onClick={() => go({ kind: 'requests' })}>Approval requests ({pending} pending)</Button>}
        </div>
      </div>
      <Table head={[...(many ? ['Plant Name'] : []), 'Equipment Tag Number', 'Equipment Serial Number', 'Equipment Name', 'Area', 'Criticality', 'Actions']} empty="No equipment registered yet.">
        {rows.map((e) => (
          <tr key={e.id}>
            {many && <td>{nameOf(e.plantId)}</td>}
            <td className="font-bold">{e.tag}</td>
            <td>{e.serial || '—'}</td>
            <td>{e.type}</td>
            <td>{e.area || '—'}</td>
            <td>{label(e.criticality)}</td>
            <td>
              <div className="flex gap-1.5">
                <Small onClick={() => go({ kind: 'history', equipmentId: e.id })}>History</Small>
                {can.works(e.plantId) && <Small onClick={() => go({ kind: 'equipment', id: e.id })}>{can.admin ? 'Edit Equipment' : 'Request Edit'}</Small>}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

export function EquipmentForm({ data, id, go }: ViewProps & { id?: string }) {
  const can = usePermissions();
  const save = useSave();
  const existing = data.equipment.find((e) => e.id === id);
  const plants = data.plants.filter((p) => can.works(p.id));
  const asking = !!existing && !can.admin;
  const [plantId, setPlantId] = useState(existing?.plantId ?? plants[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({
    type: existing?.type ?? '', tag: existing?.tag ?? '', serial: existing?.serial ?? '', area: existing?.area ?? '',
    criticality: existing?.criticality ?? ('medium' as Priority), requester: can.userName, reason: '',
  });
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const text = (k: 'type' | 'tag' | 'serial' | 'area' | 'requester' | 'reason') => (
    <Input required value={f[k]} onChange={(e) => set(k)(e.target.value)} {...(k === 'type' ? { list: 'equipment-names' } : {})} />
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const { requester, reason, ...values } = f;
    try {
      await save.mutateAsync({
        plantId,
        method: existing && !asking ? 'patch' : 'post',
        path: !existing ? '/equipment' : asking ? `/equipment/${existing.id}/requests` : `/equipment/${existing.id}`,
        body: asking ? { ...values, requester, reason } : values,
        done: asking ? 'Sent for approval' : 'Equipment saved',
      });
      go({ kind: 'register' });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <datalist id="equipment-names">
        {['Air Blowers', 'Pumps', 'Screens', 'Biogas Engines', 'Electrical Panels', 'Transformers', 'Agitators', 'Instruments', 'Decanters', 'Other',
          ...data.equipment.map((e) => e.type)].filter((v, i, a) => a.indexOf(v) === i).map((v) => <option key={v} value={v} />)}
      </datalist>
      <div className={formGrid}>
        {!existing && plants.length > 1 && (
          <F label="Plant Name"><Choose value={plantId} onChange={setPlantId} options={plants.map((p) => ({ value: p.id, label: p.name }))} /></F>
        )}
        <F label="Equipment Name">{text('type')}</F>
        <F label="Equipment Tag Number">{text('tag')}</F>
        <F label="Equipment Serial Number">{text('serial')}</F>
        <F label="Area">{text('area')}</F>
        <F label="Criticality"><Choose value={f.criticality} onChange={set('criticality')} options={PRIORITIES.map((v) => ({ value: v, label: label(v) }))} /></F>
        {asking && <F label="Requested by">{text('requester')}</F>}
        {asking && <F label="Reason for change">{text('reason')}</F>}
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => go({ kind: 'register' })}>Back to Register</Button>
        <Button type="submit" loading={save.isPending} disabled={!plantId}>
          {asking ? 'Submit for Approval' : existing ? 'Save Equipment Changes' : 'Register Equipment'}
        </Button>
      </div>
    </form>
  );
}

const TONE = { pending: 'amber', approved: 'green', rejected: 'red' } as const;

export function RequestsView({ data, go }: ViewProps) {
  return (
    <div className="space-y-4">
      <p className="text-ink-500 text-xs">Review proposed changes before recording a decision.</p>
      <Table head={['Request', 'Plant Name', 'Equipment Tag Number', 'Requested By', 'Status', '']} empty="No requests.">
        {data.requests.map((r) => (
          <tr key={r.id}>
            <td>{code('EQREQ', r.number)}</td>
            <td>{data.plants.find((p) => p.id === r.plantId)?.name}</td>
            <td>{r.proposed.tag}</td>
            <td>{r.requester}</td>
            <td><Pill tone={TONE[r.status]}>{label(r.status)}</Pill></td>
            <td><Small onClick={() => go({ kind: 'review', id: r.id })}>Review</Small></td>
          </tr>
        ))}
      </Table>
      <Button variant="secondary" onClick={() => go({ kind: 'register' })}>Back to Register</Button>
    </div>
  );
}

export function ReviewView({ data, id, go }: ViewProps & { id: string }) {
  const can = usePermissions();
  const save = useSave();
  const [admin, setAdmin] = useState(can.userName);
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [error, setError] = useState<string | null>(null);
  const r = data.requests.find((x) => x.id === id);
  if (!r) return null;

  async function decide() {
    setError(null);
    try {
      await save.mutateAsync({
        method: 'post', plantId: r!.plantId, path: `/equipment-requests/${r!.id}/decision`,
        body: { decision, admin }, done: decision === 'approved' ? 'Change approved' : 'Change rejected',
      });
      go({ kind: 'requests' });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-ink-600 text-[13px]">
        {code('EQREQ', r.number)} · {data.plants.find((p) => p.id === r.plantId)?.name} · Requested by {r.requester} · {r.reason}
      </p>
      <Table head={['Field', 'Current at Request', 'Proposed']} empty="" minWidth={520}>
        {FIELDS.map(([k, name]) => (
          <tr key={k}>
            <td className="font-bold">{name}</td>
            <td>{k === 'criticality' ? label(r.before[k]) : r.before[k]}</td>
            <td className={r.before[k] === r.proposed[k] ? '' : 'text-brand-600 font-bold'}>{k === 'criticality' ? label(r.proposed[k]) : r.proposed[k]}</td>
          </tr>
        ))}
      </Table>
      <FormError message={error} />
      {r.status === 'pending' && can.admin ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-64"><F label="Approver name"><Input value={admin} onChange={(e) => setAdmin(e.target.value)} /></F></div>
          <div className="w-44">
            <F label="Decision">
              <Choose value={decision} onChange={(v) => setDecision(v as 'approved' | 'rejected')} options={[{ value: 'approved', label: 'Approve' }, { value: 'rejected', label: 'Reject' }]} />
            </F>
          </div>
          <Button loading={save.isPending} disabled={!admin.trim()} onClick={() => void decide()}>Record Admin Decision</Button>
        </div>
      ) : (
        <p className="text-ink-600 text-[13px]">{r.status === 'pending' ? 'Waiting for the Client Admin.' : `Decision recorded by ${r.decidedBy}.`}</p>
      )}
      <Button variant="secondary" onClick={() => go({ kind: 'requests' })}>Back to Requests</Button>
    </div>
  );
}

'use client';

import { ClipboardList, Download, Pencil, Plus, ShieldCheck, Trash2, UploadCloud } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { DateField } from '@/components/date/date-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { EmptyState, Skeleton, Spinner } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { errorMessage } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  COMPLIANCE_KINDS,
  complianceStatus,
  openComplianceDocument,
  useCompliance,
  useComplianceAcross,
  useComplianceActions,
  useComplianceDocuments,
  useUploadComplianceDocument,
  type Applicability,
  type ComplianceInput,
  type ComplianceKind,
  type ComplianceRecord,
  type CopyType,
} from './compliance';

const STATUS_TONE = { expired: 'danger', due: 'warning', valid: 'success', unknown: 'neutral', na: 'neutral' } as const;
const COPY_TYPE_OPTIONS = ['original', 'renewal', 'amendment', 'new'].map((v) => ({
  value: v,
  label: v[0].toUpperCase() + v.slice(1),
}));
const fmtMoney = (v: number | null) => (v === null || v === undefined ? '—' : `₹ ${v.toLocaleString('en-IN')}`);
const numOrUndef = (s: string) => (s.trim() === '' ? undefined : Number(s));

/** Of every copy (original + renewals) of one document, the most recently touched — the one a card should show. */
function latestPerDocument(records: ComplianceRecord[]): ComplianceRecord[] {
  const stampOf = (r: ComplianceRecord) => r.updatedAt ?? r.validFrom ?? r.expiry ?? r.createdAt;
  const map = new Map<string, ComplianceRecord>();
  for (const r of records) {
    const key = `${r.plantId ?? ''}|${r.codeBase ?? r.document.toLowerCase()}`;
    const prev = map.get(key);
    if (!prev || stampOf(r) >= stampOf(prev)) map.set(key, r);
  }
  return [...map.values()];
}

function KindCard({ label, records, onOpen }: { label: string; records: ComplianceRecord[]; onOpen: () => void }) {
  const current = latestPerDocument(records);
  const counts: Partial<Record<string, number>> = {};
  for (const r of current) {
    const s = complianceStatus(r).key;
    counts[s] = (counts[s] ?? 0) + 1;
  }
  const next = current
    .filter((r) => r.applicability === 'applicable' && r.expiry)
    .sort((a, b) => (a.expiry! < b.expiry! ? -1 : 1))[0];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="rounded-card border-line bg-surface hover:border-brand-300 hover:shadow-card block w-full cursor-pointer border p-4 text-left transition-[border-color,box-shadow]"
    >
      <h3 className="text-ink-600 text-xs font-semibold">{label}</h3>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="text-brand-600 tabular text-3xl font-extrabold tracking-tight">{current.length}</span>
        <span className="text-ink-400 text-sm font-semibold">Document{current.length === 1 ? '' : 's'}</span>
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {(['expired', 'due', 'valid', 'unknown', 'na'] as const).map((k) =>
          counts[k] ? (
            <Badge key={k} tone={STATUS_TONE[k]} size="sm">
              {counts[k]} {k === 'na' ? 'n/a' : k === 'due' ? 'due soon' : k === 'unknown' ? 'need dates' : k}
            </Badge>
          ) : null,
        )}
        {current.length === 0 && (
          <Badge tone="neutral" size="sm">
            No records yet
          </Badge>
        )}
      </div>
      {next && (
        <p className="text-ink-500 mt-2.5 text-[11px]">
          Next expiry · {fmtDate(next.expiry!)} · {complianceStatus(next).label}
        </p>
      )}
    </button>
  );
}

function StatusBadge({ r }: { r: Pick<ComplianceRecord, 'applicability' | 'expiry'> }) {
  const s = complianceStatus(r);
  return (
    <Badge tone={STATUS_TONE[s.key]} size="sm">
      {s.label}
    </Badge>
  );
}

/** One record's uploaded copies (original + renewals) — upload a new one, download any earlier version. */
function RecordDocuments({ plantId, recordId }: { plantId: string; recordId: string }) {
  const q = useComplianceDocuments(plantId, recordId);
  const upload = useUploadComplianceDocument(plantId);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="bg-canvas mt-2 rounded-lg p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-ink-600 text-[11px] font-semibold">
          Document history {q.data ? `· ${q.data.length}` : ''}
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={upload.isPending}
          onClick={() => fileRef.current?.click()}
        >
          {upload.isPending ? <Spinner className="size-3.5" /> : <UploadCloud className="size-3.5" />}
          Upload copy
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) upload.mutate({ recordId, file });
          }}
        />
      </div>
      {q.isLoading ? (
        <Skeleton className="mt-2 h-6 rounded" />
      ) : !q.data?.length ? (
        <p className="text-ink-400 mt-1.5 text-[11px]">No copies uploaded yet.</p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {q.data.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 rounded-md bg-white px-2 py-1">
              <span className="min-w-0 truncate text-[11px]">
                <b className="text-ink-700">v{d.version}</b> <span className="text-ink-500">{d.fileName}</span>
              </span>
              <button
                type="button"
                className="text-brand-600 flex shrink-0 items-center gap-1 text-[11px] font-semibold hover:underline"
                onClick={() => void openComplianceDocument(plantId, recordId, d.id)}
              >
                <Download className="size-3" /> Download
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type FormState = {
  document: string;
  copyType: CopyType;
  authority: string;
  bgNumber: string;
  bgValue: string;
  policyNumber: string;
  sumAssuredValue: string;
  premiumAmount: string;
  personsInsuredNo: string;
  validFrom: string | null;
  expiry: string | null;
  applicability: Applicability;
  notes: string;
};
const BLANK_FORM: FormState = {
  document: '',
  copyType: 'original',
  authority: '',
  bgNumber: '',
  bgValue: '',
  policyNumber: '',
  sumAssuredValue: '',
  premiumAmount: '',
  personsInsuredNo: '',
  validFrom: null,
  expiry: null,
  applicability: 'applicable',
  notes: '',
};
function toForm(r: ComplianceRecord): FormState {
  return {
    document: r.document,
    copyType: r.copyType,
    authority: r.authority ?? '',
    bgNumber: r.bgNumber ?? '',
    bgValue: r.bgValue?.toString() ?? '',
    policyNumber: r.policyNumber ?? '',
    sumAssuredValue: r.sumAssuredValue?.toString() ?? '',
    premiumAmount: r.premiumAmount?.toString() ?? '',
    personsInsuredNo: r.personsInsuredNo?.toString() ?? '',
    validFrom: r.validFrom,
    expiry: r.expiry,
    applicability: r.applicability,
    notes: r.notes ?? '',
  };
}
function toInput(f: FormState): ComplianceInput & { kind: ComplianceKind } {
  return {
    kind: '' as ComplianceKind, // caller overwrites
    document: f.document.trim(),
    copyType: f.copyType,
    authority: f.authority.trim() || undefined,
    bgNumber: f.bgNumber.trim() || undefined,
    bgValue: numOrUndef(f.bgValue),
    policyNumber: f.policyNumber.trim() || undefined,
    sumAssuredValue: numOrUndef(f.sumAssuredValue),
    premiumAmount: numOrUndef(f.premiumAmount),
    personsInsuredNo: numOrUndef(f.personsInsuredNo),
    validFrom: f.validFrom ?? undefined,
    expiry: f.expiry ?? undefined,
    applicability: f.applicability,
    notes: f.notes.trim() || undefined,
  };
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-ink-500 text-[10px] font-medium">{label}</div>
      <div className="text-ink-900 truncate text-[13px] font-semibold">{children}</div>
    </div>
  );
}

export function ComplianceDetailModal({
  plantId,
  plants,
  kind,
  records,
  onOpenChange,
}: {
  /** One plant's tracker (plant-operator page). Leave out, and give `plants`, for the Client Admin's many-plant tracker. */
  plantId?: string;
  plants?: Array<{ plantId: string; name: string }>;
  kind: ComplianceKind | null;
  records: ComplianceRecord[];
  onOpenChange: (open: boolean) => void;
}) {
  const label = COMPLIANCE_KINDS.find((k) => k.id === kind)?.label ?? '';
  const { create, patch, del } = useComplianceActions();
  const [editing, setEditing] = useState<string | null>(null); // 'new' | record id | null
  const [target, setTarget] = useState<string>(plantId ?? plants?.[0]?.plantId ?? '');
  const nameOf = (id: string | undefined) => plants?.find((p) => p.plantId === id)?.name;
  const [form, setForm] = useState<FormState>(BLANK_FORM);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<FormState>) => setForm((f) => ({ ...f, ...p }));

  const openAdd = () => {
    setError(null);
    setForm(BLANK_FORM);
    setTarget(plantId ?? plants?.[0]?.plantId ?? '');
    setEditing('new');
  };
  const openEdit = (r: ComplianceRecord) => {
    setError(null);
    setForm(toForm(r));
    setTarget(plantId ?? r.plantId ?? '');
    setEditing(r.id);
  };
  const sorted = [...records].sort((a, b) => (a.expiry ?? '9999') < (b.expiry ?? '9999') ? -1 : 1);

  async function save() {
    if (!kind || !form.document.trim()) return setError('Enter a document / policy name.');
    if (!target) return setError('Choose the plant this record belongs to.');
    setError(null);
    try {
      const body = toInput(form);
      if (editing === 'new') await create.mutateAsync({ plantId: target, body: { ...body, kind } });
      else if (editing) await patch.mutateAsync({ plantId: target, id: editing, body });
      setEditing(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const isInsurance = kind === 'insurance';
  const isBg = kind === 'bank_guarantee';
  const busy = create.isPending || patch.isPending;

  return (
    <Modal
      open={kind !== null}
      onOpenChange={onOpenChange}
      size="xl"
      title={label}
      description={`${records.length} tracked record${records.length === 1 ? '' : 's'}`}
      footer={
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      }
    >
      <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
        {sorted.length === 0 && editing !== 'new' && (
          <EmptyState
            icon={<ShieldCheck />}
            title="No records yet"
            description={`Add the ${label.toLowerCase()} document to start tracking its expiry and renewal.`}
          />
        )}

        {sorted.map((r) => (
          <div key={r.id} className="rounded-card border-line bg-surface border p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="text-ink-900 text-sm font-semibold">{r.document}</h4>
                  <Badge tone="outline" size="sm">
                    {r.copyType}
                  </Badge>
                  {!plantId && (r.plantName ?? nameOf(r.plantId)) && (
                    <Badge tone="neutral" size="sm">
                      {r.plantName ?? nameOf(r.plantId)}
                    </Badge>
                  )}
                  {r.codeNo && (
                    <Badge tone="brand" size="sm">
                      {r.codeNo}
                    </Badge>
                  )}
                </div>
                <p className="text-ink-500 mt-0.5 text-xs">{r.authority || 'Issuing authority not entered'}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" variant="secondary" size="sm" onClick={() => openEdit(r)}>
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={del.isPending}
                  onClick={() => {
                    if (confirm(`Remove ${r.document}? This cannot be undone.`))
                      del.mutate({ plantId: plantId ?? r.plantId ?? target, id: r.id });
                  }}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Row label="Valid from">{fmtDate(r.validFrom)}</Row>
              <Row label="Expiry">{fmtDate(r.expiry)}</Row>
              <Row label="Status">
                <StatusBadge r={r} />
              </Row>
              {isBg && <Row label="BG value">{fmtMoney(r.bgValue)}</Row>}
              {isInsurance && <Row label="Sum assured">{fmtMoney(r.sumAssuredValue)}</Row>}
            </div>
            {r.notes && <p className="text-ink-500 mt-2 text-xs">{r.notes}</p>}
            <RecordDocuments plantId={plantId ?? r.plantId ?? target} recordId={r.id} />
          </div>
        ))}

        {editing !== null ? (
          <div className="rounded-card border-line bg-canvas border border-dashed p-3">
            <h4 className="text-ink-700 mb-2 text-sm font-semibold">
              {editing === 'new' ? 'Add a compliance record' : 'Edit record'}
            </h4>
            {error && <p className="text-danger-600 mb-2 text-xs font-medium">{error}</p>}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {!plantId && plants && (
                <Field label="Plant" required className="sm:col-span-2">
                  <Select
                    value={target}
                    onValueChange={setTarget}
                    disabled={editing !== 'new'}
                    options={plants.map((p) => ({ value: p.plantId, label: p.name }))}
                  />
                </Field>
              )}
              <Field label="Copy type" required>
                <Select
                  value={form.copyType}
                  onValueChange={(v) => set({ copyType: v as CopyType })}
                  options={[...COPY_TYPE_OPTIONS]}
                />
              </Field>
              <Field label="Document / policy name" required>
                <Input value={form.document} onChange={(e) => set({ document: e.target.value })} maxLength={200} />
              </Field>
              <Field label="Issuing authority">
                <Input value={form.authority} onChange={(e) => set({ authority: e.target.value })} maxLength={200} />
              </Field>
              {isBg && (
                <>
                  <Field label="BG number">
                    <Input value={form.bgNumber} onChange={(e) => set({ bgNumber: e.target.value })} maxLength={80} />
                  </Field>
                  <Field label="BG value">
                    <Input
                      inputMode="decimal"
                      value={form.bgValue}
                      onChange={(e) => set({ bgValue: e.target.value })}
                      placeholder="e.g. 1000000"
                    />
                  </Field>
                </>
              )}
              {isInsurance && (
                <>
                  <Field label="Policy number">
                    <Input
                      value={form.policyNumber}
                      onChange={(e) => set({ policyNumber: e.target.value })}
                      maxLength={80}
                    />
                  </Field>
                  <Field label="Sum assured value">
                    <Input
                      inputMode="decimal"
                      value={form.sumAssuredValue}
                      onChange={(e) => set({ sumAssuredValue: e.target.value })}
                      placeholder="e.g. 1000000"
                    />
                  </Field>
                  <Field label="Premium amount">
                    <Input
                      inputMode="decimal"
                      value={form.premiumAmount}
                      onChange={(e) => set({ premiumAmount: e.target.value })}
                      placeholder="e.g. 15000"
                    />
                  </Field>
                  <Field label="Persons insured (if applicable)">
                    <Input
                      inputMode="numeric"
                      value={form.personsInsuredNo}
                      onChange={(e) => set({ personsInsuredNo: e.target.value })}
                    />
                  </Field>
                </>
              )}
              <Field label="Valid from">
                <DateField value={form.validFrom} onChange={(d) => set({ validFrom: d })} clearable />
              </Field>
              <Field label="Expiry / renewal date">
                <DateField value={form.expiry} onChange={(d) => set({ expiry: d })} clearable />
              </Field>
              <Field label="Applicability">
                <Select
                  value={form.applicability}
                  onValueChange={(v) => set({ applicability: v as Applicability })}
                  options={[
                    { value: 'applicable', label: 'Applicable' },
                    { value: 'not_applicable', label: 'Not Applicable' },
                  ]}
                />
              </Field>
              <Field label="Notes" className="sm:col-span-2">
                <Textarea value={form.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={1000} />
              </Field>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="button" onClick={() => void save()} disabled={busy}>
                {busy && <Spinner className="size-4" />}
                Save record
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="secondary" onClick={openAdd}>
            <Plus className="size-4" />
            Add a compliance record
          </Button>
        )}
      </div>
    </Modal>
  );
}

/** Statutory Compliance group: one card per document kind, each opening the full record list + editor. */
export function StatutoryComplianceSection({ plantId }: { plantId: string }) {
  const q = useCompliance(plantId);
  const [openKind, setOpenKind] = useState<ComplianceKind | null>(null);
  const records = q.data ?? [];
  const byKind = (k: ComplianceKind) => records.filter((r) => r.kind === k);

  if (q.isLoading) return <Skeleton className="rounded-card h-40" />;
  if (q.isError) {
    return (
      <EmptyState icon={<ClipboardList />} title="Could not load compliance records" description={errorMessage(q.error)} />
    );
  }

  return (
    <>
      <div className={cn('grid gap-3 sm:grid-cols-2 xl:grid-cols-3')}>
        {COMPLIANCE_KINDS.map((k) => (
          <KindCard key={k.id} label={k.label} records={byKind(k.id)} onOpen={() => setOpenKind(k.id)} />
        ))}
      </div>
      <ComplianceDetailModal
        plantId={plantId}
        kind={openKind}
        records={openKind ? byKind(openKind) : []}
        onOpenChange={(o) => !o && setOpenKind(null)}
      />
    </>
  );
}

/** Client Admin: the same six cards, counting the latest documents of every selected plant. */
export function StatutoryComplianceAcross({ plants }: { plants: Array<{ plantId: string; name: string }> }) {
  const q = useComplianceAcross(plants.map((p) => p.plantId));
  const [openKind, setOpenKind] = useState<ComplianceKind | null>(null);
  const records = q.data ?? [];
  const byKind = (k: ComplianceKind) => records.filter((r) => r.kind === k);

  if (q.isLoading) return <Skeleton className="rounded-card h-40" />;
  if (q.isError) {
    return (
      <EmptyState icon={<ClipboardList />} title="Could not load compliance records" description={errorMessage(q.error)} />
    );
  }

  return (
    <>
      <div className={cn('grid gap-3 sm:grid-cols-2 xl:grid-cols-3')}>
        {COMPLIANCE_KINDS.map((k) => (
          <KindCard key={k.id} label={k.label} records={byKind(k.id)} onOpen={() => setOpenKind(k.id)} />
        ))}
      </div>
      <ComplianceDetailModal
        plants={plants}
        kind={openKind}
        records={openKind ? byKind(openKind) : []}
        onOpenChange={(o) => !o && setOpenKind(null)}
      />
    </>
  );
}

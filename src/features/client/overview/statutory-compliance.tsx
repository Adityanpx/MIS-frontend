'use client';

import { ClipboardList, Download, Plus, UploadCloud } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { TypedDateField } from '@/components/date/typed-date-field';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { EmptyState, Skeleton, Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { fmtDateTime, fmtNum } from '@/lib/format';
import { cn } from '@/lib/utils';
import { findSource, isWorkmenCompensation, latestPerDocument, previewCode } from '@/shared/compliance-codes';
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
  type ComplianceEdit,
  type ComplianceInput,
  type ComplianceKind,
  type ComplianceRecord,
  type CopyType,
} from './compliance';
import {
  captionTone,
  complianceExportTable,
  COPY_CHIP,
  copyLabel,
  exportComplianceExcel,
  exportCompliancePdf,
  fmtAmount,
  fmtDmy,
  parseDmy,
  PILL,
  rawAmount,
} from './compliance-format';

// ---------------------------------------------------------------------------------------------------------------------
// Card — "Statutory Compliance" group (layout, wording and colours follow the client's reference dashboard)
// ---------------------------------------------------------------------------------------------------------------------

function KindCard({ label, records, onOpen }: { label: string; records: ComplianceRecord[]; onOpen: () => void }) {
  const current = latestPerDocument(records);
  const states = current.map((r) => complianceStatus(r));
  const count = (k: string) => states.filter((s) => s.key === k).length;
  const badges: Array<[string, keyof typeof PILL]> = [];
  if (count('expired')) badges.push([`${count('expired')} expired`, 'expired']);
  if (count('due')) badges.push([`${count('due')} due soon`, 'due']);
  if (count('valid')) badges.push([`${count('valid')} valid`, 'valid']);
  if (count('unknown')) badges.push([`${count('unknown')} need dates`, 'unknown']);
  if (count('na')) badges.push([`${count('na')} not applicable`, 'na']);

  // Earliest expiry among applicable documents — it can already be in the past, which is then shown in red.
  const next = current
    .filter((r) => r.applicability !== 'not_applicable' && r.expiry)
    .sort((a, b) => (a.expiry! < b.expiry! ? -1 : 1))[0];
  const nextStatus = next ? complianceStatus(next) : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${label} tracker`}
      className="flex min-h-[174px] w-full cursor-pointer flex-col rounded-[15px] border border-[#d8e3ed] bg-gradient-to-br from-white to-[#fbfdff] p-[18px] text-left shadow-[0_5px_16px_rgba(34,64,102,.045)] transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-[#a8c0e6] hover:shadow-[0_11px_24px_rgba(34,64,102,.11)]"
    >
      <div className="text-[13px] font-bold tracking-[.01em] text-[#E97132]">{label}</div>
      <div className="mt-2 text-[22px] leading-[1.18] font-extrabold tracking-[-.01em] text-[#0057FF]">
        {current.length} Documents
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-[7px]">
        {badges.length ? (
          badges.map(([text, key]) => (
            <span key={key} className={cn('inline-flex items-center rounded-full px-[9px] py-[5px] text-[10px] font-extrabold', PILL[key])}>
              {text}
            </span>
          ))
        ) : (
          <span className={cn('inline-flex items-center rounded-full px-[9px] py-[5px] text-[10px] font-extrabold', PILL.na)}>
            Not Applicable
          </span>
        )}
      </div>
      {next && nextStatus ? (
        <div
          className={cn(
            'mt-auto inline-flex self-start rounded-lg border px-[9px] py-1.5 text-[10px] font-extrabold',
            captionTone(nextStatus.days ?? 0),
          )}
          style={{ marginTop: 'auto' }}
        >
          Next expiry · {fmtDmy(next.expiry)} · {nextStatus.label}
        </div>
      ) : records.length ? (
        <div className="mt-auto pt-2.5 text-[10px] text-[#75889a]">No applicable expiry date entered</div>
      ) : null}
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Uploaded copies of one record
// ---------------------------------------------------------------------------------------------------------------------

function RecordDocuments({ plantId, recordId, uploadRef }: { plantId: string; recordId: string; uploadRef: (open: () => void) => void }) {
  const q = useComplianceDocuments(plantId, recordId);
  const upload = useUploadComplianceDocument(plantId);
  const fileRef = useRef<HTMLInputElement>(null);
  uploadRef(() => fileRef.current?.click());

  return (
    <div className="mt-[11px] grid gap-1.5 rounded-[10px] border border-[#e2eaf2] bg-[#f8fafc] p-2.5">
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
      {q.isLoading ? (
        <Skeleton className="h-6 rounded" />
      ) : !q.data?.length ? (
        <div className="text-[12px] font-extrabold text-[#60758c]">
          {upload.isPending ? 'Uploading…' : 'No document copies uploaded yet'}
        </div>
      ) : (
        <>
          <div className="text-[12px] font-extrabold text-[#60758c]">
            Document history · {q.data.length} {q.data.length === 1 ? 'copy' : 'copies'}
            {upload.isPending ? ' · uploading…' : ''}
          </div>
          {q.data.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-2.5 rounded-lg bg-white px-2 py-[7px]">
              <span className="grid min-w-0">
                <b className="text-[12px] text-[#294b68]">
                  Version {d.version} · {d.version === 1 ? 'Original' : 'Renewed copy'}
                </b>
                <small className="text-[11px] break-words text-[#71859a]">
                  {d.fileName} · {fmtDateTime(d.uploadedAt)}
                </small>
              </span>
              <button
                type="button"
                className="shrink-0 cursor-pointer rounded-[7px] border border-[#d5e0ec] bg-[#f4f8ff] px-[9px] py-1.5 text-[12px] font-bold text-[#2459bd]"
                onClick={() => void openComplianceDocument(plantId, recordId, d.id)}
              >
                <Download className="mr-1 inline size-3" />
                Download
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Form state
// ---------------------------------------------------------------------------------------------------------------------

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
  validFrom: string; // as typed: DD-MM-YYYY
  expiry: string;
  applicability: Applicability;
  notes: string;
};
const BLANK_FORM: FormState = {
  document: '', copyType: 'original', authority: '', bgNumber: '', bgValue: '', policyNumber: '', sumAssuredValue: '',
  premiumAmount: '', personsInsuredNo: '', validFrom: '', expiry: '', applicability: 'applicable', notes: '',
};
const dmyOrBlank = (iso: string | null) => (iso ? fmtDmy(iso) : '');
function toForm(r: ComplianceRecord): FormState {
  return {
    document: r.document, copyType: r.copyType, authority: r.authority ?? '', bgNumber: r.bgNumber ?? '',
    bgValue: fmtAmount(r.bgValue), policyNumber: r.policyNumber ?? '', sumAssuredValue: fmtAmount(r.sumAssuredValue),
    premiumAmount: fmtAmount(r.premiumAmount), personsInsuredNo: r.personsInsuredNo?.toString() ?? '',
    validFrom: dmyOrBlank(r.validFrom), expiry: dmyOrBlank(r.expiry), applicability: r.applicability, notes: r.notes ?? '',
  };
}
/** Renewal / Amendment / New start from the earlier copy's details with the dates cleared — as the client's form does. */
function prefillFrom(source: ComplianceRecord, f: FormState): FormState {
  return {
    ...f,
    authority: source.authority ?? '', bgNumber: source.bgNumber ?? '', bgValue: fmtAmount(source.bgValue),
    policyNumber: source.policyNumber ?? '', sumAssuredValue: fmtAmount(source.sumAssuredValue),
    premiumAmount: fmtAmount(source.premiumAmount), personsInsuredNo: source.personsInsuredNo?.toString() ?? '',
    applicability: source.applicability, notes: source.notes ?? '', validFrom: '', expiry: '',
  };
}
const numOrUndef = (s: string) => (rawAmount(s) === '' ? undefined : Number(rawAmount(s)));
const numOrNull = (s: string) => (rawAmount(s) === '' ? null : Number(rawAmount(s)));

function Label({ text, hidden, wide, children }: { text: string; hidden?: boolean; wide?: boolean; children: ReactNode }) {
  if (hidden) return null;
  return (
    <label className={cn('grid gap-1 text-[12px] font-bold text-[#60758c]', wide && 'sm:col-span-2')}>
      {text}
      {children}
    </label>
  );
}
const INPUT =
  'min-h-10 w-full rounded-lg border border-[#d4dfeb] bg-white px-[9px] py-2 text-[13px] text-[#263f58] outline-none placeholder:text-[#9db0c3] focus:border-[#347ce2] read-only:bg-[#f1f5f9]';

/** Document / policy name: type a new one or pick one already saved for this card (▾). */
function DocumentPicker({ value, names, onChange, onCommit }: {
  value: string;
  names: string[];
  onChange: (v: string) => void;
  onCommit: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const q = showAll ? '' : value.trim().toLowerCase();
  const matches = names.filter((n) => !q || n.toLowerCase().includes(q));
  return (
    <div className="relative flex items-stretch">
      <input
        className={cn(INPUT, 'pr-[38px]')}
        value={value}
        placeholder="Search or enter a document name"
        autoComplete="off"
        required
        onFocus={() => { setShowAll(true); setOpen(true); }}
        onChange={(e) => { setShowAll(false); setOpen(true); onChange(e.target.value); }}
        onBlur={() => { setOpen(false); onCommit(value); }}
      />
      <button
        type="button"
        aria-label="Show saved document names"
        className="absolute top-[3px] right-[3px] bottom-[3px] w-8 cursor-pointer rounded-md bg-[#eff5fc] text-[15px] text-[#2459bd]"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => { setShowAll(true); setOpen((o) => !o); }}
      >
        ▾
      </button>
      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+3px)] z-50 max-h-[190px] overflow-auto rounded-[9px] border border-[#cbd9e8] bg-white p-1 shadow-[0_8px_20px_#193e5b22]">
          {matches.length ? (
            matches.map((n) => (
              <button
                key={n}
                type="button"
                className="block w-full cursor-pointer rounded-md px-[9px] py-2 text-left text-[13px] text-[#294b68] hover:bg-[#edf5ff]"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(n); onCommit(n); setOpen(false); }}
              >
                {n}
              </button>
            ))
          ) : (
            <div className="px-[9px] py-2 text-[12px] text-[#71859a]">No saved documents match. You can enter a new name.</div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The popup
// ---------------------------------------------------------------------------------------------------------------------

export function ComplianceDetailModal({
  plantId,
  plants,
  kind,
  records,
  allRecords,
  onOpenChange,
}: {
  /** One plant's tracker (plant-operator page). Leave out, and give `plants`, for the Client Admin's many-plant tracker. */
  plantId?: string;
  plants?: Array<{ plantId: string; name: string; code?: string; capacityMld?: number }>;
  kind: ComplianceKind | null;
  /** This card's records. */
  records: ComplianceRecord[];
  /** Every card's records — document families are numbered across all six cards of a plant. */
  allRecords: ComplianceRecord[];
  onOpenChange: (open: boolean) => void;
}) {
  const label = COMPLIANCE_KINDS.find((k) => k.id === kind)?.label ?? '';
  const { create, patch, del } = useComplianceActions();
  const [editing, setEditing] = useState<string | null>(null); // 'new' | record id | null
  const [editorOpen, setEditorOpen] = useState(false);
  const [target, setTarget] = useState<string>(plantId ?? plants?.[0]?.plantId ?? '');
  const [form, setForm] = useState<FormState>(BLANK_FORM);
  const [error, setError] = useState<string | null>(null);
  const uploaders = useRef(new Map<string, () => void>());
  const editorRef = useRef<HTMLDetailsElement>(null);
  const [scrollTick, setScrollTick] = useState(0); // bumps whenever Add / Edit opens the form, so it scrolls into view
  useEffect(() => {
    if (scrollTick === 0) return;
    const t = setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [scrollTick]);
  const set = (p: Partial<FormState>) => setForm((f) => ({ ...f, ...p }));
  const nameOf = (id: string | undefined) => plants?.find((p) => p.plantId === id)?.name;
  const sorted = [...records].sort((a, b) => ((a.expiry ?? '9999') < (b.expiry ?? '9999') ? -1 : 1));
  const startOpen = editorOpen || records.length === 0;
  const isNew = editing === null || editing === 'new'; // the form is also open (as a new record) when the card is empty
  const withPlant = !plantId;

  // Codes are per plant: only the chosen plant's records are used to number a new document.
  const plantRecords = useMemo(
    () => allRecords.filter((r) => (plantId ? true : (r.plantId ?? '') === target)),
    [allRecords, plantId, target],
  );
  const code = kind
    ? previewCode({ kind, document: form.document, copyType: form.copyType, id: isNew ? null : editing }, plantRecords)
    : null;
  const savedNames = [...new Set(records.map((r) => r.document).filter(Boolean))];

  const maybePrefill = (copyType: CopyType, document: string) => {
    if (!isNew || copyType === 'original' || !kind || !document.trim()) return;
    const source = findSource(kind, document.trim(), '', plantRecords);
    if (source) setForm((f) => prefillFrom(source as ComplianceRecord, { ...f, document, copyType }));
  };

  const openAdd = () => {
    setError(null);
    setForm(BLANK_FORM);
    setTarget(plantId ?? plants?.[0]?.plantId ?? '');
    setEditing('new');
    setEditorOpen(true);
    setScrollTick((n) => n + 1);
  };
  const openEdit = (r: ComplianceRecord) => {
    setError(null);
    setForm(toForm(r));
    setTarget(plantId ?? r.plantId ?? '');
    setEditing(r.id);
    setEditorOpen(true);
    setScrollTick((n) => n + 1);
  };
  const close = (o: boolean) => {
    if (!o) { setEditing(null); setEditorOpen(false); setError(null); setForm(BLANK_FORM); }
    onOpenChange(o);
  };

  async function save() {
    if (!kind) return;
    if (!form.document.trim()) return setError('Enter a document / policy name.');
    if (!target) return setError('Choose the plant this record belongs to.');
    const vf = parseDmy(form.validFrom);
    const ex = parseDmy(form.expiry);
    if (vf === 'invalid' || ex === 'invalid') return setError('Enter a valid date as DD-MM-YYYY.');
    setError(null);
    const isBg = kind === 'bank_guarantee';
    const isIns = kind === 'insurance';
    try {
      if (isNew) {
        const body: ComplianceInput = {
          kind, document: form.document.trim(), copyType: form.copyType, authority: form.authority.trim() || undefined,
          bgNumber: isBg ? form.bgNumber.trim() || undefined : undefined, bgValue: isBg ? numOrUndef(form.bgValue) : undefined,
          policyNumber: isIns ? form.policyNumber.trim() || undefined : undefined,
          sumAssuredValue: isIns ? numOrUndef(form.sumAssuredValue) : undefined,
          premiumAmount: isIns ? numOrUndef(form.premiumAmount) : undefined,
          personsInsuredNo: isIns ? numOrUndef(form.personsInsuredNo) : undefined,
          validFrom: vf ?? undefined, expiry: ex ?? undefined, applicability: form.applicability, notes: form.notes.trim() || undefined,
        };
        await create.mutateAsync({ plantId: target, body });
      } else if (editing) {
        const body: ComplianceEdit = {
          document: form.document.trim(), copyType: form.copyType, authority: form.authority.trim() || null,
          bgNumber: isBg ? form.bgNumber.trim() || null : null, bgValue: isBg ? numOrNull(form.bgValue) : null,
          policyNumber: isIns ? form.policyNumber.trim() || null : null,
          sumAssuredValue: isIns ? numOrNull(form.sumAssuredValue) : null,
          premiumAmount: isIns ? numOrNull(form.premiumAmount) : null,
          personsInsuredNo: isIns ? numOrNull(form.personsInsuredNo) : null,
          validFrom: vf, expiry: ex, applicability: form.applicability, notes: form.notes.trim() || null,
        };
        await patch.mutateAsync({ plantId: target, id: editing, body });
      }
      setEditing(null);
      setEditorOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const isInsurance = kind === 'insurance';
  const isBg = kind === 'bank_guarantee';
  const busy = create.isPending || patch.isPending;
  const exportTable = () => complianceExportTable(sorted, label, withPlant ? plantGroups : undefined);

  const renderRecord = (r: ComplianceRecord) => {
      const st = complianceStatus(r);
      const plantName = withPlant ? (r.plantName ?? nameOf(r.plantId)) : undefined;
      const rowPlant = plantId ?? r.plantId ?? target;
      const cell = (dt: string, dd: ReactNode, cls?: string) => (
        <div className="min-w-0 rounded-lg bg-[#f5f8fb] px-[9px] py-[7px]">
          <dt className="text-[11px] text-[#74889c]">{dt}</dt>
          <dd className={cn('mt-[3px] text-[13px] font-bold break-words text-[#294b68]', cls)}>{dd}</dd>
        </div>
      );
      return (
        <article key={r.id} className="rounded-xl border border-[#dce6ef] bg-white p-[13px]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-bold text-[#203d59]">{r.document || label}</h3>
              <span className={cn('mt-[5px] inline-flex items-center rounded-full border px-2 py-[3px] text-[11px] font-extrabold tracking-[.02em]', COPY_CHIP[r.copyType])}>
                {copyLabel(r.copyType)}
              </span>
              <p className="mt-[3px] text-[12px] text-[#71859a]">
                {plantName ? `${plantName} · ` : ''}
                {r.authority || 'Issuing authority not entered'}
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              {([
                ['Upload Copy', () => uploaders.current.get(r.id)?.(), ''],
                ['Edit', () => openEdit(r), ''],
                ['Remove', () => {
                  if (confirm(`Remove ${r.document || 'this compliance record'}?`)) del.mutate({ plantId: rowPlant, id: r.id });
                }, 'text-[#b42318]'],
              ] as const).map(([text, fn, cls]) => (
                <button
                  key={text}
                  type="button"
                  disabled={text === 'Remove' && del.isPending}
                  onClick={fn}
                  className={cn('cursor-pointer rounded-[9px] border border-[#d5e0ec] bg-white px-2 py-[5px] text-[12px] font-bold text-[#2459bd]', cls)}
                >
                  {text === 'Upload Copy' && <UploadCloud className="mr-1 inline size-3" />}
                  {text}
                </button>
              ))}
            </div>
          </div>
          <RecordDocuments plantId={rowPlant} recordId={r.id} uploadRef={(fn) => uploaders.current.set(r.id, fn)} />
          <dl className="mt-[11px] grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
            {cell('Document Code Number', r.codeNo || '—')}
            {cell('Valid from', fmtDmy(r.validFrom))}
            {cell('Expiry date', fmtDmy(r.expiry))}
            <div className="min-w-0 rounded-lg bg-[#f5f8fb] px-[9px] py-[7px]">
              <dt className="text-[11px] text-[#74889c]">Renewal status</dt>
              <dd className="mt-[3px]">
                <span className={cn('inline-flex items-center rounded-full px-[9px] py-[5px] text-[12px] font-extrabold', PILL[st.key])}>{st.label}</span>
              </dd>
            </div>
            {cell('Applicability', r.applicability === 'not_applicable' ? 'Not Applicable' : 'Applicable')}
            {cell('Copy type', copyLabel(r.copyType))}
            {isBg && cell('BG Number', r.bgNumber || '—')}
            {isBg && cell('BG Value', fmtAmount(r.bgValue) || '—')}
            {isInsurance && cell('Policy Number', r.policyNumber || '—')}
            {isInsurance && cell('Sum Assured Value', fmtAmount(r.sumAssuredValue) || '—')}
            {isInsurance && cell('Premium Amount', fmtAmount(r.premiumAmount) || '—')}
            {isInsurance && isWorkmenCompensation(r.document) && cell('Persons Insured No', r.personsInsuredNo ?? '—')}
          </dl>
          {r.notes && <p className="mt-2 text-[12px] text-[#71859a]">{r.notes}</p>}
        </article>
      );
  };

  /** Client Admin: the records grouped under one heading per plant, as the 9-plant dashboard does. */
  const plantGroups = withPlant
    ? [
        ...(plants ?? []).map((p) => ({
          id: p.plantId,
          title: [p.name, p.code && p.code !== p.name ? p.code : null, p.capacityMld ? `${fmtNum(p.capacityMld, 0)} MLD` : null].filter(Boolean).join(' · '),
          list: sorted.filter((r) => r.plantId === p.plantId),
        })),
      ].filter((g) => g.list.length > 0)
    : [];

  return (
    <Modal
      open={kind !== null}
      onOpenChange={close}
      size="2xl"
      title={<span className="text-[24px] font-bold text-[#174bff]">{label}</span>}
      description={`${records.length} tracked ${records.length === 1 ? 'record' : 'records'}${withPlant && plants ? ` · ${plants.length} selected ${plants.length === 1 ? 'plant' : 'plants'}` : ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={() => exportComplianceExcel(exportTable(), label)}>Export Excel</Button>
          <Button variant="secondary" onClick={() => exportCompliancePdf(exportTable(), label)}>Export PDF</Button>
          <Button variant="secondary" onClick={() => close(false)}>Close</Button>
        </>
      }
    >
      <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] text-[#71859a]">
            Renewal status is calculated from the expiry date; due soon means within 60 days.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] bg-gradient-to-br from-[#2157ca] to-[#347ce2] px-3.5 py-[9px] text-[13px] font-bold text-white"
          >
            <Plus className="size-3.5" />
            Add a compliance record
          </button>
        </div>

        {sorted.length === 0 && (
          <div className="rounded-[11px] border border-dashed border-[#c9d9e8] bg-white p-4 text-[13px] text-[#71859a]">
            No {label} records entered yet. Add the document details below to start tracking expiry and renewal dates.
          </div>
        )}

        {withPlant ? (
          <div className="space-y-3">
            {plantGroups.map((g) => (
              <section key={g.id} className="rounded-[15px] border border-[#d8e3ed] bg-white p-3.5">
                <h3 className="mb-2.5 text-[17px] font-bold text-[#203d59]">{g.title}</h3>
                <div className="grid gap-2.5">{g.list.map(renderRecord)}</div>
              </section>
            ))}
          </div>
        ) : (
          <div className="grid gap-2.5">{sorted.map(renderRecord)}</div>
        )}

        <details
          ref={editorRef}
          className="rounded-xl border border-[#d9e4ef] bg-[#f7f9fc]"
          open={startOpen}
          onToggle={(e) => setEditorOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary
            className="cursor-pointer list-none rounded-xl px-[11px] py-2 text-sm font-bold text-[#2459bd]"
            onClick={(e) => {
              // The tracker opens the blank form when you click the heading while it is closed.
              if (!startOpen) { e.preventDefault(); openAdd(); }
            }}
          >
            {isNew ? 'Add a compliance record' : 'Edit compliance record'}
          </summary>
          <form
            className="grid gap-2.5 border-t border-[#dce6ef] p-[13px] sm:grid-cols-2"
            onSubmit={(e) => { e.preventDefault(); void save(); }}
          >
            {error && <p className="text-[13px] font-semibold text-[#b42318] sm:col-span-2">{error}</p>}
            {withPlant && plants && (
              <Label text="Plant" wide>
                <select className={INPUT} value={target} disabled={!isNew} onChange={(e) => setTarget(e.target.value)}>
                  {plants.map((p) => <option key={p.plantId} value={p.plantId}>{p.name}</option>)}
                </select>
              </Label>
            )}
            <Label text="Copy Type">
              <select
                className={INPUT}
                value={form.copyType}
                onChange={(e) => {
                  const copyType = e.target.value as CopyType;
                  set({ copyType });
                  maybePrefill(copyType, form.document);
                }}
              >
                {(['original', 'renewal', 'amendment', 'new'] as const).map((c) => <option key={c} value={c}>{copyLabel(c)}</option>)}
              </select>
            </Label>
            <Label text="Document / Policy Name">
              <DocumentPicker
                value={form.document}
                names={savedNames}
                onChange={(document) => set({ document })}
                onCommit={(document) => maybePrefill(form.copyType, document)}
              />
            </Label>
            <Label text="Document Code Number">
              <input className={INPUT} value={code?.codeNo ?? ''} placeholder="Auto-generated" readOnly />
            </Label>
            <Label text="Issuing Authority">
              <input className={INPUT} value={form.authority} maxLength={200} placeholder="Authority / insurer / bank" onChange={(e) => set({ authority: e.target.value })} />
            </Label>
            <Label text="BG Number" hidden={!isBg}>
              <input className={INPUT} value={form.bgNumber} maxLength={80} placeholder="Bank Guarantee number" onChange={(e) => set({ bgNumber: e.target.value })} />
            </Label>
            <Label text="BG Value" hidden={!isBg}>
              <AmountInput value={form.bgValue} onChange={(bgValue) => set({ bgValue })} />
            </Label>
            <Label text="Policy Number" hidden={!isInsurance}>
              <input className={INPUT} value={form.policyNumber} maxLength={80} placeholder="Insurance policy number" onChange={(e) => set({ policyNumber: e.target.value })} />
            </Label>
            <Label text="Sum Assured Value" hidden={!isInsurance}>
              <AmountInput value={form.sumAssuredValue} onChange={(sumAssuredValue) => set({ sumAssuredValue })} />
            </Label>
            <Label text="Premium Amount" hidden={!isInsurance}>
              <AmountInput value={form.premiumAmount} onChange={(premiumAmount) => set({ premiumAmount })} />
            </Label>
            <Label text="Persons Insured No" hidden={!(isInsurance && isWorkmenCompensation(form.document))}>
              <input className={INPUT} type="number" min={0} step={1} value={form.personsInsuredNo} placeholder="Number of persons insured" onChange={(e) => set({ personsInsuredNo: e.target.value })} />
            </Label>
            <Label text="Valid From">
              <TypedDateField value={form.validFrom} onChange={(validFrom) => set({ validFrom })} />
            </Label>
            <Label text="Expiry / Renewal Date">
              <TypedDateField value={form.expiry} onChange={(expiry) => set({ expiry })} />
            </Label>
            <div className="grid gap-1 text-[12px] font-bold text-[#60758c]">
              Applicability
              <div className="flex min-h-10 flex-wrap items-center gap-2.5">
                {([['applicable', 'Applicable'], ['not_applicable', 'Not Applicable']] as const).map(([v, text]) => {
                  const on = form.applicability === v;
                  return (
                    <label
                      key={v}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-[15px] font-semibold transition-colors',
                        on ? 'border-[#347ce2] bg-[#eff5fc] text-[#2459bd]' : 'border-[#d4dfeb] bg-white text-[#526579] hover:border-[#a8c0e6]',
                      )}
                    >
                      <input
                        type="checkbox"
                        className="size-4 cursor-pointer accent-[#2157ca]"
                        checked={on}
                        onChange={() => set({ applicability: v })}
                      />
                      {text}
                    </label>
                  );
                })}
              </div>
            </div>
            <Label text="Notes" wide>
              <textarea className={cn(INPUT, 'min-h-20 resize-y')} maxLength={1000} placeholder="Coverage, renewal steps, or other useful notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Label>
            <div className="flex items-center gap-2 sm:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="cursor-pointer rounded-[9px] bg-gradient-to-br from-[#2157ca] to-[#347ce2] px-3.5 py-[9px] text-[13px] font-bold text-white disabled:opacity-60"
              >
                {busy && <Spinner className="mr-1.5 inline size-3.5" />}
                Save Record
              </button>
              {!isNew && (
                <button type="button" className="cursor-pointer rounded-[9px] border border-[#d5e0ec] bg-white px-3.5 py-[9px] text-[13px] font-bold text-[#2459bd]"
                  onClick={() => { setEditing(null); setEditorOpen(false); setError(null); setForm(BLANK_FORM); }}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </details>
      </div>
    </Modal>
  );
}

/** Amount: raw digits while typing, Indian grouping (10,00,000) once you leave the field. */
function AmountInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      className={INPUT}
      type="text"
      inputMode="decimal"
      placeholder="e.g. 10,00,000"
      value={value}
      onFocus={(e) => onChange(rawAmount(e.target.value))}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => onChange(fmtAmount(e.target.value))}
    />
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The two places the group is shown
// ---------------------------------------------------------------------------------------------------------------------

function Grid({ records, onOpen }: { records: ComplianceRecord[]; onOpen: (k: ComplianceKind) => void }) {
  return (
    <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
      {COMPLIANCE_KINDS.map((k) => (
        <KindCard key={k.id} label={k.label} records={records.filter((r) => r.kind === k.id)} onOpen={() => onOpen(k.id)} />
      ))}
    </div>
  );
}

/** Statutory Compliance group: one card per document kind, each opening the full record list + editor. */
export function StatutoryComplianceSection({ plantId }: { plantId: string }) {
  const q = useCompliance(plantId);
  const [openKind, setOpenKind] = useState<ComplianceKind | null>(null);
  const records = q.data ?? [];

  if (q.isLoading) return <Skeleton className="rounded-card h-40" />;
  if (q.isError) {
    return <EmptyState icon={<ClipboardList />} title="Could not load compliance records" description={errorMessage(q.error)} />;
  }
  return (
    <>
      <Grid records={records} onOpen={setOpenKind} />
      <ComplianceDetailModal
        plantId={plantId}
        kind={openKind}
        records={openKind ? records.filter((r) => r.kind === openKind) : []}
        allRecords={records}
        onOpenChange={(o) => !o && setOpenKind(null)}
      />
    </>
  );
}

/** Client Admin: the same six cards, counting the latest documents of every selected plant. */
export function StatutoryComplianceAcross({
  plants,
}: {
  plants: Array<{ plantId: string; name: string; code?: string; capacityMld?: number }>;
}) {
  const q = useComplianceAcross(plants.map((p) => p.plantId));
  const [openKind, setOpenKind] = useState<ComplianceKind | null>(null);
  const records = q.data ?? [];

  if (q.isLoading) return <Skeleton className="rounded-card h-40" />;
  if (q.isError) {
    return <EmptyState icon={<ClipboardList />} title="Could not load compliance records" description={errorMessage(q.error)} />;
  }
  return (
    <>
      <Grid records={records} onOpen={setOpenKind} />
      <ComplianceDetailModal
        plants={plants}
        kind={openKind}
        records={openKind ? records.filter((r) => r.kind === openKind) : []}
        allRecords={records}
        onOpenChange={(o) => !o && setOpenKind(null)}
      />
    </>
  );
}

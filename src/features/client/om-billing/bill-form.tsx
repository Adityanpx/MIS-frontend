'use client';

import { useState, type ReactNode } from 'react';
import { DateField } from '@/components/date/date-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { todayIST } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { useClientAuth } from '@/lib/auth/client-auth';
import type { BillInput } from './hooks';
import { billDate, billMonth, rupee } from './money';
import { OM_CATEGORIES, type OmBillFields, type OmCategory } from './types';

interface BillFormProps {
  editing?: OmBillFields | null;
  onSuccess: () => void;
  onCancel: () => void;
  createMutation: { mutateAsync: (body: BillInput) => Promise<unknown>; isPending: boolean };
  patchMutation: { mutateAsync: (args: { id: string; body: Partial<Omit<BillInput, 'plantId'>> }) => Promise<unknown>; isPending: boolean };
}

function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Last day of the month of an ISO date. */
function monthEndIso(iso: string): string {
  const [y, m] = iso.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

const ReadOnly = ({ value, className }: { value: string; className?: string }) => (
  <Input readOnly tabIndex={-1} value={value} className={cn(IN, 'bg-canvas', className)} />
);

/** A tinted block of the form with a small title. Children place themselves on a 12-column grid. */
function Block({ title, tone, children }: { title?: string; tone?: 'brand' | 'danger'; children: ReactNode }) {
  const bg = tone === 'brand' ? 'bg-brand-50/60 border-brand-100' : tone === 'danger' ? 'bg-danger-50/70 border-danger-100' : 'border-line';
  const ink = tone === 'danger' ? 'text-danger-600' : 'text-brand-700';
  return (
    <div className={cn('rounded-2xl border p-3', bg)}>
      {title && <h4 className={cn('mb-2 text-[11px] font-bold tracking-wide uppercase', ink)}>{title}</h4>}
      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2 lg:grid-cols-12">{children}</div>
    </div>
  );
}

const IN = 'h-9 px-3.5 text-[13px]';

/** The client's "Add Monthly Bill" form: GST, total, short certified amount and the due date (submission + the days entered) calculate live. */
export function BillForm({ editing, onSuccess, onCancel, createMutation, patchMutation }: BillFormProps) {
  const { profile } = useClientAuth();
  const plants = profile?.plants.filter((p) => p.setupStatus !== 'closed') ?? [];
  const isCA = !!profile?.user.isClientAdmin;

  const [plantId, setPlantId] = useState(editing?.plantId ?? plants[0]?.plantId ?? '');
  const [category, setCategory] = useState<OmCategory>(editing?.category ?? 'O&M');
  const [submissionDate, setSubmissionDate] = useState<string | null>(editing?.submissionDate ?? null);
  const [serviceFrom, setServiceFrom] = useState<string | null>(editing?.serviceFrom ?? null);
  const [serviceTo, setServiceTo] = useState<string | null>(editing?.serviceTo ?? null);
  const [dueDays, setDueDays] = useState(() => {
    if (!editing) return '45';
    const gap = Math.round((Date.parse(`${editing.dueDate}T00:00:00Z`) - Date.parse(`${editing.submissionDate}T00:00:00Z`)) / 86_400_000);
    return String(Number.isFinite(gap) && gap >= 0 ? gap : 45);
  });
  const [gstRate, setGstRate] = useState(editing ? String(Math.round(editing.gstRate * 10000) / 100) : '18');
  const [fixedCharge, setFixedCharge] = useState(editing ? String(editing.fixedCharge) : '');
  const [variableCharge, setVariableCharge] = useState(editing ? String(editing.variableCharge) : '');
  const [sdDeduction, setSdDeduction] = useState(editing ? String(editing.sdDeduction) : '0');
  const [penaltyDeduction, setPenaltyDeduction] = useState(editing ? String(editing.penaltyDeduction) : '0');
  const [withholdDeduction, setWithholdDeduction] = useState(editing ? String(editing.withholdDeduction) : '0');
  const [withholdReleased, setWithholdReleased] = useState(editing ? String(editing.withholdReleased) : '0');
  const [statutoryDeduction, setStatutoryDeduction] = useState(editing ? String(editing.statutoryDeduction) : '0');
  const [otherDeduction, setOtherDeduction] = useState(editing ? String(editing.otherDeduction) : '0');
  const [certifiedInput, setCertifiedInput] = useState(
    editing && editing.certifiedAmount !== null ? String(editing.certifiedAmount) : '',
  );
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const busy = createMutation.isPending || patchMutation.isPending;
  const num = (s: string) => {
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  // Live figures, the same rules as the ledger (Excel: M, T, U)
  const beforeGst = num(fixedCharge) + num(variableCharge);
  const rate = Math.min(num(gstRate), 100) / 100;
  const gstAmount = Math.round(beforeGst * rate * 100) / 100;
  const totalAmount = beforeGst + gstAmount;
  const netPayable =
    totalAmount -
    num(sdDeduction) -
    num(penaltyDeduction) -
    num(withholdDeduction) -
    num(statutoryDeduction) -
    num(otherDeduction) +
    num(withholdReleased);
  // typed by the user; empty = not certified yet, so nothing is short
  const certified = certifiedInput.trim() === '' ? null : num(certifiedInput);
  const shortCertified = certified === null ? 0 : Math.round((netPayable - certified) * 100) / 100;
  const totalDeduction =
    num(sdDeduction) + num(statutoryDeduction) + num(penaltyDeduction) + num(withholdDeduction) + num(otherDeduction);
  const daysOk = /^\d{1,4}$/.test(dueDays.trim()) && Number(dueDays) <= 3650;
  const dueDate = submissionDate && daysOk ? addDaysIso(submissionDate, Number(dueDays)) : null;

  const today = todayIST();
  /** The last day "Work Done Period Up To" can take: the end of the From month, but never after today. */
  const lastServiceDay = (from: string) => {
    const end = monthEndIso(from);
    return end < today ? end : today;
  };

  function pickServiceFrom(d: string | null) {
    setServiceFrom(d);
    // the period stays inside one month: default "Up To" to the month end
    if (d && (!serviceTo || serviceTo < d || serviceTo.slice(0, 7) !== d.slice(0, 7))) setServiceTo(lastServiceDay(d));
  }

  async function save() {
    if (!plantId) return setError('Select a plant.');
    if (!serviceFrom || !serviceTo) return setError('Enter the service period (from and to).');
    if (serviceTo < serviceFrom) return setError('Service To must not be before Service From.');
    if (serviceTo.slice(0, 7) !== serviceFrom.slice(0, 7)) return setError('The work done period must be within one month.');
    if (serviceTo > today) return setError('The work done period cannot be after today.');
    if (!submissionDate) return setError('Enter the submission date.');
    if (submissionDate > today) return setError('The bill submission date cannot be after today.');
    if (certified !== null && shortCertified < 0) return setError('Client certified amount cannot be more than the net payable amount.');
    if (!daysOk) return setError('Enter the payment due days as a whole number (0 to 3650).');
    if (!fixedCharge && !variableCharge) return setError('Enter at least a fixed or variable amount.');
    setError(null);
    const body = {
      category,
      serviceFrom,
      serviceTo,
      submissionDate,
      dueDays: Number(dueDays),
      gstRate: rate,
      fixedCharge: num(fixedCharge),
      variableCharge: num(variableCharge),
      sdDeduction: num(sdDeduction),
      penaltyDeduction: num(penaltyDeduction),
      withholdDeduction: num(withholdDeduction),
      withholdReleased: num(withholdReleased),
      statutoryDeduction: num(statutoryDeduction),
      otherDeduction: num(otherDeduction),
      certifiedAmount: certified,
      notes: notes.trim() || undefined,
    };
    try {
      if (editing) await patchMutation.mutateAsync({ id: editing.id, body });
      else await createMutation.mutateAsync({ plantId, ...body });
      onSuccess();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Card className="border-dashed p-4">
      {error && <p className="text-danger-600 mb-3 text-xs font-medium">{error}</p>}

      <div className="space-y-2.5">
        <Block tone="brand" title="Bill details">
          {isCA && plants.length > 1 && !editing && (
            <Field label="Plant" required className="lg:col-span-6">
              <Select
                size="sm"
                value={plantId}
                onValueChange={setPlantId}
                options={plants.map((p) => ({ value: p.plantId, label: `${p.name} (${p.code})` }))}
              />
            </Field>
          )}

          <Field label="Bill Category" required className="lg:col-span-3 lg:col-start-1">
            <Select size="sm" value={category} onValueChange={(v) => setCategory(v as OmCategory)} options={OM_CATEGORIES.map((c) => ({ value: c, label: c }))} />
          </Field>
          <Field label="Billing Month" className="lg:col-span-3">
            <ReadOnly value={serviceFrom ? billMonth(serviceFrom) : 'Taken from Work Done Period From'} />
          </Field>

          <Field label="Bill Submission Date" required className="lg:col-span-4 lg:col-start-1">
            <DateField size="sm" value={submissionDate} onChange={setSubmissionDate} max={today} />
          </Field>
          <Field label="Work Done Period From" required className="lg:col-span-4">
            <DateField size="sm" value={serviceFrom} onChange={pickServiceFrom} max={today} />
          </Field>
          <Field label="Work Done Period Up To" required className="lg:col-span-4">
            <DateField
              size="sm"
              value={serviceTo}
              onChange={setServiceTo}
              min={serviceFrom}
              max={serviceFrom ? lastServiceDay(serviceFrom) : today}
            />
          </Field>

          <Field label="Payment Due (days after submission)" required className="lg:col-span-3 lg:col-start-1">
            <Input className={IN} inputMode="numeric" value={dueDays} onChange={(e) => setDueDays(e.target.value)} placeholder="45" />
          </Field>
          <Field label="Payment Due Date" className="lg:col-span-3">
            <ReadOnly value={dueDate ? billDate(dueDate) : 'Submission date + days'} />
          </Field>

          <Field label="Fixed Billing Before GST (₹)" required className="lg:col-span-3 lg:col-start-1">
            <Input className={IN} inputMode="decimal" value={fixedCharge} onChange={(e) => setFixedCharge(e.target.value)} placeholder="0" />
          </Field>
          <Field label="Variable Billing Before GST (₹)" required className="lg:col-span-3">
            <Input className={IN} inputMode="decimal" value={variableCharge} onChange={(e) => setVariableCharge(e.target.value)} placeholder="0" />
          </Field>

          <Field label="GST Rate (%)" required className="lg:col-span-3 lg:col-start-1">
            <Input className={IN} inputMode="decimal" value={gstRate} onChange={(e) => setGstRate(e.target.value)} placeholder="18" />
          </Field>
          <Field label="GST Amount (₹)" className="lg:col-span-3">
            <ReadOnly value={gstAmount.toFixed(2)} />
          </Field>
          <Field label="Total Bill Amount Including GST (₹)" className="lg:col-span-3">
            <ReadOnly value={totalAmount.toFixed(2)} className="text-brand-700 font-semibold" />
          </Field>
        </Block>

        <Block tone="danger" title="Bill Deduction">
          <Field label="Refundable Security Deposit Amount (₹)" className="lg:col-span-3 lg:col-start-1">
            <Input className={IN} inputMode="decimal" value={sdDeduction} onChange={(e) => setSdDeduction(e.target.value)} placeholder="0" />
          </Field>
          <Field label="Statutory Deduction Amount (₹)" className="lg:col-span-3">
            <Input className={IN} inputMode="decimal" value={statutoryDeduction} onChange={(e) => setStatutoryDeduction(e.target.value)} placeholder="0" />
          </Field>
          <Field label="Penalty Deduction Amount (₹)" className="lg:col-span-3">
            <Input className={IN} inputMode="decimal" value={penaltyDeduction} onChange={(e) => setPenaltyDeduction(e.target.value)} placeholder="0" />
          </Field>
          <Field label="Other Deduction Amount (₹)" className="lg:col-span-3">
            <Input className={IN} inputMode="decimal" value={otherDeduction} onChange={(e) => setOtherDeduction(e.target.value)} placeholder="0" />
          </Field>

          <Field label="Refundable Withhold Deduction Amount (₹)" className="lg:col-span-3 lg:col-start-1">
            <Input className={IN} inputMode="decimal" value={withholdDeduction} onChange={(e) => setWithholdDeduction(e.target.value)} placeholder="0" />
          </Field>
          <Field label={<span className="text-danger-600 font-bold">Total Deduction Amount (₹)</span>} className="lg:col-span-3">
            <ReadOnly value={totalDeduction.toFixed(2)} className="border-danger-200 text-danger-600 bg-white font-bold" />
          </Field>
        </Block>

        <Block>
          <Field label="Refundable Withhold Released Amount (₹)" className="lg:col-span-3">
            <Input className={IN} inputMode="decimal" value={withholdReleased} onChange={(e) => setWithholdReleased(e.target.value)} placeholder="0" />
          </Field>
          <Field label="Net Payable Amount (₹)" className="lg:col-span-3">
            <ReadOnly value={netPayable.toFixed(2)} />
          </Field>
          <Field label="Client Certified Amount (₹)" className="lg:col-span-3">
            <Input className={IN} inputMode="decimal" value={certifiedInput} onChange={(e) => setCertifiedInput(e.target.value)} placeholder="Enter when certified" />
          </Field>
          <Field label="Short Certified Amount (₹)" className="lg:col-span-3">
            <ReadOnly value={shortCertified.toFixed(2)} className={shortCertified < 0 ? 'text-danger-600' : undefined} />
          </Field>
        </Block>

        <Field label="Notes">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={1} placeholder="Optional bill details" className="min-h-9 py-2 text-[13px]" />
        </Field>
      </div>

      <p className="text-ink-400 mt-3 text-[11px]">
        Net payable = total − total deduction + withhold released. Short certified = net payable − client certified ({rupee(shortCertified)}).
      </p>

      <div className="mt-3 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={() => void save()} disabled={busy}>
          {busy && <Spinner className="size-4" />}
          {editing ? 'Save Bill Changes' : 'Save Bill'}
        </Button>
      </div>
    </Card>
  );
}

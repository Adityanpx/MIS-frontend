'use client';

import { useState } from 'react';
import { DateField } from '@/components/date/date-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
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

const ReadOnly = ({ value }: { value: string }) => <Input readOnly tabIndex={-1} value={value} className="bg-canvas" />;

/** The client's "Add Monthly Bill" form: GST, total, certified amount and the due date (submission + 45 days) calculate live. */
export function BillForm({ editing, onSuccess, onCancel, createMutation, patchMutation }: BillFormProps) {
  const { profile } = useClientAuth();
  const plants = profile?.plants.filter((p) => p.setupStatus !== 'closed') ?? [];
  const isCA = !!profile?.user.isClientAdmin;

  const [plantId, setPlantId] = useState(editing?.plantId ?? plants[0]?.plantId ?? '');
  const [category, setCategory] = useState<OmCategory>(editing?.category ?? 'O&M');
  const [submissionDate, setSubmissionDate] = useState<string | null>(editing?.submissionDate ?? null);
  const [serviceFrom, setServiceFrom] = useState<string | null>(editing?.serviceFrom ?? null);
  const [serviceTo, setServiceTo] = useState<string | null>(editing?.serviceTo ?? null);
  const [gstRate, setGstRate] = useState(editing ? String(Math.round(editing.gstRate * 10000) / 100) : '18');
  const [fixedCharge, setFixedCharge] = useState(editing ? String(editing.fixedCharge) : '');
  const [variableCharge, setVariableCharge] = useState(editing ? String(editing.variableCharge) : '');
  const [sdDeduction, setSdDeduction] = useState(editing ? String(editing.sdDeduction) : '0');
  const [penaltyDeduction, setPenaltyDeduction] = useState(editing ? String(editing.penaltyDeduction) : '0');
  const [withholdDeduction, setWithholdDeduction] = useState(editing ? String(editing.withholdDeduction) : '0');
  const [withholdReleased, setWithholdReleased] = useState(editing ? String(editing.withholdReleased) : '0');
  const [statutoryDeduction, setStatutoryDeduction] = useState(editing ? String(editing.statutoryDeduction) : '0');
  const [otherDeduction, setOtherDeduction] = useState(editing ? String(editing.otherDeduction) : '0');
  const [shortCertified, setShortCertified] = useState(editing ? String(editing.shortCertified) : '0');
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
  const certified = netPayable - num(shortCertified);
  const dueDate = submissionDate ? addDaysIso(submissionDate, 45) : null;

  function pickServiceFrom(d: string | null) {
    setServiceFrom(d);
    // a monthly bill: default "Service To" to the month end
    if (d && (!serviceTo || serviceTo < d)) setServiceTo(monthEndIso(d));
  }

  async function save() {
    if (!plantId) return setError('Select a plant.');
    if (!serviceFrom || !serviceTo) return setError('Enter the service period (from and to).');
    if (serviceTo < serviceFrom) return setError('Service To must not be before Service From.');
    if (!submissionDate) return setError('Enter the submission date.');
    if (!fixedCharge && !variableCharge) return setError('Enter at least a fixed or variable amount.');
    setError(null);
    const body = {
      category,
      serviceFrom,
      serviceTo,
      submissionDate,
      gstRate: rate,
      fixedCharge: num(fixedCharge),
      variableCharge: num(variableCharge),
      sdDeduction: num(sdDeduction),
      penaltyDeduction: num(penaltyDeduction),
      withholdDeduction: num(withholdDeduction),
      withholdReleased: num(withholdReleased),
      statutoryDeduction: num(statutoryDeduction),
      otherDeduction: num(otherDeduction),
      shortCertified: num(shortCertified),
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
    <Card className="border-dashed p-5">
      {error && <p className="text-danger-600 mb-3 text-xs font-medium">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        {isCA && plants.length > 1 && !editing && (
          <Field label="Plant" required>
            <Select
              value={plantId}
              onValueChange={setPlantId}
              options={plants.map((p) => ({ value: p.plantId, label: `${p.name} (${p.code})` }))}
            />
          </Field>
        )}

        <Field label="Bill Category" required>
          <Select value={category} onValueChange={(v) => setCategory(v as OmCategory)} options={OM_CATEGORIES.map((c) => ({ value: c, label: c }))} />
        </Field>

        <Field label="Billing Month">
          <ReadOnly value={serviceFrom ? billMonth(serviceFrom) : 'Taken from Service From'} />
        </Field>

        <Field label="Submission Date" required>
          <DateField value={submissionDate} onChange={setSubmissionDate} />
        </Field>

        <Field label="Service From" required>
          <DateField value={serviceFrom} onChange={pickServiceFrom} />
        </Field>

        <Field label="Service To" required>
          <DateField value={serviceTo} onChange={setServiceTo} min={serviceFrom} />
        </Field>

        <Field label="Payment Due Date">
          <ReadOnly value={dueDate ? billDate(dueDate) : '45 days after submission'} />
        </Field>

        <Field label="Fixed Billing Before GST (₹)" required>
          <Input inputMode="decimal" value={fixedCharge} onChange={(e) => setFixedCharge(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Variable Billing Before GST (₹)" required>
          <Input inputMode="decimal" value={variableCharge} onChange={(e) => setVariableCharge(e.target.value)} placeholder="0" />
        </Field>

        <Field label="GST Rate (%)" required>
          <Input inputMode="decimal" value={gstRate} onChange={(e) => setGstRate(e.target.value)} placeholder="18" />
        </Field>

        <Field label="GST Amount (₹)">
          <ReadOnly value={gstAmount.toFixed(2)} />
        </Field>

        <Field label="Total Bill Amount Including GST (₹)">
          <ReadOnly value={totalAmount.toFixed(2)} />
        </Field>

        <Field label="Security Deposit Deduction (₹)">
          <Input inputMode="decimal" value={sdDeduction} onChange={(e) => setSdDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Penalty Deduction (₹)">
          <Input inputMode="decimal" value={penaltyDeduction} onChange={(e) => setPenaltyDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Withholding Deduction (₹)">
          <Input inputMode="decimal" value={withholdDeduction} onChange={(e) => setWithholdDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Withholding Released (₹)">
          <Input inputMode="decimal" value={withholdReleased} onChange={(e) => setWithholdReleased(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Statutory Deduction Amount (₹)">
          <Input inputMode="decimal" value={statutoryDeduction} onChange={(e) => setStatutoryDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Other Deduction Amount (₹)">
          <Input inputMode="decimal" value={otherDeduction} onChange={(e) => setOtherDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Short Certified Amount (₹)">
          <Input inputMode="decimal" value={shortCertified} onChange={(e) => setShortCertified(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Net Payable Amount (₹)">
          <ReadOnly value={netPayable.toFixed(2)} />
        </Field>

        <Field label="Certified Amount (₹)">
          <ReadOnly value={certified.toFixed(2)} />
        </Field>

        <Field label="Notes" className="sm:col-span-2">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} placeholder="Optional bill details" />
        </Field>
      </div>

      <p className="text-ink-400 mt-3 text-[11px]">
        Net payable = total − (security deposit + penalty + withholding + statutory + other) + withholding released.
        {serviceFrom && serviceTo ? ` Service period ${billDate(serviceFrom)} to ${billDate(serviceTo)}.` : ''} Certified {rupee(certified)}.
      </p>

      <div className="mt-4 flex justify-end gap-2">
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

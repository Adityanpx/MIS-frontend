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
import { fmtDate } from '@/lib/format';
import type { OmBillFields } from './types';

interface BillFormProps {
  editing?: OmBillFields | null;
  onSuccess: () => void;
  onCancel: () => void;
  createMutation: { mutateAsync: (body: BillInput) => Promise<unknown>; isPending: boolean };
  patchMutation: { mutateAsync: (args: { id: string; body: Partial<Omit<BillInput, 'plantId'>> }) => Promise<unknown>; isPending: boolean };
}

/** YYYY-MM → [first day, last day] of that month. */
function periodOf(ym: string): [string, string] {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return [`${ym}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
}

function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Generates YYYY-MM options for the last 24 months. */
function monthOptions(): Array<{ value: string; label: string }> {
  const opts: Array<{ value: string; label: string }> = [];
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    opts.push({ value: ym, label: `${months[d.getMonth()]} ${d.getFullYear()}` });
  }
  return opts;
}

export function BillForm({ editing, onSuccess, onCancel, createMutation, patchMutation }: BillFormProps) {
  const { profile } = useClientAuth();
  const plants = profile?.plants.filter((p) => p.setupStatus !== 'closed') ?? [];
  const isCA = !!profile?.user.isClientAdmin;

  const [plantId, setPlantId] = useState(editing?.plantId ?? plants[0]?.plantId ?? '');
  const [serviceMonth, setServiceMonth] = useState(editing?.serviceMonth ?? monthOptions()[0]?.value ?? '');
  const [submissionDate, setSubmissionDate] = useState<string | null>(editing?.submissionDate ?? null);
  const [gstRate, setGstRate] = useState(editing ? String(Math.round(editing.gstRate * 10000) / 100) : '18');
  const [fixedCharge, setFixedCharge] = useState(editing ? String(editing.fixedCharge) : '');
  const [variableCharge, setVariableCharge] = useState(editing ? String(editing.variableCharge) : '');
  const [penaltyDeduction, setPenaltyDeduction] = useState(editing ? String(editing.penaltyDeduction) : '0');
  const [sdDeduction, setSdDeduction] = useState(editing ? String(editing.sdDeduction) : '0');
  const [withholdDeduction, setWithholdDeduction] = useState(editing ? String(editing.withholdDeduction) : '0');
  const [withholdReleased, setWithholdReleased] = useState(editing ? String(editing.withholdReleased) : '0');
  const [statutoryDeduction, setStatutoryDeduction] = useState(editing ? String(editing.statutoryDeduction) : '0');
  const [otherDeduction, setOtherDeduction] = useState(editing ? String(editing.otherDeduction) : '0');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const busy = createMutation.isPending || patchMutation.isPending;
  const num = (s: string) => { const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : 0; };

  // Live computed values
  const beforeGst = num(fixedCharge) + num(variableCharge);
  const rate = Math.min(num(gstRate), 100) / 100;
  const gstAmount = Math.round(beforeGst * rate * 100) / 100;
  const totalAmount = beforeGst + gstAmount;
  const certified = totalAmount - num(sdDeduction) - num(penaltyDeduction) - num(withholdDeduction) - num(statutoryDeduction) - num(otherDeduction) + num(withholdReleased);

  const monthChoices = (() => {
    const o = monthOptions();
    return o.some((x) => x.value === serviceMonth) ? o : [{ value: serviceMonth, label: serviceMonth }, ...o];
  })();
  const servicePeriod = periodOf(serviceMonth);
  const dueDate = submissionDate ? addDaysIso(submissionDate, 45) : null;

  async function save() {
    if (!plantId) return setError('Select a plant.');
    if (!submissionDate) return setError('Enter the submission date.');
    if (!fixedCharge && !variableCharge) return setError('Enter at least a fixed or variable charge.');
    setError(null);
    try {
      if (editing) {
        await patchMutation.mutateAsync({ id: editing.id, body: {
          serviceMonth, submissionDate, gstRate: rate, fixedCharge: num(fixedCharge), variableCharge: num(variableCharge),
          penaltyDeduction: num(penaltyDeduction), sdDeduction: num(sdDeduction),
          withholdDeduction: num(withholdDeduction), withholdReleased: num(withholdReleased),
          statutoryDeduction: num(statutoryDeduction), otherDeduction: num(otherDeduction),
          notes: notes.trim() || undefined,
        }});
      } else {
        await createMutation.mutateAsync({
          plantId, serviceMonth, submissionDate, gstRate: rate, fixedCharge: num(fixedCharge), variableCharge: num(variableCharge),
          penaltyDeduction: num(penaltyDeduction), sdDeduction: num(sdDeduction),
          withholdDeduction: num(withholdDeduction), withholdReleased: num(withholdReleased),
          statutoryDeduction: num(statutoryDeduction), otherDeduction: num(otherDeduction),
          notes: notes.trim() || undefined,
        });
      }
      onSuccess();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const fmtPre = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <Card className="border-dashed p-5">
      <h3 className="text-ink-900 mb-3 text-sm font-semibold">{editing ? 'Edit Bill' : 'New Bill'}</h3>
      {error && <p className="text-danger-600 mb-3 text-xs font-medium">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* Plant (only for Client Admin with multiple plants) */}
        {isCA && plants.length > 1 && !editing && (
          <Field label="Plant" required>
            <Select
              value={plantId}
              onValueChange={setPlantId}
              options={plants.map((p) => ({ value: p.plantId, label: `${p.name} (${p.code})` }))}
            />
          </Field>
        )}

        <Field label="Service month" required>
          <Select value={serviceMonth} onValueChange={setServiceMonth} options={monthChoices} />
        </Field>

        <Field label="Submission date" required>
          <DateField value={submissionDate} onChange={setSubmissionDate} />
        </Field>

        <Field label="Fixed charge (₹)" required>
          <Input inputMode="decimal" value={fixedCharge} onChange={(e) => setFixedCharge(e.target.value)} placeholder="0.00" />
        </Field>

        <Field label="Variable charge (₹)">
          <Input inputMode="decimal" value={variableCharge} onChange={(e) => setVariableCharge(e.target.value)} placeholder="0.00" />
        </Field>

        <Field label="GST rate (%)" required>
          <Input inputMode="decimal" value={gstRate} onChange={(e) => setGstRate(e.target.value)} placeholder="18" />
        </Field>

        <Field label="Penalty deduction (₹)">
          <Input inputMode="decimal" value={penaltyDeduction} onChange={(e) => setPenaltyDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="SD deduction (₹)">
          <Input inputMode="decimal" value={sdDeduction} onChange={(e) => setSdDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Withholding deduction (₹)">
          <Input inputMode="decimal" value={withholdDeduction} onChange={(e) => setWithholdDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Withholding released (₹)">
          <Input inputMode="decimal" value={withholdReleased} onChange={(e) => setWithholdReleased(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Statutory deduction (₹)">
          <Input inputMode="decimal" value={statutoryDeduction} onChange={(e) => setStatutoryDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Other deduction (₹)">
          <Input inputMode="decimal" value={otherDeduction} onChange={(e) => setOtherDeduction(e.target.value)} placeholder="0" />
        </Field>

        <Field label="Notes" className="sm:col-span-2 lg:col-span-3">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} />
        </Field>
      </div>

      {/* Live computed summary */}
      <div className="bg-canvas mt-4 rounded-lg p-3">
        <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <span className="text-ink-500">Before GST:</span>{' '}
            <b className="text-ink-900">{fmtPre(beforeGst)}</b>
          </div>
          <div>
            <span className="text-ink-500">GST ({Math.round(rate * 10000) / 100}%):</span>{' '}
            <b className="text-ink-900">{fmtPre(gstAmount)}</b>
          </div>
          <div>
            <span className="text-ink-500">Total:</span>{' '}
            <b className="text-brand-600">{fmtPre(totalAmount)}</b>
          </div>
          <div>
            <span className="text-ink-500">Certified:</span>{' '}
            <b className="text-success-600">{fmtPre(certified)}</b>
          </div>
          <div>
            <span className="text-ink-500">Service period:</span>{' '}
            <b className="text-ink-900">{fmtDate(servicePeriod[0])} to {fmtDate(servicePeriod[1])}</b>
          </div>
          <div>
            <span className="text-ink-500">Payment due date (45 days after submission):</span>{' '}
            <b className="text-ink-900">{dueDate ? fmtDate(dueDate) : '—'}</b>
          </div>
        </div>
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="button" onClick={() => void save()} disabled={busy}>
          {busy && <Spinner className="size-4" />}
          {editing ? 'Save Changes' : 'Create Bill'}
        </Button>
      </div>
    </Card>
  );
}

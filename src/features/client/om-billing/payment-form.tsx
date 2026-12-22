'use client';

import { useState } from 'react';
import { DateField } from '@/components/date/date-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import type { PaymentInput } from './hooks';
import { OM_CATEGORIES, type OmCategory, type OmPaymentFields } from './types';

interface PaymentFormProps {
  editing?: OmPaymentFields | null;
  onSuccess: () => void;
  onCancel: () => void;
  createMutation: { mutateAsync: (body: PaymentInput) => Promise<unknown>; isPending: boolean };
  patchMutation: { mutateAsync: (args: { id: string; body: Partial<Omit<PaymentInput, 'plantId'>> }) => Promise<unknown>; isPending: boolean };
}

export function PaymentForm({ editing, onSuccess, onCancel, createMutation, patchMutation }: PaymentFormProps) {
  const { profile } = useClientAuth();
  const plants = profile?.plants.filter((p) => p.setupStatus !== 'closed') ?? [];
  const isCA = !!profile?.user.isClientAdmin;

  const [plantId, setPlantId] = useState(editing?.plantId ?? plants[0]?.plantId ?? '');
  const [category, setCategory] = useState<OmCategory>(editing?.category ?? 'O&M');
  const [paymentDate, setPaymentDate] = useState<string | null>(editing?.paymentDate ?? null);
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [reference, setReference] = useState(editing?.reference ?? '');
  const [error, setError] = useState<string | null>(null);

  const busy = createMutation.isPending || patchMutation.isPending;

  async function save() {
    if (!plantId) return setError('Select a plant.');
    if (!paymentDate) return setError('Enter the payment date.');
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return setError('Enter a valid amount.');
    setError(null);
    try {
      if (editing) {
        await patchMutation.mutateAsync({ id: editing.id, body: {
          category, paymentDate, amount: amt,
          reference: reference.trim() || undefined,
        }});
      } else {
        await createMutation.mutateAsync({
          plantId, category, paymentDate, amount: amt,
          reference: reference.trim() || undefined,
        });
      }
      onSuccess();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Card className="border-dashed p-5">
      {error && <p className="text-danger-600 mb-3 text-xs font-medium">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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

        <Field label="Payment Date" required>
          <DateField value={paymentDate} onChange={setPaymentDate} />
        </Field>

        <Field label="Amount Received (₹)" required>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
        </Field>

        <Field label="Receipt / Reference" className="sm:col-span-2 lg:col-span-3">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} placeholder="Optional receipt number or reference" />
        </Field>
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="button" onClick={() => void save()} disabled={busy}>
          {busy && <Spinner className="size-4" />}
          {editing ? 'Save Payment Changes' : 'Save Payment Entry'}
        </Button>
      </div>
    </Card>
  );
}

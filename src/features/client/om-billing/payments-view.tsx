'use client';

import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { FadeUp } from '@/components/motion/primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { DataTable, Pagination, type Column } from '@/components/ui/table';
import { useClientAuth } from '@/lib/auth/client-auth';
import { fmtDate, fmtMoney } from '@/lib/format';
import { PaymentForm } from './payment-form';
import { useCreateOmPayment, useOmPayments, usePatchOmPayment } from './hooks';
import type { OmPayment } from './types';

export function OmPaymentsView({ headless }: { headless?: boolean } = {}) {
  const { profile } = useClientAuth();
  const isCA = !!profile?.user.isClientAdmin;
  const plants = profile?.plants.filter((p) => p.setupStatus !== 'closed') ?? [];
  const [plantId, setPlantId] = useState<string>('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<OmPayment | null | 'new'>(null);

  const query = { plantId: plantId || undefined, page, pageSize: 25 };
  const q = useOmPayments(query);
  const createM = useCreateOmPayment();
  const patchM = usePatchOmPayment();

  const columns: Column<OmPayment>[] = [
    { key: 'date', header: 'Date', cell: (r) => <span className="text-ink-900 font-medium">{fmtDate(r.paymentDate)}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) =>
      <span className="text-success-600 font-medium">{fmtMoney(r.amount)}</span>,
    },
    { key: 'ref', header: 'Reference', cell: (r) => r.reference || <span className="text-ink-400">—</span> },
    { key: 'notes', header: 'Notes', cell: (r) => r.notes
      ? <span className="text-ink-500 max-w-[200px] truncate text-xs">{r.notes}</span>
      : <span className="text-ink-400">—</span>,
      hideBelow: 'md',
    },
    { key: 'actions', header: '', width: '44px', cell: (r) => (
      <Button variant="secondary" size="sm" onClick={() => setEditing(r)}>
        <Pencil className="size-3.5" />
      </Button>
    )},
  ];

  if (isCA) {
    columns.splice(0, 0, {
      key: 'plant', header: 'Plant', cell: (r) => {
        const p = plants.find((x) => x.plantId === r.plantId);
        return p ? <Badge tone="outline" size="sm">{p.code}</Badge> : r.plantId.slice(0, 8);
      },
    });
  }

  return (
    <>
      {!headless && <PageHeader title="O&M Payments" />}

      <FadeUp className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {isCA && plants.length > 1 && (
            <Select
              value={plantId}
              onValueChange={(v) => { setPlantId(v); setPage(1); }}
              options={[{ value: '', label: 'All plants' }, ...plants.map((p) => ({ value: p.plantId, label: p.name }))]}
              className="w-[200px]"
            />
          )}
          <div className="flex-1" />
          {editing === null && (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" /> New Payment
            </Button>
          )}
        </div>

        {editing !== null && (
          <PaymentForm
            editing={editing === 'new' ? null : editing}
            onSuccess={() => setEditing(null)}
            onCancel={() => setEditing(null)}
            createMutation={createM}
            patchMutation={patchM}
          />
        )}

        <Card padded={false} className="p-4">
          <DataTable
            columns={columns}
            rows={q.data?.items}
            rowKey={(r) => r.id}
            loading={q.isLoading}
            empty="No payments recorded yet."
          />
          {q.data && q.data.meta.total > query.pageSize && (
            <Pagination
              page={query.page}
              pageSize={query.pageSize}
              total={q.data.meta.total}
              onPageChange={setPage}
            />
          )}
        </Card>
      </FadeUp>
    </>
  );
}

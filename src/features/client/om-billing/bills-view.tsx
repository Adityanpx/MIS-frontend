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
import { BillForm } from './bill-form';
import { useCreateOmBill, useOmBills, usePatchOmBill } from './hooks';
import type { OmBill } from './types';

export function OmBillsView({ headless }: { headless?: boolean } = {}) {
  const { profile } = useClientAuth();
  const isCA = !!profile?.user.isClientAdmin;
  const plants = profile?.plants.filter((p) => p.setupStatus !== 'closed') ?? [];
  const [plantId, setPlantId] = useState<string>('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<OmBill | null | 'new'>(null);

  const query = { plantId: plantId || undefined, page, pageSize: 25 };
  const q = useOmBills(query);
  const createM = useCreateOmBill();
  const patchM = usePatchOmBill();

  const columns: Column<OmBill>[] = [
    { key: 'month', header: 'Service Month', cell: (r) => <span className="text-ink-900 font-medium">{r.serviceMonth}</span> },
    { key: 'submitted', header: 'Submitted', cell: (r) => fmtDate(r.submissionDate) },
    { key: 'due', header: 'Due Date', cell: (r) => {
      const today = new Date().toISOString().slice(0, 10);
      const overdue = r.dueDate < today;
      return <span className={overdue ? 'text-danger-600 font-medium' : ''}>{fmtDate(r.dueDate)}</span>;
    }},
    { key: 'total', header: 'Total', align: 'right', cell: (r) => fmtMoney(r.totalAmount) },
    { key: 'penalty', header: 'Penalty', align: 'right', cell: (r) =>
      r.penaltyDeduction > 0
        ? <span className="text-danger-600">{fmtMoney(r.penaltyDeduction)}</span>
        : <span className="text-ink-400">—</span>,
      hideBelow: 'md',
    },
    { key: 'certified', header: 'Certified', align: 'right', cell: (r) =>
      <span className="text-success-600 font-medium">{r.certifiedAmount === null ? '—' : fmtMoney(r.certifiedAmount)}</span>,
    },
    { key: 'actions', header: '', width: '44px', cell: (r) => (
      <Button variant="secondary" size="sm" onClick={() => setEditing(r)}>
        <Pencil className="size-3.5" />
      </Button>
    )},
  ];

  // Add plant column for Client Admin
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
      {!headless && <PageHeader title="O&M Bills" />}

      <FadeUp className="space-y-4">
        {/* Filter + action bar */}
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
              <Plus className="size-4" /> New Bill
            </Button>
          )}
        </div>

        {/* Form (create or edit) */}
        {editing !== null && (
          <BillForm
            editing={editing === 'new' ? null : editing}
            onSuccess={() => setEditing(null)}
            onCancel={() => setEditing(null)}
            createMutation={createM}
            patchMutation={patchM}
          />
        )}

        {/* Table */}
        <Card padded={false} className="p-4">
          <DataTable
            columns={columns}
            rows={q.data?.items}
            rowKey={(r) => r.id}
            loading={q.isLoading}
            empty="No bills found. Click + New Bill to create one."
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

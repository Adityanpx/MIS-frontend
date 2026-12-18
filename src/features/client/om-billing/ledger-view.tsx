'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { FadeUp } from '@/components/motion/primitives';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { DataTable, type Column } from '@/components/ui/table';
import { useClientAuth } from '@/lib/auth/client-auth';
import { fmtDate, fmtMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useOmLedger } from './hooks';
import type { OmLedgerRow } from './types';

export function OmLedgerView({ headless }: { headless?: boolean } = {}) {
  const { profile } = useClientAuth();
  const isCA = !!profile?.user.isClientAdmin;
  const plants = profile?.plants.filter((p) => p.setupStatus !== 'closed') ?? [];
  const [plantId, setPlantId] = useState<string>('');

  const query = { plantId: plantId || undefined };
  const q = useOmLedger(query);

  const columns: Column<OmLedgerRow>[] = [
    { key: 'date', header: 'Date', cell: (r) => <span className="text-ink-900 font-medium">{fmtDate(r.date)}</span> },
    { key: 'desc', header: 'Description', cell: (r) => (
      <div className="flex items-center gap-2">
        <Badge tone={r.type === 'bill' ? 'brand' : 'success'} size="sm">
          {r.type === 'bill' ? 'Bill' : 'Payment'}
        </Badge>
        <span className="text-ink-700 text-sm">{r.description}</span>
      </div>
    )},
    { key: 'billed', header: 'Billed', align: 'right', cell: (r) =>
      r.billed ? <span className="text-warning-600">{fmtMoney(r.billed)}</span> : <span className="text-ink-300">—</span>,
    },
    { key: 'received', header: 'Received', align: 'right', cell: (r) =>
      r.received ? <span className="text-success-600">{fmtMoney(r.received)}</span> : <span className="text-ink-300">—</span>,
    },
    { key: 'balance', header: 'Balance', align: 'right', cell: (r) =>
      <span className={cn('font-medium', r.balance > 0 ? 'text-danger-600' : 'text-success-600')}>
        {fmtMoney(r.balance)}
      </span>,
    },
  ];

  // Show plant name when viewing all plants
  if (isCA && !plantId) {
    columns.splice(1, 0, {
      key: 'plant', header: 'Plant', cell: (r) =>
        <Badge tone="outline" size="sm">{r.plantName}</Badge>,
    });
  }

  return (
    <>
      {!headless && <PageHeader title="O&M Ledger" />}

      <FadeUp className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {isCA && plants.length > 1 && (
            <Select
              value={plantId}
              onValueChange={setPlantId}
              options={[{ value: '', label: 'All plants' }, ...plants.map((p) => ({ value: p.plantId, label: p.name }))]}
              className="w-[200px]"
            />
          )}
        </div>

        <Card padded={false} className="p-4">
          <DataTable
            columns={columns}
            rows={q.data}
            rowKey={(r, i) => `${r.date}-${r.type}-${i}`}
            loading={q.isLoading}
            empty="No ledger entries yet. Create a bill to get started."
            stickyHeader
          />
        </Card>
      </FadeUp>
    </>
  );
}

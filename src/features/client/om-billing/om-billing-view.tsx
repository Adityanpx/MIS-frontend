'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Segmented } from '@/components/ui/tabs';
import { OmBillsView } from './bills-view';
import { OmPaymentsView } from './payments-view';
import { OmLedgerView } from './ledger-view';

type Tab = 'bills' | 'payments' | 'ledger';

const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'bills', label: 'Bills' },
  { value: 'payments', label: 'Payments' },
  { value: 'ledger', label: 'Ledger' },
];

export function OmBillingView() {
  const [tab, setTab] = useState<Tab>('bills');

  return (
    <>
      <PageHeader
        title="Billing & Payment"
        actions={<Segmented items={TABS} value={tab} onChange={setTab} />}
      />
      {tab === 'bills' && <OmBillsView headless />}
      {tab === 'payments' && <OmPaymentsView headless />}
      {tab === 'ledger' && <OmLedgerView headless />}
    </>
  );
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clientApi, type Query } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { qk } from '@/lib/query/keys';
import type { OmBill, OmCategory, OmDetail, OmLedgerRow, OmPayment, OmSummary } from './types';

/* ------------------------------------------------------------------ queries */

export function useOmBills(query: Query) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.omBills(query as Record<string, unknown>),
    queryFn: () => clientApi.list<OmBill>('/om-billing/bills', query),
    enabled: signedIn,
    staleTime: 15_000,
  });
}

export function useOmBill(id: string | null) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.omBill(id ?? ''),
    queryFn: () => clientApi.get<OmBill>(`/om-billing/bills/${id}`),
    enabled: signedIn && !!id,
  });
}

export function useOmPayments(query: Query) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.omPayments(query as Record<string, unknown>),
    queryFn: () => clientApi.list<OmPayment>('/om-billing/payments', query),
    enabled: signedIn,
    staleTime: 15_000,
  });
}

export function useOmSummary(query: Query) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.omSummary(query as Record<string, unknown>),
    queryFn: () => clientApi.get<OmSummary>('/om-billing/summary', { query }),
    enabled: signedIn,
    staleTime: 30_000,
  });
}

/** Plant-wise ledger, registers and outstanding bills: fetched only while a billing popup is open. */
export function useOmDetail(query: Query, enabled: boolean) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.omDetail(query as Record<string, unknown>),
    queryFn: () => clientApi.get<OmDetail>('/om-billing/detail', { query }),
    enabled: signedIn && enabled,
    staleTime: 15_000,
  });
}

export function useOmLedger(query: Query) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.omLedger(query as Record<string, unknown>),
    queryFn: () => clientApi.get<OmLedgerRow[]>('/om-billing/ledger', { query }),
    enabled: signedIn,
    staleTime: 15_000,
  });
}

/* ------------------------------------------------------------------ mutations */

export type BillInput = {
  plantId: string;
  category: OmCategory;
  serviceFrom: string;
  serviceTo: string;
  submissionDate: string;
  dueDays?: number;
  fixedCharge: number;
  variableCharge: number;
  gstRate?: number;
  penaltyDeduction?: number;
  sdDeduction?: number;
  withholdDeduction?: number;
  withholdReleased?: number;
  statutoryDeduction?: number;
  otherDeduction?: number;
  certifiedAmount?: number | null;
  notes?: string;
};

export type PaymentInput = {
  plantId: string;
  category: OmCategory;
  paymentDate: string;
  amount: number;
  reference?: string;
  notes?: string;
};

function invalidateOm(qc: ReturnType<typeof useQueryClient>) {
  // Invalidate all O&M billing queries at once
  qc.invalidateQueries({ queryKey: ['c', 'om-billing'] });
}

export function useCreateOmBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BillInput) =>
      clientApi.post<OmBill>('/om-billing/bills', body, { idempotencyKey: true }),
    onSuccess: () => invalidateOm(qc),
  });
}

export function usePatchOmBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<Omit<BillInput, 'plantId'>> }) =>
      clientApi.patch<OmBill>(`/om-billing/bills/${id}`, body),
    onSuccess: () => invalidateOm(qc),
  });
}

export function useCreateOmPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: PaymentInput) =>
      clientApi.post<OmPayment>('/om-billing/payments', body, { idempotencyKey: true }),
    onSuccess: () => invalidateOm(qc),
  });
}

export function usePatchOmPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<Omit<PaymentInput, 'plantId'>> }) =>
      clientApi.patch<OmPayment>(`/om-billing/payments/${id}`, body),
    onSuccess: () => invalidateOm(qc),
  });
}

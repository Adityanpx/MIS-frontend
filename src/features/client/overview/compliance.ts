'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clientApi } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { qk } from '@/lib/query/keys';

export const COMPLIANCE_KINDS = [
  { id: 'bank_guarantee', label: 'Bank Guarantee' },
  { id: 'insurance', label: 'Insurance Policies' },
  { id: 'cto', label: 'CTO' },
  { id: 'cte', label: 'CTE' },
  { id: 'labour_licence', label: 'Labour Licence' },
  { id: 'factory_licence', label: 'Factory Licences' },
] as const;
export type ComplianceKind = (typeof COMPLIANCE_KINDS)[number]['id'];
export type CopyType = 'original' | 'renewal' | 'amendment' | 'new';
export type Applicability = 'applicable' | 'not_applicable';

export interface ComplianceRecord {
  id: string;
  kind: ComplianceKind;
  document: string;
  codeBase: string | null;
  codeNo: string | null;
  copyType: CopyType;
  authority: string | null;
  bgNumber: string | null;
  bgValue: number | null;
  policyNumber: string | null;
  sumAssuredValue: number | null;
  premiumAmount: number | null;
  personsInsuredNo: number | null;
  validFrom: string | null;
  expiry: string | null;
  applicability: Applicability;
  notes: string | null;
  createdAt: string;
  updatedAt: string | null;
  /** Only on the cross-plant list. */
  plantId?: string;
  plantName?: string;
}
export interface ComplianceDocument {
  id: string;
  version: number;
  fileName: string;
  mime: string;
  sizeBytes: number;
  uploadedAt: string;
}
export interface ComplianceStatus {
  key: 'expired' | 'due' | 'valid' | 'unknown' | 'na';
  label: string;
  days: number | null;
}

/** Renewal status from the expiry date: "due" inside 60 days, same thresholds as the reference dashboard. */
export function complianceStatus(r: Pick<ComplianceRecord, 'applicability' | 'expiry'>): ComplianceStatus {
  if (r.applicability === 'not_applicable') return { key: 'na', label: 'Not Applicable', days: null };
  if (!r.expiry) return { key: 'unknown', label: 'Expiry date needed', days: null };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((new Date(`${r.expiry}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return { key: 'expired', label: `Expired ${Math.abs(days)} days ago`, days };
  if (days <= 60) return { key: 'due', label: days === 0 ? 'Expires today' : `Due in ${days} days`, days };
  return { key: 'valid', label: `Valid · ${days} days left`, days };
}

export function useCompliance(plantId: string | undefined) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.compliance(plantId ?? ''),
    queryFn: () => clientApi.get<ComplianceRecord[]>(`/plants/${plantId}/compliance`),
    enabled: signedIn && !!plantId,
    staleTime: 30_000,
  });
}

export interface ComplianceInput {
  kind: ComplianceKind;
  document: string;
  copyType: CopyType;
  authority?: string;
  bgNumber?: string;
  bgValue?: number;
  policyNumber?: string;
  sumAssuredValue?: number;
  premiumAmount?: number;
  personsInsuredNo?: number;
  validFrom?: string;
  expiry?: string;
  applicability: Applicability;
  notes?: string;
}

/** Editing: any field; the optional ones may be null to clear them. */
export type ComplianceEdit = {
  [K in keyof Omit<ComplianceInput, 'kind'>]?: undefined extends ComplianceInput[K] ? ComplianceInput[K] | null : ComplianceInput[K];
};

/** Every selected plant's records in one list (Client Admin overview). */
export function useComplianceAcross(plantIds: string[]) {
  const signedIn = useClientAuth().status === 'authenticated';
  const key = [...plantIds].sort().join(',');
  return useQuery({
    queryKey: qk.client.complianceAcross(key),
    queryFn: () => clientApi.get<ComplianceRecord[]>('/overview/compliance', { query: { plants: key || undefined } }),
    enabled: signedIn && plantIds.length > 0,
    staleTime: 30_000,
  });
}
/** Add / edit / remove a record of any plant: the plant is given per call, so one modal can serve many plants. */
export function useComplianceActions() {
  const qc = useQueryClient();
  const refresh = (plantId: string) => {
    void qc.invalidateQueries({ queryKey: qk.client.compliance(plantId) });
    void qc.invalidateQueries({ queryKey: ['c', 'compliance-across'] });
  };
  return {
    create: useMutation({
      mutationFn: ({ plantId, body }: { plantId: string; body: ComplianceInput }) =>
        clientApi.post<ComplianceRecord>(`/plants/${plantId}/compliance`, body),
      onSuccess: (_r, v) => refresh(v.plantId),
    }),
    patch: useMutation({
      mutationFn: ({ plantId, id, body }: { plantId: string; id: string; body: ComplianceEdit }) =>
        clientApi.patch<ComplianceRecord>(`/plants/${plantId}/compliance/${id}`, body),
      onSuccess: (_r, v) => refresh(v.plantId),
    }),
    del: useMutation({
      mutationFn: ({ plantId, id }: { plantId: string; id: string }) =>
        clientApi.del(`/plants/${plantId}/compliance/${id}`),
      onSuccess: (_r, v) => refresh(v.plantId),
    }),
  };
}

export function useCreateCompliance(plantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ComplianceInput) => clientApi.post<ComplianceRecord>(`/plants/${plantId}/compliance`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.client.compliance(plantId) }),
  });
}
export function usePatchCompliance(plantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ComplianceEdit }) =>
      clientApi.patch<ComplianceRecord>(`/plants/${plantId}/compliance/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.client.compliance(plantId) }),
  });
}
export function useDeleteCompliance(plantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => clientApi.del(`/plants/${plantId}/compliance/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.client.compliance(plantId) }),
  });
}

export function useComplianceDocuments(plantId: string, recordId: string | null) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.complianceDocs(plantId, recordId ?? ''),
    queryFn: () => clientApi.get<ComplianceDocument[]>(`/plants/${plantId}/compliance/${recordId}/documents`),
    enabled: signedIn && !!recordId,
    staleTime: 10_000,
  });
}
export function useUploadComplianceDocument(plantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ recordId, file }: { recordId: string; file: File }) => {
      const fd = new FormData();
      fd.append('file', file);
      return clientApi.upload<ComplianceDocument>(`/plants/${plantId}/compliance/${recordId}/documents`, fd);
    },
    onSuccess: (_doc, { recordId }) => qc.invalidateQueries({ queryKey: qk.client.complianceDocs(plantId, recordId) }),
  });
}
/** Fetches a short-lived signed URL and opens/downloads it — the file itself is never kept client-side. */
export async function openComplianceDocument(plantId: string, recordId: string, docId: string) {
  const { url } = await clientApi.get<{ url: string }>(`/plants/${plantId}/compliance/${recordId}/documents/${docId}/url`);
  window.open(url, '_blank', 'noopener');
}

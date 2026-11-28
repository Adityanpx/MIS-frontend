'use client';

import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { clientApi, isApiError } from '@/lib/api';
import { addMonths } from '@/lib/dates';
import { useClientAuth } from '@/lib/auth/client-auth';
import { qk } from '@/lib/query/keys';
import type {
  CorrectionRequest,
  CorrectResult,
  DraftResult,
  HistoryRow,
  ImportConflictPolicy,
  ImportPreview,
  ImportResult,
  CalendarDay,
  LogCalendar,
  LogsheetForm,
  SubmitResult,
  ValueItem,
} from './types';

const useSignedIn = () => useClientAuth().status === 'authenticated';
const base = (plantId: string) => `/plants/${plantId}/logsheets`;

export function useLogCalendar(plantId: string, month: string) {
  return useQuery({
    queryKey: qk.client.logCalendar(plantId, month),
    queryFn: () => clientApi.get<LogCalendar>(`${base(plantId)}/calendar`, { query: { month } }),
    enabled: useSignedIn(),
    staleTime: 30_000,
  });
}

/**
 * Every day from `from` to `to` (the whole history since the MIS start) in one request. An older API that only
 * knows ?month= answers 400: then the months are fetched one by one and joined.
 */
export function useLogCalendarAll(plantId: string, from: string, to: string) {
  return useQuery({
    queryKey: qk.client.logCalendar(plantId, `all:${from}:${to}`),
    queryFn: async (): Promise<CalendarDay[]> => {
      try {
        const r = await clientApi.get<{ days: CalendarDay[] }>(`${base(plantId)}/calendar`, { query: { from, to } });
        return r.days;
      } catch (e) {
        if (!isApiError(e) || e.status !== 400) throw e;
        const months: string[] = [];
        for (let m = `${from.slice(0, 7)}-01`; m.slice(0, 7) <= to.slice(0, 7); m = addMonths(m, 1))
          months.push(m.slice(0, 7));
        const all = await Promise.all(
          months.map((month) => clientApi.get<LogCalendar>(`${base(plantId)}/calendar`, { query: { month } })),
        );
        return all.flatMap((c) => c.days).filter((d) => d.date >= from && d.date <= to);
      }
    },
    enabled: useSignedIn(),
    staleTime: 30_000,
  });
}

/** The form is re-read only on purpose (reload button / after submit) so a background refetch never wipes typing. */
export function useLogForm(plantId: string, date: string) {
  return useQuery({
    queryKey: qk.client.logForm(plantId, date),
    queryFn: () => clientApi.get<LogsheetForm>(`${base(plantId)}/${date}/form`),
    enabled: useSignedIn(),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function useLogHistory(plantId: string, date: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.client.logHistory(plantId, date),
    queryFn: () => clientApi.get<HistoryRow[]>(`${base(plantId)}/${date}/history`),
    enabled: useSignedIn() && enabled,
  });
}

export function useCorrectionRequests(plantId: string, status: 'pending' | 'approved' | 'rejected') {
  return useQuery({
    queryKey: qk.client.corrections(plantId, status),
    queryFn: () => clientApi.get<CorrectionRequest[]>(`${base(plantId)}/correction-requests`, { query: { status } }),
    enabled: useSignedIn(),
    staleTime: 15_000,
  });
}

/** Every logsheet write goes through here (the form keeps its own state; these are plain calls). */
export const logApi = {
  lock: (plantId: string, date: string) => clientApi.post<{ lockedUntil: string }>(`${base(plantId)}/${date}/lock`),
  unlock: (plantId: string, date: string) => clientApi.del(`${base(plantId)}/${date}/lock`),
  saveDraft: (plantId: string, date: string, values: ValueItem[], version: number) =>
    clientApi.put<DraftResult>(`${base(plantId)}/${date}`, { values, version }),
  submit: (plantId: string, date: string, values: ValueItem[], version: number, remarks?: string) =>
    clientApi.post<SubmitResult>(`${base(plantId)}/${date}/submit`, { values, version, remarks: remarks || undefined }),
  correct: (plantId: string, date: string, values: ValueItem[], version: number, reason: string) =>
    clientApi.post<CorrectResult>(`${base(plantId)}/${date}/correct`, { values, version, reason }),
  requestCorrection: (plantId: string, date: string, values: ValueItem[], reason: string) =>
    clientApi.post<{ id: string; status: 'pending' }>(`${base(plantId)}/${date}/correction-requests`, {
      values,
      reason,
    }),
  decide: (plantId: string, id: string, approve: boolean, comment?: string) =>
    clientApi.post(`${base(plantId)}/correction-requests/${id}/${approve ? 'approve' : 'reject'}`, {
      comment: comment || undefined,
    }),
};

/**
 * Excel import (LOG-IMPORT): download a blank template, preview an upload, or save it.
 * The template download goes through clientApi.download so the browser gets a .xlsx file.
 */
export const importApi = {
  downloadTemplate: (plantId: string, from: string, to: string) =>
    clientApi.download(`${base(plantId)}/import/template`, {
      query: { from, to },
      fallbackName: `logsheet-template_${from}_${to}.xlsx`,
    }),
  /** The date range is read from the file itself (its hidden sheet), so only the file is sent. */
  preview: async (plantId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return clientApi.upload<ImportPreview>(`${base(plantId)}/import/preview`, form);
  },
  run: async (plantId: string, file: File, conflict: ImportConflictPolicy) => {
    const form = new FormData();
    form.append('file', file);
    form.append('conflict', conflict);
    return clientApi.upload<ImportResult>(`${base(plantId)}/import`, form);
  },
};

/**
 * After a submit / correction / import the engine recalculates: drop every cached view of the plant
 * (dashboard, MIS, reports, calendar, forms) and the company overview (File 2 handoff).
 */
export function invalidatePlantData(qc: QueryClient, plantId: string) {
  void qc.invalidateQueries({ queryKey: qk.client.plant(plantId) });
  void qc.invalidateQueries({ queryKey: qk.client.overview });
}
export const useInvalidatePlantData = () => {
  const qc = useQueryClient();
  return (plantId: string) => invalidatePlantData(qc, plantId);
};

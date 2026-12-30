'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { clientApi } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { qk } from '@/lib/query/keys';
import type { AttendanceSummary, RegisterData, StaffCategory } from './types';

/** The period's attendance of the selected plants (overview cards and detail tables). */
export function useAttendanceSummary(from: string, to: string, plantIds?: string[]) {
  const signedIn = useClientAuth().status === 'authenticated';
  const plants = plantIds?.length ? [...plantIds].sort().join(',') : '';
  return useQuery({
    queryKey: qk.client.attendanceSummary(from, to, plants),
    queryFn: () => clientApi.get<AttendanceSummary>('/attendance/summary', { query: { from, to, plants: plants || undefined } }),
    enabled: signedIn,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });
}

export function useRegister(plantId: string, category: StaffCategory, month: string, enabled = true) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.attendanceRegister(plantId, category, month),
    queryFn: () => clientApi.get<RegisterData>(`/plants/${plantId}/attendance/register`, { query: { category, month } }),
    enabled: signedIn && enabled && !!plantId,
    staleTime: 0,
  });
}

/** What this user may do: the plant's staff and the Client Admin record; management only reads. */
export function useAttendanceAccess() {
  const { profile } = useClientAuth();
  const admin = !!profile?.user.isClientAdmin;
  return (plantId: string) =>
    admin || ['editor', 'checker', 'verifier'].includes(profile?.plants.find((p) => p.plantId === plantId)?.role ?? '');
}

export interface Write {
  method: 'post' | 'put' | 'patch';
  plantId: string;
  path: string;
  body: unknown;
  done?: string;
}

/** Every attendance write; the register and the overview figures are refetched after it. */
export function useAttendanceWrite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ method, plantId, path, body }: Write) =>
      clientApi[method]<unknown>(`/plants/${plantId}/attendance${path}`, body),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries({ queryKey: qk.client.attendanceAll });
      if (v.done) toast.success(v.done);
    },
  });
}

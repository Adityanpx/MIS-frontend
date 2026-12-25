'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { clientApi } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import type { MaintenanceData } from './types';

const KEY = ['c', 'maintenance'] as const;

export function useMaintenance() {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({ queryKey: KEY, queryFn: () => clientApi.get<MaintenanceData>('/maintenance'), enabled: signedIn, staleTime: 15_000 });
}

export interface SaveRequest { method: 'post' | 'patch' | 'put'; plantId: string; path: string; body: unknown; done: string }

export function useSave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ method, plantId, path, body }: SaveRequest) =>
      clientApi[method]<{ id?: string; added?: number }>(`/plants/${plantId}${path}`, body),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries({ queryKey: KEY });
      toast.success(v.done);
    },
  });
}

/** What this user may do on a plant: the plant's staff record, the Client Admin reviews and approves. */
export function usePermissions() {
  const { profile } = useClientAuth();
  const admin = !!profile?.user.isClientAdmin;
  const roleOn = (plantId: string) => profile?.plants.find((p) => p.plantId === plantId)?.role;
  const records = (plantId: string) => !admin && ['editor', 'checker', 'verifier'].includes(roleOn(plantId) ?? '');
  return { admin, userName: profile?.user.name ?? '', records, works: (plantId: string) => admin || records(plantId) };
}

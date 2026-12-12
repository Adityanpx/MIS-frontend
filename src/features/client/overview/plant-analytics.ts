'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { clientApi } from '@/lib/api';
import { useClientAuth } from '@/lib/auth/client-auth';
import { qk } from '@/lib/query/keys';

/* ------------------------------------------------------------------ groups shown on the plant-operator overview */
export const USER_GROUPS = [
  { id: 'key', label: 'Key Monitoring Parameters' },
  { id: 'quality', label: 'Quality Control' },
  { id: 'chemicals', label: 'Chemicals & Consumables' },
  { id: 'staff', label: 'Staff Attendance' },
  { id: 'safety', label: 'Safety Items' },
  { id: 'expenses', label: 'Local Site Expenses' },
] as const;
export type UserGroupId = (typeof USER_GROUPS)[number]['id'];

/** Groups chosen in the URL (comma-separated). Empty / missing = all groups. */
export function parseGroups(get: (k: string) => string | undefined): UserGroupId[] {
  const raw = get('groups');
  if (!raw) return USER_GROUPS.map((g) => g.id);
  const ids = raw.split(',').filter((x): x is UserGroupId => USER_GROUPS.some((g) => g.id === x));
  return ids.length ? ids : USER_GROUPS.map((g) => g.id);
}
export const groupsParam = (ids: UserGroupId[]): string | null =>
  ids.length === USER_GROUPS.length ? null : ids.length ? ids.join(',') : 'none';

/* ------------------------------------------------------------------ API shapes (mirror overview.analytics.ts) */
export interface PlantStatCard {
  code: string;
  name: string;
  unit: string;
  decimals: number;
  value: number | null;
  total: number | null;
  standard: number | null;
  avg: number | null;
  min: number | null;
  max: number | null;
  exceedDays: number;
  received?: number;
  balance?: number | null;
}
export interface PlantStaffRow {
  code: string;
  name: string;
  total: number | null;
  vacant: number | null;
  present: number | null;
  leave: number | null;
  absent: number | null;
}
export interface PlantSafetyRow {
  code: string;
  name: string;
  unit: string;
  available: number | null;
  standard: number | null;
  avg: number | null;
  min: number | null;
  max: number | null;
}
export interface PlantExpenses {
  amount: number | null;
  total: number;
  description: string | null;
  standard: number | null;
  avg: number | null;
  min: number | null;
  max: number | null;
}
export interface PlantGroups {
  key: PlantStatCard[];
  inlet: PlantStatCard[];
  outlet: PlantStatCard[];
  chemicals: PlantStatCard[];
  staff: PlantStaffRow[];
  safety: PlantSafetyRow[];
  expenses: PlantExpenses | null;
}
export interface PlantOverviewOption {
  plantId: string;
  code: string;
  name: string;
  type: string;
}
export interface PlantOverview {
  from: string;
  to: string;
  generatedAt: string;
  plants: PlantOverviewOption[];
  plant: { plantId: string; code: string; name: string; type: string; capacityMld: number; city: string | null } | null;
  window?: { from: string; to: string; days: number } | null;
  groups: PlantGroups | null;
}

export function usePlantAnalytics(from: string, to: string, plantId: string | undefined) {
  const signedIn = useClientAuth().status === 'authenticated';
  return useQuery({
    queryKey: qk.client.plantAnalytics(from, to, plantId ?? ''),
    queryFn: () =>
      clientApi.get<PlantOverview>('/overview/plant-analytics', {
        query: { from, to, plant: plantId || undefined },
      }),
    enabled: signedIn,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

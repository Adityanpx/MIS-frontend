'use client';

import { X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, type ReactNode } from 'react';
import { Select } from '@/components/ui/select';
import { useClientAuth } from '@/lib/auth/client-auth';
import { defaultPlant } from '@/lib/auth/landing';
import type { PlantAccess } from '@/lib/auth/types';
import { cn } from '@/lib/utils';

/** Plant types (plants.type) in the order they are offered. */
export const PLANT_TYPE_LABEL: Record<string, string> = {
  STP: 'STP · Sewage treatment',
  WTP: 'WTP · Water treatment',
  ETP: 'ETP · Effluent treatment',
  CETP: 'CETP · Common effluent treatment',
  OTHER: 'Other plants',
};
const TYPE_ORDER = Object.keys(PLANT_TYPE_LABEL);
export const typeOf = (p: PlantAccess) => (p.type && PLANT_TYPE_LABEL[p.type] ? p.type : 'OTHER');
export const typeShort = (t: string) => (t === 'OTHER' ? 'Other' : t);

/** Plants whose MIS / reports can be opened (set-up plants the user has access to). */
export function useReportPlants(): PlantAccess[] {
  const { profile } = useClientAuth();
  return useMemo(() => (profile?.plants ?? []).filter((p) => p.setupStatus !== 'settings_pending'), [profile]);
}

/** Query-string state of a company page (?type=&plant=&…): shareable links, back button works. */
export function useQueryState() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const get = useCallback((k: string) => sp.get(k) ?? undefined, [sp]);
  const set = useCallback(
    (patch: Record<string, string | null | undefined>, opts: { push?: boolean; path?: string } = {}) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === null || v === '') next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      const url = `${opts.path ?? pathname}${qs ? `?${qs}` : ''}`;
      if (opts.push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [sp, router, pathname],
  );
  return { get, set, sp };
}

export const ALL = 'all';

/**
 * The Type + Plant selection of a company page.
 *   type  = STP | WTP | … | all
 *   plant = a plant id | all (only when `allowAll`)
 * A plant that does not match the type, or is not accessible, falls back to the default.
 */
export function usePlantSelection({ allowAll }: { allowAll: boolean }) {
  const { profile } = useClientAuth();
  const plants = useReportPlants();
  const { get, set } = useQueryState();
  const types = useMemo(() => TYPE_ORDER.filter((t) => plants.some((p) => typeOf(p) === t)), [plants]);
  const rawType = get('type');
  const type = rawType && types.includes(rawType) ? rawType : ALL;
  const inType = useMemo(() => plants.filter((p) => type === ALL || typeOf(p) === type), [plants, type]);

  const rawPlant = get('plant');
  const fallback = (): string => {
    if (allowAll && inType.length > 1 && type !== ALL) return ALL;
    const remembered = profile ? defaultPlant(profile) : null;
    if (remembered && inType.some((p) => p.plantId === remembered.plantId)) return remembered.plantId;
    if (allowAll && inType.length > 1) return ALL;
    return inType[0]?.plantId ?? '';
  };
  const plant =
    rawPlant === ALL && allowAll && inType.length > 0
      ? ALL
      : rawPlant && inType.some((p) => p.plantId === rawPlant)
        ? rawPlant
        : fallback();
  const selected = plant === ALL ? inType : inType.filter((p) => p.plantId === plant);

  return {
    plants,
    types,
    type,
    plant,
    /** The plants the page shows (one, or every plant of the type for "All plants"). */
    selected,
    inType,
    setType: (t: string, extra: Record<string, string | null | undefined> = {}) =>
      set({ type: t === ALL ? null : t, plant: allowAll ? ALL : null, ...extra }),
    setPlant: (id: string, extra: Record<string, string | null | undefined> = {}) => set({ plant: id, ...extra }),
  };
}

/** A labelled control in a filter bar. */
export function FilterField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="text-ink-400 px-1 text-[11px] font-medium tracking-wider uppercase">{label}</span>
      {children}
    </div>
  );
}

/** Plant type + Plant dropdowns. */
export function PlantFilters({
  selection,
  allowAll,
  onTypeChange,
  onPlantChange,
}: {
  selection: ReturnType<typeof usePlantSelection>;
  allowAll: boolean;
  onTypeChange?: (t: string) => void;
  onPlantChange?: (id: string) => void;
}) {
  const { types, type, plant, inType, plants } = selection;
  return (
    <>
      {/* With a single plant type the dropdown is a choice between "All" and that one type: no-op, so hide it. */}
      {types.length > 1 && (
        <FilterField label="Plant type" className="w-full sm:w-[220px]">
          <Select
            size="sm"
            aria-label="Plant type"
            value={type}
            onValueChange={(v) => (onTypeChange ? onTypeChange(v) : selection.setType(v))}
            options={[
              { value: ALL, label: 'All plant types', hint: `${plants.length}` },
              ...types.map((t) => ({
                value: t,
                label: PLANT_TYPE_LABEL[t] ?? t,
                hint: `${plants.filter((p) => typeOf(p) === t).length}`,
              })),
            ]}
          />
        </FilterField>
      )}
      <FilterField label="Plant" className="w-full sm:w-[240px]">
        <Select
          size="sm"
          aria-label="Plant"
          value={plant || undefined}
          placeholder="No plant available"
          disabled={inType.length === 0}
          onValueChange={(v) => (onPlantChange ? onPlantChange(v) : selection.setPlant(v))}
          options={[
            ...(allowAll && inType.length > 1
              ? [
                  {
                    value: ALL,
                    label:
                      type === ALL
                        ? `All plants (${inType.length})`
                        : `All ${typeShort(type)} plants (${inType.length})`,
                  },
                ]
              : []),
            ...inType.map((p) => ({ value: p.plantId, label: p.name, hint: `${p.code} · ${typeShort(typeOf(p))}` })),
          ]}
        />
      </FilterField>
    </>
  );
}

export interface AppliedChip {
  label: string;
  value: ReactNode;
}

/** "Showing: …" — exactly which filters produced the report below. */
export function AppliedFilters({
  chips,
  onReset,
  className,
}: {
  chips: AppliedChip[];
  onReset?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <span className="text-ink-500 text-xs font-medium">Showing</span>
      {chips.map((c) => (
        <span
          key={c.label}
          className="border-line bg-surface text-ink-700 inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs"
        >
          <span className="text-ink-400">{c.label}</span>
          <span className="text-ink-900 font-medium">{c.value}</span>
        </span>
      ))}
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className="text-ink-500 hover:text-ink-900 inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs font-medium transition-colors"
        >
          <X className="size-3.5" />
          Reset filters
        </button>
      )}
    </div>
  );
}

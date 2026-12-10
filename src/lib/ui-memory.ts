'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * What the user picked or searched on a page, remembered for this browser tab (sessionStorage) so it is still
 * there on coming back. Only view choices are stored: never tokens or business data.
 */
const ROOT = 'ommis.ui.';
const prefix = (pathname: string) => `${ROOT}${pathname.startsWith('/admin') ? 'admin' : 'client'}.`;

function read<T>(key: string): { v: T } | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { v: T }) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown): void {
  try {
    sessionStorage.setItem(key, JSON.stringify({ v }));
  } catch {
    /* storage blocked or full: the page simply does not remember */
  }
}

/** Forget one area's choices (sign-out, or another user signing in on this tab). */
export function clearUiMemory(area: 'client' | 'admin'): void {
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(`${ROOT}${area}.`)) sessionStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}
export function claimUiMemory(area: 'client' | 'admin', userId: string): void {
  const key = `${ROOT}${area}.owner`;
  const owner = read<string>(key)?.v;
  if (owner !== undefined && owner !== userId) clearUiMemory(area);
  write(key, userId);
}

/** `useState` that survives leaving the page and coming back. */
export function useStickyState<T>(name: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  // fixed at mount: a link that arrives with its own query keeps its own memory
  const [key] = useState(() => `${prefix(pathname)}state:${pathname}?${search}:${name}`);
  const [value, setValue] = useState<T>(() => {
    const hit = read<T>(key);
    return hit ? hit.v : initial;
  });
  const set = useCallback<Dispatch<SetStateAction<T>>>(
    (next) =>
      setValue((prev) => {
        const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        write(key, v);
        return v;
      }),
    [key],
  );
  return [value, set];
}

// ---------------------------------------------------------------- filters kept in the URL

/** Forms and drill-downs always say what they are for in their link: nothing to put back. */
const NOT_RESTORED = /\/(new|record|detail)$/;
/** Links that only say which plant (report tabs, dashboard shortcuts) still get the other filters back. */
const CONTEXT = ['plant', 'type'];
const PLANT_SCOPED = ['params', 'param', 'item'];

export const rememberQuery = (pathname: string, search: string) => write(`${prefix(pathname)}url:${pathname}`, search);

/** The query string to restore on arriving at a page, or null to leave the link as it is. */
export function queryToRestore(pathname: string, search: string): string | null {
  if (NOT_RESTORED.test(pathname)) return null;
  const saved = read<string>(`${prefix(pathname)}url:${pathname}`)?.v;
  if (!saved) return null;
  if (!search) return saved;
  const incoming = new URLSearchParams(search);
  if (![...incoming.keys()].every((k) => CONTEXT.includes(k))) return null;
  const merged = new URLSearchParams(saved);
  if (incoming.has('plant') && incoming.get('plant') !== merged.get('plant'))
    for (const k of PLANT_SCOPED) merged.delete(k);
  for (const [k, v] of incoming) merged.set(k, v);
  return merged.toString() === incoming.toString() ? null : merged.toString();
}

// ---------------------------------------------------------------- pages visited, for the Back button

const trail: Array<{ path: string; url: string }> = [];

export function trackPage(path: string, search: string): void {
  const entry = { path, url: search ? `${path}?${search}` : path };
  if (trail.at(-1)?.path === path)
    trail[trail.length - 1] = entry; // same page, filters changed
  else if (trail.at(-2)?.path === path)
    trail.splice(-2, 2, entry); // went back
  else trail.push(entry);
  if (trail.length > 50) trail.shift();
}

/** The page the user came from, with its filters; null on a fresh load. */
export const previousPage = (): string | null => trail.at(-2)?.url ?? null;

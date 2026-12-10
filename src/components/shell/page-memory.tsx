'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { claimUiMemory, queryToRestore, rememberQuery, trackPage } from '@/lib/ui-memory';

/**
 * Wraps the pages of a signed-in area: remembers each page's filters (the query string) and puts them back
 * when the user returns through a menu link. The page waits for that, so it never shows the defaults first.
 */
export function PageMemory({
  area,
  userId,
  children,
}: {
  area: 'client' | 'admin';
  userId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useState(() => claimUiMemory(area, userId));
  const shown = useRef<string | null>(null);
  // only on arriving: clearing a filter while on the page must stay cleared
  const restore = shown.current === pathname ? null : queryToRestore(pathname, search);

  useEffect(() => {
    if (restore !== null) {
      router.replace(`${pathname}?${restore}${window.location.hash}`, { scroll: false });
      return;
    }
    shown.current = pathname;
    rememberQuery(pathname, search);
    trackPage(pathname, search);
  }, [router, pathname, search, restore]);

  return restore === null ? <>{children}</> : null;
}

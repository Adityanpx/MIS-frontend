'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

/** The figures of the MIS report that open their own day-by-day page. */
export type DrillView = 'value' | 'balance' | 'cash' | 'staff' | 'safety';
export type Drill = (view: DrillView, item: string, field?: string) => string;

/** A clickable figure; plain text when there is nothing to open. */
export function DrillLink({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return <>{children}</>;
  return (
    <Link
      href={href}
      title="Open day-by-day values"
      className="hover:text-brand-500 underline decoration-dotted underline-offset-4 hover:decoration-solid print:no-underline"
    >
      {children}
    </Link>
  );
}

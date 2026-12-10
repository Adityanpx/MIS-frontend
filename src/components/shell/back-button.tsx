'use client';

import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { usePathname, useRouter } from 'next/navigation';
import { previousPage } from '@/lib/ui-memory';

/** Where "Back" leads when there is no earlier page (opened from a link or refreshed). */
function parentOf(pathname: string): string {
  if (pathname.startsWith('/admin')) {
    const parts = pathname.split('/').filter(Boolean);
    return parts.length > 2 ? `/admin/${parts[1]}` : '/admin';
  }
  const section = /^\/(reports|mis|billing|company)\//.exec(pathname)?.[1];
  return section ? `/${section}` : '/';
}

export function BackButton({ fallback }: { fallback?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  // the two home pages have nothing to go back to
  if (pathname === '/' || pathname === '/admin') return null;
  return (
    <motion.button
      type="button"
      onClick={() => router.push(previousPage() ?? fallback ?? parentOf(pathname))}
      whileHover="hover"
      whileTap={{ scale: 0.95 }}
      className="no-print border-line bg-surface text-ink-700 hover:border-brand-500 hover:text-brand-600 focus-visible:ring-brand-500/25 group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border pr-3.5 pl-1 text-[13px] font-medium shadow-sm transition-colors focus-visible:ring-4 focus-visible:outline-none"
    >
      <span className="bg-brand-50 text-brand-600 group-hover:bg-brand-500 grid size-6 place-items-center rounded-full transition-colors group-hover:text-white">
        <motion.span variants={{ hover: { x: -2 } }} className="grid place-items-center">
          <ArrowLeft className="size-3.5" />
        </motion.span>
      </span>
      Back
    </motion.button>
  );
}

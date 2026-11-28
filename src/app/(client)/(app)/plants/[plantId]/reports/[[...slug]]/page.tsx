'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/misc';

/** Reports now live outside the plant (/reports/:slug?plant=): old links keep working. */
export default function PlantReportsRedirect() {
  const { plantId, slug } = useParams<{ plantId: string; slug?: string[] }>();
  const sp = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const q = new URLSearchParams(sp.toString());
    q.set('plant', plantId);
    router.replace(`/reports${slug?.[0] ? `/${slug[0]}` : ''}?${q.toString()}`);
  }, [plantId, slug, sp, router]);
  return <Skeleton className="rounded-card h-96" />;
}

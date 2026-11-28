'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/misc';

/** The MIS report now lives outside the plant (/mis): old links (/plants/:id/mis/:date?from=#quality) still work. */
export default function PlantMisRedirect() {
  const { plantId, date } = useParams<{ plantId: string; date?: string[] }>();
  const sp = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const q = new URLSearchParams(sp.toString());
    q.set('plant', plantId);
    if (date?.[0]) q.set('date', date[0]);
    router.replace(`/mis?${q.toString()}${window.location.hash}`);
  }, [plantId, date, sp, router]);
  return <Skeleton className="rounded-card h-[520px]" />;
}

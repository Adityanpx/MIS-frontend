'use client';

import { useClientAuth } from '@/lib/auth/client-auth';
import { OverviewView } from '@/features/client/overview/overview-view';
import { UserOverviewView } from '@/features/client/overview/user-overview-view';

/**
 * Company home. Company-wide oversight roles (Client Admin, Management) see the portfolio overview;
 * plant-operator roles (editor / checker / verifier / viewer) see their plant's on-site overview.
 */
export default function OverviewPage() {
  const { profile } = useClientAuth();
  const oversight = !!profile?.user.isClientAdmin || !!profile?.user.isManagement;
  return oversight ? <OverviewView /> : <UserOverviewView />;
}

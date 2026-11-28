'use client';

import { BarChart3 } from 'lucide-react';
import { PageHeader } from '@/components/shell/page-header';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/misc';
import { usePlantSelection } from '../company-filter';
import { PlantProvider } from '../plant-context';
import { ReportsView } from './reports-view';

/**
 * /reports and /reports/:slug?type=&plant=&…  — the plant reports, outside the plant: the plant is picked in the
 * report's own filter bar (Plant type → Plant). Everything below runs in that plant's context.
 */
export function CompanyReports() {
  const sel = usePlantSelection({ allowAll: false });
  if (sel.plants.length === 0 || !sel.plant) {
    return (
      <>
        <PageHeader title="Reports" />
        <Card>
          <EmptyState
            icon={<BarChart3 />}
            title="No plant to report on yet"
            description="Reports open once a plant you have access to has finished its set-up."
          />
        </Card>
      </>
    );
  }
  return (
    <PlantProvider plantId={sel.plant}>
      <ReportsView />
    </PlantProvider>
  );
}

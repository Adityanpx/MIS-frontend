import type { Metric, MetricCard } from './logic';
import type { MaintenanceData } from './types';

/** Which popup is open. One dialog swaps between them, like the client's dashboard. */
export type View =
  | { kind: 'detail'; metric: Metric; sub: MetricCard['sub'] }
  | { kind: 'incidentRead'; id: string; back: View }
  | { kind: 'actionRead'; id: string; back: View }
  | { kind: 'status' }
  | { kind: 'breakdown'; id?: string }
  | { kind: 'action'; id?: string; breakdownId: string; from: 'status' | 'breakdown' }
  | { kind: 'history'; equipmentId?: string }
  | { kind: 'register' }
  | { kind: 'equipment'; id?: string }
  | { kind: 'requests' }
  | { kind: 'review'; id: string }
  | { kind: 'pmRegister' }
  | { kind: 'pmPlan'; metric: PmMetric }
  | { kind: 'pmEdit'; key: string }
  | { kind: 'pmNew' }
  | { kind: 'pmCopy' };

export type PmMetric = 'all' | 'completed' | 'rate' | 'upcoming' | 'overdue' | 'missed';

export interface ViewProps {
  /** Records of the plants chosen on the overview. */
  data: MaintenanceData;
  range: { from: string; to: string };
  go: (v: View | null) => void;
}

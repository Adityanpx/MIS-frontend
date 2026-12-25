export type Priority = 'critical' | 'high' | 'medium' | 'low';
export type BreakdownState = 'reported' | 'diagnosing' | 'awaiting_parts' | 'repairing' | 'monitoring' | 'completed' | 'closed';
export type ActionState = 'open' | 'in_progress' | 'completed' | 'cancelled';
export type PmState = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
export type Frequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface Plant { id: string; name: string; code: string }
export interface Equipment {
  id: string; plantId: string; type: string; tag: string; serial: string; area: string; criticality: Priority;
}
export interface Breakdown {
  id: string; plantId: string; equipmentId: string; number: number; startedAt: string; status: BreakdownState;
  priority: Priority; category: string; impact: string; workOrder: string | null; contractor: string | null;
  repairStartedAt: string | null; repairFinishedAt: string | null; restoredAt: string | null; rootCause: string | null;
  repairPerformed: string | null; partsCost: number; labourCost: number; otherCost: number;
}
export interface FollowUp {
  id: string; plantId: string; breakdownId: string; number: number; description: string; owner: string;
  dueDate: string; status: ActionState; type: string; completedOn: string | null;
}
export type EquipmentValues = Pick<Equipment, 'type' | 'tag' | 'serial' | 'area' | 'criticality'>;
export interface EquipmentRequest {
  id: string; plantId: string; equipmentId: string; number: number; before: EquipmentValues; proposed: EquipmentValues;
  requester: string; reason: string; status: 'pending' | 'approved' | 'rejected'; decidedBy: string | null;
}
export interface PmTask {
  id: string; plantId: string; seq: number; equipmentName: string; equipmentTag: string | null; part: string;
  action: string; frequency: Frequency; owner: string; firstDue: string;
}
export interface PmUpdate {
  taskId: string; due: string; status: PmState; completedOn: string | null; owner: string; notes: string | null;
}
export interface MaintenanceData {
  plants: Plant[]; equipment: Equipment[]; breakdowns: Breakdown[]; actions: FollowUp[];
  requests: EquipmentRequest[]; pmTasks: PmTask[]; pmUpdates: PmUpdate[];
}

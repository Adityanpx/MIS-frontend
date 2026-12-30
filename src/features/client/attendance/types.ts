import type { AttendanceStatus, StaffCategory } from '@/shared/schemas/attendance';

export type { AttendanceStatus, StaffCategory };

export interface Assignment {
  id: string;
  slot: number;
  name: string;
  post: string;
  from: string;
  to: string | null;
  replacesFrom: string | null;
  archiveFrom: string | null;
  previousTo: string | null;
}

/** One line of the register: one person (or one vacant stretch) of a slot within the month. */
export interface RegisterRow {
  key: string;
  slot: number;
  assignmentId: string | null;
  name: string;
  post: string;
  vacant: boolean;
  /** Days of the month this person held the slot (up to today). */
  dates: string[];
  cells: Record<string, AttendanceStatus | null>;
  totals: Record<AttendanceStatus, number>;
  unmarked: number;
  monthlySalary: number | null;
  salaryInherited: boolean;
}

export interface RegisterData {
  plantId: string;
  category: StaffCategory;
  month: string;
  today: string;
  firstDate: string;
  dates: string[];
  rows: RegisterRow[];
  assignments: Assignment[];
  designations: string[];
  policy: { leavePaid: boolean; weekOffPaid: boolean };
  maxSlots: number;
}

export interface AttendanceDay {
  date: string;
  total: number;
  vacant: number;
  present: number;
  onLeave: number;
  weekOff: number;
  absent: number;
  recorded: boolean;
}
export interface CategorySummary {
  total: number;
  vacantPositions: number;
  totals: Record<AttendanceStatus, number>;
  daysRecorded: number;
  periodDays: number;
  days: AttendanceDay[];
}
export interface PlantAttendance {
  plantId: string;
  name: string;
  categories: Record<StaffCategory, CategorySummary>;
}
export interface AttendanceSummary {
  from: string;
  to: string;
  plants: PlantAttendance[];
}

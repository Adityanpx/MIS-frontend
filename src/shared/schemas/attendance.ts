import { z } from 'zod';
import { isoDate, uuid } from './common';

/** Staff categories of the attendance register. */
export const STAFF_CATEGORIES = ['Payroll', 'FTC', 'TP'] as const;
export type StaffCategory = (typeof STAFF_CATEGORIES)[number];
export const staffCategory = z.enum(STAFF_CATEGORIES);

export const CATEGORY_LABEL: Record<StaffCategory, string> = {
  Payroll: 'Payroll Staff',
  FTC: 'Fixed-Term Contract Staff (FTC)',
  TP: 'Third Party Staff (TP)',
};

/** Daily status codes: P / L / A / V / W in the register and the Excel template. */
export const ATTENDANCE_STATUSES = ['Present', 'On-Leave', 'Absent', 'Vacant', 'Week-Off'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const attendanceStatus = z.enum(ATTENDANCE_STATUSES);
export const STATUS_CODE: Record<AttendanceStatus, string> = {
  Present: 'P', 'On-Leave': 'L', Absent: 'A', Vacant: 'V', 'Week-Off': 'W',
};

/** The register starts here (the first month of the client's records). */
export const ATTENDANCE_FIRST_DATE = '2025-04-01';
export const ATTENDANCE_MAX_SLOTS = 100;

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
const text = (max: number) => z.string().trim().max(max);

export const registerQuery = z.object({ category: staffCategory, month });

export const marksBody = z
  .object({
    category: staffCategory,
    marks: z
      .array(
        z
          .object({
            slot: z.number().int().min(1).max(ATTENDANCE_MAX_SLOTS),
            date: isoDate,
            /** null clears the mark. */
            status: attendanceStatus.nullable(),
          })
          .strict(),
      )
      .min(1)
      .max(5000),
  })
  .strict();

export const staffAddBody = z
  .object({ category: staffCategory, name: text(120).min(2), post: text(80).min(1), from: isoDate })
  .strict();

export const staffPatchBody = z
  .object({ name: text(120).min(2).optional(), post: text(80).min(1).optional() })
  .strict()
  .refine((b) => b.name !== undefined || b.post !== undefined, 'Nothing to change');

export const replacementBody = z
  .object({
    category: staffCategory,
    slot: z.number().int().min(1).max(ATTENDANCE_MAX_SLOTS),
    name: text(120).min(2),
    post: text(80).min(1),
    /** The new employee's first working day. */
    from: isoDate,
    /** The previous employee's last working day (default: the day before `from`). */
    last: isoDate.optional(),
  })
  .strict();

export const replacementUndoBody = z
  .object({ category: staffCategory, slot: z.number().int().min(1).max(ATTENDANCE_MAX_SLOTS) })
  .strict();

export const salariesBody = z
  .object({
    category: staffCategory,
    month,
    items: z
      .array(
        z.object({ assignmentId: uuid, monthlySalary: z.number().min(0).max(99_999_999).nullable() }).strict(),
      )
      .min(1)
      .max(500),
  })
  .strict();

export const payPolicyBody = z
  .object({ category: staffCategory, month, leavePaid: z.boolean(), weekOffPaid: z.boolean() })
  .strict();

/** Overview: the period's attendance of the selected plants, one block per category. */
export const attendanceSummaryQuery = z.object({
  from: isoDate,
  to: isoDate,
  /** Comma separated plant ids; default = every plant the user can see. */
  plants: z
    .string()
    .optional()
    .transform((s) => (s ? s.split(',').filter(Boolean) : undefined))
    .pipe(z.array(uuid).max(200).optional()),
});

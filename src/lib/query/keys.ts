/**
 * Every TanStack Query key in one place. Client keys start with 'c', Super Admin keys with 'a',
 * so one sign-out can drop a whole area (queryClient.removeQueries({ queryKey: ['c'] })).
 * Later files ADD keys here; never inline array keys in components.
 */
export const qk = {
  publicPlatform: ['public', 'platform'] as const,
  client: {
    all: ['c'] as const,
    me: ['c', 'me'] as const,
    banners: ['c', 'banners'] as const,
    plants: ['c', 'plants'] as const,
    plant: (plantId: string) => ['c', 'plant', plantId] as const,
    billingSummary: ['c', 'billing', 'summary'] as const,
    // File 2
    overview: ['c', 'overview'] as const,
    overviewAnalytics: (from: string, to: string) => ['c', 'overview', 'analytics', from, to] as const,
    plantAnalytics: (from: string, to: string, plant: string) =>
      ['c', 'overview', 'plant-analytics', from, to, plant] as const,
    plantDaily: (from: string, to: string, plant: string, kind: string, code: string) =>
      ['c', 'overview', 'plant-daily', from, to, plant, kind, code] as const,
    overviewDaily: (key: string) => ['c', 'overview', 'daily', key] as const,
    dashboard: (plantId: string, date: string | null) =>
      ['c', 'plant', plantId, 'dashboard', date ?? 'latest'] as const,
    mis: (plantId: string, date: string | null, from?: string | null) =>
      ['c', 'plant', plantId, 'mis', date ?? 'latest', from ?? ''] as const,
    misDrill: (plantId: string, query: Record<string, string | undefined>) =>
      ['c', 'plant', plantId, 'mis-drill', query] as const,
    complianceAcross: (plantIds: string) => ['c', 'compliance-across', plantIds] as const,
    compliance: (plantId: string) => ['c', 'plant', plantId, 'compliance'] as const,
    complianceDocs: (plantId: string, recordId: string) => ['c', 'plant', plantId, 'compliance', recordId, 'docs'] as const,
    trend: (plantId: string, param: string, from: string, to: string) =>
      ['c', 'plant', plantId, 'trend', param, from, to] as const,
    layout: (plantId: string) => ['c', 'plant', plantId, 'layout'] as const,
    pdfs: (plantId: string, year: number, month: number) => ['c', 'plant', plantId, 'pdfs', year, month] as const,
    // File 3
    logCalendar: (plantId: string, month: string) => ['c', 'plant', plantId, 'logsheets', 'calendar', month] as const,
    logForm: (plantId: string, date: string) => ['c', 'plant', plantId, 'logsheets', 'form', date] as const,
    logHistory: (plantId: string, date: string) => ['c', 'plant', plantId, 'logsheets', 'history', date] as const,
    corrections: (plantId: string, status: string) => ['c', 'plant', plantId, 'corrections', status] as const,
    settings: (plantId: string, section: string) => ['c', 'plant', plantId, 'settings', section] as const,
    // File 4
    report: (plantId: string, slug: string, query: Record<string, unknown>) =>
      ['c', 'plant', plantId, 'report', slug, query] as const,
    exportJob: (id: string) => ['c', 'export', id] as const,
    company: ['c', 'company'] as const,
    users: (query: Record<string, unknown>) => ['c', 'company', 'users', query] as const,
    audit: (query: Record<string, unknown>) => ['c', 'company', 'audit', query] as const,
    companyExports: ['c', 'company', 'exports'] as const,
    billing: (part: string, query?: Record<string, unknown>) => ['c', 'billing', part, query ?? {}] as const,
    invoice: (id: string) => ['c', 'billing', 'invoice', id] as const,
    // v1.1
    portfolio: (date: string, standard: string, period?: string) => ['c', 'portfolio', date, standard, period] as const,
    breakdowns: (plantId: string, filters: unknown) =>
      ['c', 'plant', plantId, 'maintenance', 'breakdowns', filters] as const,
    breakdown: (plantId: string, id: string) => ['c', 'plant', plantId, 'maintenance', 'breakdowns', id] as const,
    equipment: (plantId: string) => ['c', 'plant', plantId, 'maintenance', 'equipment'] as const,
    equipmentById: (plantId: string, id: string) => ['c', 'plant', plantId, 'maintenance', 'equipment', id] as const,
    // Staff attendance register
    attendanceSummary: (from: string, to: string, plants: string) => ['c', 'attendance', 'summary', from, to, plants] as const,
    attendanceAll: ['c', 'attendance'] as const,
    attendanceRegister: (plantId: string, category: string, month: string) =>
      ['c', 'attendance', 'register', plantId, category, month] as const,
    // O&M Billing
    omBills: (query: Record<string, unknown>) => ['c', 'om-billing', 'bills', query] as const,
    omBill: (id: string) => ['c', 'om-billing', 'bill', id] as const,
    omPayments: (query: Record<string, unknown>) => ['c', 'om-billing', 'payments', query] as const,
    omSummary: (query: Record<string, unknown>) => ['c', 'om-billing', 'summary', query] as const,
    omDetail: (query: Record<string, unknown>) => ['c', 'om-billing', 'detail', query] as const,
    omLedger: (query: Record<string, unknown>) => ['c', 'om-billing', 'ledger', query] as const,
  },
  admin: {
    all: ['a'] as const,
    me: ['a', 'me'] as const,
    // File 5: one key per API path + query, e.g. ['a', '/clients', { page: 1 }]
    r: (path: string, query?: Record<string, unknown>) => ['a', path, query ?? {}] as const,
  },
};

import type { ExportDoc, ExportSection } from '@/lib/export/table-export';
import { fmtDate } from '@/lib/format';
import type { DashboardData } from '../engine-types';

const num = (v: number | null | undefined, decimals = 2) =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : Number(v.toFixed(decimals));
const limit = (min: number | null, max: number | null) =>
  min !== null && max !== null ? `${min} – ${max}` : max !== null ? `≤ ${max}` : min !== null ? `≥ ${min}` : '';

/** The dashboard of one date as records (Excel): the same figures as the cards, one table per section. */
export function dashboardDoc(d: DashboardData, plantName: string): ExportDoc {
  const t = d.tabs;
  const sections: ExportSection[] = [];

  const cards = (heading: string, list: Array<{ title: string; unit: string; bigNumber: number | null; mtd: { value: number | null }; utd: { value: number | null }; events: { mtd: number; utd: number }; decimals?: number }>) => {
    if (!list.length) return;
    sections.push({
      heading,
      head: ['Parameter', 'Unit', 'Today', 'MTD', 'UTD', 'Events MTD', 'Events UTD'],
      rows: list.map((c) => [c.title, c.unit, num(c.bigNumber, c.decimals), num(c.mtd.value, c.decimals), num(c.utd.value, c.decimals), c.events.mtd, c.events.utd]),
    });
  };
  cards('Key parameters', t?.key ?? d.keyParameters ?? []);
  cards('Chemicals', t?.chemicals ?? d.chemicals ?? []);

  const lab = t?.compliance.lab;
  for (const [heading, rows] of [['Quality control · Inlet', lab?.inlet ?? []], ['Quality control · Outlet', lab?.outlet ?? []]] as const) {
    if (!rows.length) continue;
    sections.push({
      heading,
      head: ['Parameter', 'Unit', 'Limit', 'Today', 'Result today', 'Average MTD', 'Result MTD', 'Average UTD', 'Result UTD'],
      rows: rows.map((r) => [r.name, r.unit, limit(r.min, r.max), num(r.act, r.decimals), r.resultToday ?? '', num(r.avg.mtd, r.decimals), r.resultMtd ?? '', num(r.avg.utd, r.decimals), r.resultUtd ?? '']),
    });
  }
  if (!lab && d.quality?.length) {
    sections.push({
      heading: 'Quality control',
      head: ['Parameter', 'Unit', 'Limit', 'Today', 'Result'],
      rows: d.quality.map((q) => [q.title, q.unit, limit(q.min, q.max), num(q.bigNumber), String(q.result ?? '')]),
    });
  }

  const staff = t?.administrative.staff ?? d.staff ?? [];
  if (staff.length)
    sections.push({ heading: 'Staff', head: ['Category', 'Present', 'Absent'], rows: staff.map((s) => [s.category, num(s.present, 0), num(s.absent, 0)]) });

  const cash = t?.administrative.cash ?? d.cash;
  if (cash)
    sections.push({ heading: 'Site cash (₹)', head: ['Today', 'MTD', 'UTD', 'In hand'], rows: [[num(cash.today), num(cash.mtd), num(cash.utd), num(cash.inHand)]] });

  const c = d.summary.compliance;
  sections.push({
    heading: 'Compliance summary',
    head: ['Compliance MTD (%)', 'Compliance UTD (%)', 'Exceedances MTD', 'Exceedances UTD', 'Failing today', 'Data days MTD', 'Data days UTD'],
    rows: [[num(c.mtdPct, 1), num(c.utdPct, 1), c.exceedancesMtd, c.exceedancesUtd, c.failingToday, `${d.summary.dataDays.mtd} / ${d.summary.dataDays.mtdDays}`, `${d.summary.dataDays.utd} / ${d.summary.dataDays.utdDays}`]],
  });

  if (d.alerts.length)
    sections.push({ heading: 'Alerts', head: ['Level', 'Alert', 'Detail'], rows: d.alerts.map((a) => [a.level, a.title, a.detail]) });

  return { title: `Dashboard · ${plantName}`, subtitle: `${fmtDate(d.header.reportDate)} · ${d.header.companyName}`, sections };
}

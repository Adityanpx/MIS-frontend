/**
 * The Client Admin cards and their popups, built from the daily figures of the selected plants.
 * Quantities are added up per day across plants, then Standard/Average/Minimum/Maximum are read off those
 * daily totals. Quality readings are averaged, never added. With one plant selected the figures are that
 * plant's own, the same as on the plant-operator page.
 */
import type { OverviewDaily, PlantAnalytics, QualityStat } from './analytics';
import type { PlantDaily, PlantDailyFoot, PlantStatCard } from './plant-analytics';

export interface PlantSection {
  plantId: string;
  name: string;
  type: string;
  detail: PlantDaily;
}

export interface PortfolioCard {
  card: PlantStatCard;
  detail: PlantDaily;
  plantSections: PlantSection[];
  /** Extra text a card shows (the expense description). */
  note?: string | null;
}

/** One staff category: the average head-count figures over the period, all selected plants added up. */
export interface StaffPortfolioCard {
  code: string;
  name: string;
  total: number | null;
  vacant: number | null;
  present: number | null;
  leave: number | null;
  absent: number | null;
  detail: PlantDaily;
  plantSections: PlantSection[];
}

type DailyPlant = OverviewDaily['plants'][number];
type Day = Map<string, number>; // date -> value

const sum = (xs: number[]) => xs.reduce((a, v) => a + v, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : null);
const low = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
const high = (xs: number[]) => (xs.length ? Math.max(...xs) : null);
const present = <T>(xs: Array<T | null | undefined>) => xs.filter((v): v is T => v !== null && v !== undefined);

/** One plant's values of one column of one daily table. */
function columnOf(p: DailyPlant, table: string, key: string): Day {
  const out: Day = new Map();
  for (const r of p.tables.find((t) => t.key === table)?.rows ?? []) {
    const v = r[key];
    if (typeof v === 'number') out.set(String(r.date), v);
  }
  return out;
}

/** Every date any of the plants has a row for, in order. */
const datesOf = (plants: DailyPlant[], table: string) =>
  [
    ...new Set(plants.flatMap((p) => p.tables.find((t) => t.key === table)?.rows.map((r) => String(r.date)) ?? [])),
  ].sort();

const at = (days: Day[], date: string) => present(days.map((d) => d.get(date)));

const foot = (label: string, value: number | null, unit: string): PlantDailyFoot => ({ label, value, unit });
const limitFoot = (n: number): PlantDailyFoot => ({
  label: 'Limit Reached / Exceeded',
  value: n,
  unit: '',
  days: true,
  exceeded: n > 0,
});

/** A quantity card (treated volume, electricity, biogas, a chemical). */
function sumCard(o: {
  code: string;
  name: string;
  unit: string;
  decimals: number;
  table: string;
  column: string;
  plants: DailyPlant[];
  standardOf: (plantId: string) => number | null | undefined;
  chemical?: boolean;
  /** Headline: the period total (default) or the daily average. */
  headline?: 'sum' | 'avg';
  /** Which side of the standard is a breach: above it (default), below it, or none. */
  breach?: 'above' | 'below' | 'none';
  kind?: PlantDaily['kind'];
}): PortfolioCard {
  const avgHead = o.headline === 'avg';
  const bad = (v: number, std: number) => (o.breach === 'none' ? false : o.breach === 'below' ? v < std : v > std);
  const kindOf = (o.chemical ? 'chemical' : (o.kind ?? 'key')) as PlantDaily['kind'];
  const per = o.plants
    .map((p) => ({ p, days: columnOf(p, o.table, o.column) }))
    .filter((x) => x.p.tables.some((t) => t.key === o.table));
  const dates = datesOf(o.plants, o.table);
  const totals = dates.map((d) => {
    const vs = at(
      per.map((x) => x.days),
      d,
    );
    return vs.length ? sum(vs) : null;
  });
  const vals = present(totals);
  // a combined standard only exists when every plant in the total has one
  const standards = per.filter((x) => x.days.size > 0).map((x) => o.standardOf(x.p.plantId));
  const standard = standards.length && present(standards).length === standards.length ? sum(present(standards)) : null;
  const exceedDays = standard === null ? 0 : vals.filter((v) => bad(v, standard)).length;
  const card: PlantStatCard = {
    code: o.code,
    name: o.name,
    unit: o.unit,
    decimals: o.decimals,
    value: avgHead ? mean(vals) : sum(vals),
    total: sum(vals),
    standard,
    avg: mean(vals),
    min: low(vals),
    max: high(vals),
    exceedDays,
  };

  const many = per.length > 1;
  const u = o.unit;
  const num = (key: string, header: string) => ({ key, header, decimals: o.decimals });
  /** Safety items read Required (Nos) | Available (Nos), the available figure red when below the requirement. */
  const safety = o.kind === 'safety';
  const safetyCols = [num('standard', `Required (${u})`), { ...num('value', `Available (${u})`), flag: 'below' as const }];
  const received = o.chemical ? per.map((x) => columnOf(x.p, o.table, 'received')) : [];
  const balance = o.chemical ? per.map((x) => columnOf(x.p, o.table, 'balance')) : [];
  let running = 0;
  const rows = dates.map((date, i) => {
    const total = totals[i] ?? null;
    if (total !== null) running += total;
    const row: Record<string, string | number | null> = {
      date,
      value: total,
      cumulative: total === null ? null : running,
      ...(safety ? { standard } : {}),
    };
    per.forEach((x) => (row[x.p.plantId] = x.days.get(date) ?? null));
    if (o.chemical && !many) {
      row.received = received[0]?.get(date) ?? null;
      row.balance = balance[0]?.get(date) ?? null;
    }
    return row;
  });
  const columns = many
    ? [
        ...per.map((x) => num(x.p.plantId, `${x.p.name} (${u})`)),
        num('value', `Total (${u})`),
        num('cumulative', `Cumulative (${u})`),
      ]
    : o.chemical
      ? [
          num('value', `Consumed (${u})`),
          num('cumulative', `Cumulative (${u})`),
          num('received', `Received (${u})`),
          num('balance', `Balance (${u})`),
        ]
      : safety
        ? safetyCols
        : [num('value', `Actual Value (${u})`), num('cumulative', `Cumulative Value (${u})`)];

  const plantSections: PlantSection[] = per.map((x, idx) => {
    const pDates = [...x.days.keys()].sort();
    const pVals = pDates.map((d) => x.days.get(d) ?? null);
    const pPresent = present(pVals);
    const pStd = o.standardOf(x.p.plantId) ?? null;
    const pExceed = pStd === null ? 0 : pPresent.filter((v) => bad(v, pStd)).length;
    let pRunning = 0;
    const pRows = pDates.map((date) => {
      const v = x.days.get(date) ?? null;
      if (v !== null) pRunning += v;
      const row: Record<string, string | number | null> = {
        date,
        value: v,
        cumulative: v === null ? null : pRunning,
        ...(safety ? { standard: pStd } : {}),
      };
      if (o.chemical) {
        row.received = received[idx]?.get(date) ?? null;
        row.balance = balance[idx]?.get(date) ?? null;
      }
      return row;
    });
    const pCols = o.chemical
      ? [num('value', `Consumed (${u})`), num('cumulative', `Cumulative (${u})`), num('received', `Received (${u})`), num('balance', `Balance (${u})`)]
      : safety
        ? safetyCols
        : [num('value', `Actual Value (${u})`), num('cumulative', `Cumulative Value (${u})`)];
    return {
      plantId: x.p.plantId,
      name: x.p.name,
      type: x.p.type,
      detail: {
        code: o.code, kind: kindOf, title: `${o.name} · ${x.p.name}`, unit: u,
        columns: pCols, rows: pRows,
        footer: [
          ...(avgHead ? [] : [foot(o.chemical ? 'Total Consumed' : 'Total', sum(pPresent), u)]),
          foot('Average', mean(pPresent), u), foot('Minimum', low(pPresent), u), foot('Maximum', high(pPresent), u),
          ...(o.chemical ? [foot('Total Received', sum([...(received[idx]?.values() ?? [])]), u)] : []),
          limitFoot(pExceed),
        ],
        dataDays: pPresent.length,
      },
    };
  });

  return {
    card,
    detail: {
      code: o.code,
      kind: kindOf,
      title: o.name,
      unit: u,
      columns,
      rows,
      footer: [
        ...(avgHead ? [] : [foot(o.chemical ? 'Total Consumed' : 'Total', card.total, u)]),
        foot('Average', card.avg, u),
        foot('Minimum', card.min, u),
        foot('Maximum', card.max, u),
        ...(o.chemical ? [foot('Total Received', sum(received.flatMap((d) => [...d.values()])), u)] : []),
        limitFoot(exceedDays),
      ],
      dataDays: vals.length,
    },
    plantSections,
  };
}

/** "≥ 6.5 · ≤ 8.5" -> 8.5: the upper limit, else the lower one (what the plant-operator card shows). */
function limitValue(text: string | null): number | null {
  const m = text?.match(/≤\s*(-?[\d.]+)/) ?? text?.match(/≥\s*(-?[\d.]+)/);
  return m ? Number(m[1]) : null;
}

function qualityCards(side: 'inlet' | 'outlet', plants: DailyPlant[], stats: PlantAnalytics[]): PortfolioCard[] {
  const codes = new Map<string, QualityStat>();
  for (const p of stats)
    for (const q of p[side] ?? []) if (!isFcParam(q) && !codes.has(q.code)) codes.set(q.code, q);

  return [...codes.values()].map((meta) => {
    const own = stats.flatMap((p) => (p[side] ?? []).filter((q) => q.code === meta.code));
    const per = plants
      .map((p) => ({ p, days: columnOf(p, side, meta.code) }))
      .filter((x) => stats.some((s) => s.plantId === x.p.plantId && s[side]?.some((q) => q.code === meta.code)));
    const all = per.flatMap((x) => [...x.days.values()]);
    const limits = new Set(own.map((q) => q.limit));
    const avg = mean(present(own.map((q) => q.avg)));
    const exceedDays = sum(own.map((q) => q.exceedDays));
    const unit = meta.unit === 'value' ? '' : meta.unit;
    const decimals = meta.decimals;
    const card: PlantStatCard = {
      code: meta.code,
      name: meta.name,
      unit: meta.unit,
      decimals,
      value: avg,
      total: null,
      standard: limits.size === 1 ? limitValue(meta.limit) : null,
      avg,
      min: low(all),
      max: high(all),
      exceedDays,
    };

    const many = per.length > 1;
    const suffix = unit ? ` (${unit})` : '';
    const flag = /≤/.test(meta.limit ?? '') ? ('above' as const) : ('below' as const);
    const qualityCols = () => [
      { key: 'standard', header: `Standard Values${suffix}`, decimals },
      { key: 'value', header: `Actual value${suffix}`, decimals, flag },
    ];
    const rows = datesOf(plants, side).map((date) => {
      const row: Record<string, string | number | null> = {
        date,
        standard: card.standard,
        value: mean(
          at(
            per.map((x) => x.days),
            date,
          ),
        ),
      };
      per.forEach((x) => (row[x.p.plantId] = x.days.get(date) ?? null));
      return row;
    });
    const columns = many
      ? [
          ...per.map((x) => ({ key: x.p.plantId, header: `${x.p.name}${suffix}`, decimals })),
          { key: 'value', header: `Average${suffix}`, decimals },
        ]
      : qualityCols();

    const plantSections: PlantSection[] = per.map((x) => {
      const pDates = [...x.days.keys()].sort();
      const pVals = present(pDates.map((d) => x.days.get(d) ?? null));
      const pStd = limitValue(own.find((_q) => stats.find((s) => s.plantId === x.p.plantId)?.[side]?.some((sq) => sq.code === meta.code))?.limit ?? null);
      const pExceed = pStd === null ? 0 : pVals.filter((v) => pStd !== null && v > pStd).length;
      const pRows = pDates.map((date) => ({ date, standard: pStd, value: x.days.get(date) ?? null }));
      return {
        plantId: x.p.plantId, name: x.p.name, type: x.p.type,
        detail: {
          code: meta.code, kind: 'quality' as PlantDaily['kind'], title: `${meta.name} · ${x.p.name}`, unit,
          columns: qualityCols(),
          rows: pRows,
          footer: [
            foot('Average', mean(pVals), unit), foot('Minimum', low(pVals), unit), foot('Maximum', high(pVals), unit),
            limitFoot(pExceed),
          ],
          dataDays: pVals.length,
        },
      };
    });

    return {
      card,
      detail: {
        code: meta.code,
        kind: 'quality',
        title: meta.name,
        unit,
        columns,
        rows,
        footer: [
          foot('Average', card.avg, unit),
          foot('Minimum', card.min, unit),
          foot('Maximum', card.max, unit),
          limitFoot(exceedDays),
        ],
        dataDays: rows.filter((r) => r.value !== null).length,
      },
      plantSections,
    };
  });
}

const STAFF_COLS = [
  { key: 'total', label: 'Total' },
  { key: 'vacant', label: 'Vacant' },
  { key: 'present', label: 'Present' },
  { key: 'leave', label: 'On-Leave' },
  { key: 'absent', label: 'Absent' },
] as const;

function staffCards(plants: DailyPlant[]): StaffPortfolioCard[] {
  const cats = new Map<string, string>();
  for (const p of plants)
    for (const t of p.tables) if (t.key.startsWith('staff:')) cats.set(t.key, t.title);

  return [...cats].map(([table, name]) => {
    const per = plants.filter((p) => p.tables.some((t) => t.key === table));
    const dates = datesOf(per, table);
    const col = (p: DailyPlant, key: string) => columnOf(p, table, key);
    const detailOf = (list: DailyPlant[], title: string): PlantDaily => {
      const days = list.map((p) => Object.fromEntries(STAFF_COLS.map((c) => [c.key, col(p, c.key)])));
      const rows = dates
        .filter((d) => list.length > 1 || days[0]?.total?.has(d) || days[0]?.present?.has(d))
        .map((date) => {
          const row: Record<string, string | number | null> = { date };
          for (const c of STAFF_COLS) {
            const vs = present(days.map((x) => x[c.key].get(date)));
            row[c.key] = vs.length ? sum(vs) : null;
          }
          return row;
        });
      const avgOf = (k: string) => mean(present(rows.map((r) => (typeof r[k] === 'number' ? (r[k] as number) : null))));
      return {
        code: table,
        kind: 'staff',
        title,
        unit: 'Nos',
        columns: [
          { key: 'total', header: 'Total (Nos)', decimals: 0 },
          { key: 'vacant', header: 'Vacant (Nos)', decimals: 0 },
          { key: 'present', header: 'Present (Nos)', decimals: 0 },
          { key: 'leave', header: 'On-Leave (Nos)', decimals: 0 },
          { key: 'absent', header: 'Absent (Nos)', decimals: 0 },
        ],
        rows,
        footer: STAFF_COLS.map((c) => foot(`Average ${c.label}`, avgOf(c.key), 'Nos')),
        dataDays: rows.filter((r) => r.present !== null).length,
      };
    };
    const all = detailOf(per, name);
    const avg = (k: string) => all.footer.find((f) => f.label === `Average ${STAFF_COLS.find((c) => c.key === k)?.label}`)?.value ?? null;
    return {
      code: table,
      name,
      total: avg('total'),
      vacant: avg('vacant'),
      present: avg('present'),
      leave: avg('leave'),
      absent: avg('absent'),
      detail: all,
      plantSections: per.map((p) => ({
        plantId: p.plantId,
        name: p.name,
        type: p.type,
        detail: detailOf([p], `${name} · ${p.name}`),
      })),
    };
  });
}

const metaStandard = (p: DailyPlant | undefined, table: string) => {
  const v = p?.tables.find((t) => t.key === table)?.meta?.standard;
  return typeof v === 'number' ? v : null;
};

export function portfolioCards(daily: OverviewDaily, selected: PlantAnalytics[]) {
  const stats = selected.filter((p) => p.hasData);
  const byId = new Map(stats.map((p) => [p.plantId, p]));
  const plants = daily.plants.filter((p) => byId.has(p.plantId));

  const plantById = new Map(plants.map((p) => [p.plantId, p]));
  const safetyItems = new Map<string, string>();
  for (const p of plants)
    for (const t of p.tables) if (t.key.startsWith('safety:') && !safetyItems.has(t.key)) safetyItems.set(t.key, t.title);

  /** Local Site Expenses: the period's spend, with the most recent day's description. */
  const expenseCard = (): PortfolioCard | null => {
    if (!plants.some((p) => p.tables.some((t) => t.key === 'expense'))) return null;
    const c = sumCard({
      code: 'expense',
      name: 'Expense Amount',
      unit: '₹',
      decimals: 0,
      table: 'expense',
      column: 'v',
      plants,
      standardOf: (id) => metaStandard(plantById.get(id), 'expense'),
      kind: 'expense',
    });
    let note: string | null = null;
    let noteDate = '';
    for (const p of plants)
      for (const r of p.tables.find((t) => t.key === 'expense')?.rows ?? []) {
        const d = r.description;
        if (typeof d === 'string' && d.trim() && String(r.date) >= noteDate) {
          noteDate = String(r.date);
          note = d.trim();
        }
      }
    return { ...c, note };
  };

  const chems = new Map<string, { name: string; unit: string }>();
  for (const p of stats) for (const c of p.chemicals ?? []) if (!chems.has(c.code)) chems.set(c.code, c);

  return {
    treated: sumCard({
      code: 'treated',
      name: 'Sewage Inflow Volume',
      unit: 'MLD',
      decimals: 2,
      table: 'treated',
      column: 'v',
      plants,
      standardOf: (id) => byId.get(id)?.treated?.standard,
    }),
    power: sumCard({
      code: 'power',
      name: 'Total Board Electricity Consumed',
      unit: 'kWh',
      decimals: 0,
      table: 'power',
      column: 'eb',
      plants,
      standardOf: (id) => byId.get(id)?.ebStat?.standard,
    }),
    biogas: sumCard({
      code: 'biogas',
      name: 'Total Biogas Power Generated',
      unit: 'kWh',
      decimals: 0,
      table: 'biogas',
      column: 'bge',
      plants,
      standardOf: (id) => byId.get(id)?.bgeStat?.standard,
    }),
    dg: sumCard({
      code: 'dg',
      name: 'Diesel Generator Power Generation',
      unit: 'kWh',
      decimals: 0,
      table: 'dg',
      column: 'dg',
      plants,
      standardOf: (id) => byId.get(id)?.dgStat?.standard,
    }),
    staff: staffCards(plants),
    safety: [...safetyItems].map(([table, name]) =>
      sumCard({
        code: table,
        name,
        unit: 'Nos',
        decimals: 0,
        table,
        column: 'v',
        plants,
        standardOf: (id) => metaStandard(plantById.get(id), table),
        headline: 'avg',
        breach: 'below',
        kind: 'safety',
      }),
    ),
    expense: expenseCard(),
    chemicals: [...chems].map(([code, c]) =>
      sumCard({
        code,
        name: c.name,
        unit: c.unit,
        decimals: 0,
        table: `chemical:${code}`,
        column: 'consumed',
        plants,
        standardOf: (id) => byId.get(id)?.chemicals?.find((x) => x.code === code)?.standard,
        chemical: true,
      }),
    ),
    inlet: qualityCards('inlet', plants, stats),
    outlet: qualityCards('outlet', plants, stats),
  };
}

/** Faecal coliform: the client asked for this card to be hidden from the quality sections. */
export function isFcParam(q: { code: string; name: string }): boolean {
  const t = (s: string) => s.trim().toUpperCase();
  return /^(FC|FECAL|FAECAL)/.test(t(q.code)) || /^(FC|FECAL|FAECAL)\b/.test(t(q.name));
}

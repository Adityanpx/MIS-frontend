import type {
  CashBlock,
  ChemicalRow,
  Flag,
  LabKind,
  LabRow,
  MisReport,
  OnePeriod,
  ParamRow,
  PerKind,
  RegisterRow,
  SafetyRow,
  SnapshotPeriod,
  StaffRow,
  StandardKind,
  Triple,
} from '../engine-types';
import { perKindOf } from '../engine-ui';

/**
 * Combined MIS of several plants ("All plants" on the company MIS page), built from each plant's own MIS.
 *
 *  - Totals (sum parameters: Inflow, kWh, revenue, chemicals, cash) are ADDED across plants.
 *  - Levels (avg / snapshot parameters: pH, BOD, mg/L) are AVERAGED over the plants that report a value.
 *  - "Limit exceeded" counts are added (plant-days).
 *  - Staff and safety are added by category / item; registers are listed per plant.
 *  - Lab limits are shown only when every plant has the same limit; the status says how many plants exceeded.
 *
 * Rows are matched by parameter code (key parameters, chemicals, lab) or by name (staff, safety).
 */
export interface PlantMis {
  plantId: string;
  plantName: string;
  plantCode: string;
  mis: MisReport;
}

const PERIODS: OnePeriod[] = ['today', 'mtd', 'utd', 'range'];
const KINDS: StandardKind[] = ['bidding', 'actual'];

const nums = (xs: Array<number | null | undefined>) => xs.filter((x): x is number => typeof x === 'number');
const sumOrNull = (xs: Array<number | null | undefined>) => {
  const v = nums(xs);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};
const meanOrNull = (xs: Array<number | null | undefined>) => {
  const v = nums(xs);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

function flagFor(direction: string, variance: number | null): Flag {
  if (variance === null || variance === 0) return 'neutral';
  if (direction === 'lower_better') return variance > 0 ? 'bad' : 'ok';
  if (direction === 'higher_better') return variance < 0 ? 'bad' : 'ok';
  return 'neutral';
}

/** Rows of every plant grouped by a key, in first-seen order. */
function groupBy<T>(lists: T[][], key: (r: T) => string): T[][] {
  const m = new Map<string, T[]>();
  for (const list of lists) for (const r of list) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return [...m.values()];
}

function combineTriple(ts: Triple[], isSum: boolean, direction: string): Triple {
  const agg = isSum ? sumOrNull : meanOrNull;
  const std = agg(ts.map((t) => t.std));
  const act = agg(ts.map((t) => t.act));
  const v = std === null || act === null ? null : act - std;
  return { std, act, var: v, varFlag: flagFor(direction, v) };
}

function combinePerKind(ks: PerKind[], isSum: boolean, direction: string): PerKind {
  const tri = (p: OnePeriod) =>
    combineTriple(
      ks.map((k) => (p === 'range' ? (k.range ?? k.today) : k[p])),
      isSum,
      direction,
    );
  const today = tri('today');
  const mtd = tri('mtd');
  const utd = tri('utd');
  const range = tri('range');
  const avgAgg = isSum ? sumOrNull : meanOrNull;
  const avg = {
    today: avgAgg(ks.map((k) => k.avg?.today)),
    mtd: avgAgg(ks.map((k) => k.avg?.mtd)),
    utd: avgAgg(ks.map((k) => k.avg?.utd)),
    range: avgAgg(ks.map((k) => k.avg?.range)),
  };
  const sumN = (f: (k: PerKind) => number | undefined) => ks.reduce((a, k) => a + (f(k) ?? 0), 0);
  const exceed = {
    today: sumN((k) => k.exceed?.today),
    mtd: sumN((k) => k.exceed?.mtd),
    utd: sumN((k) => k.exceed?.utd),
    range: sumN((k) => k.exceed?.range),
  };
  const events = { mtd: sumN((k) => k.events.mtd), utd: sumN((k) => k.events.utd) };
  const line = (t: Triple) => ({ qty: t.var, pct: null, text: null, flag: t.varFlag });
  return {
    today,
    mtd,
    utd,
    range,
    avg,
    exceed,
    events: { ...events, flag: events.mtd + events.utd > 0 ? 'bad' : 'ok' },
    results: { today: line(today), mtd: line(mtd), utd: line(utd), range: line(range) },
  };
}

function combineParams<R extends ParamRow>(group: R[]): R {
  const first = group[0]!;
  const isSum = (first.aggregation ?? 'sum') === 'sum' || first.code === 'REVENUE';
  const standards = Object.fromEntries(
    KINDS.map((k) => [
      k,
      combinePerKind(
        group.map((r) => perKindOf(r, k)),
        isSum,
        first.direction,
      ),
    ]),
  ) as Record<StandardKind, PerKind>;
  return {
    ...first,
    standards,
    today: undefined,
    mtd: undefined,
    utd: undefined,
    avgPerDay: { mtd: standards[first.primaryKind ?? 'actual'].avg?.mtd ?? null, utd: null },
  };
}

function combineChemicals(group: ChemicalRow[]): ChemicalRow {
  const base = combineParams(group);
  return {
    ...base,
    received: sumOrNull(group.map((r) => r.received)),
    balance: sumOrNull(group.map((r) => r.balance)),
    balanceFlag: group.some((r) => r.balanceFlag === 'bad') ? 'bad' : 'ok',
  };
}

function combineLab(group: LabRow[]): LabRow {
  const first = group[0]!;
  const values = Object.fromEntries(
    PERIODS.map((p) => [
      p,
      meanOrNull(
        group.map(
          (r) => r.values?.[p] ?? (p === 'today' ? r.act : p === 'mtd' ? r.avg.mtd : p === 'utd' ? r.avg.utd : null),
        ),
      ),
    ]),
  ) as Record<OnePeriod, number | null>;
  const kind = (k: StandardKind): LabKind => {
    const ks = group.map((r) => r.standards?.[k]).filter((x): x is LabKind => !!x);
    const same = (f: (x: LabKind) => number | null) => ks.every((x) => f(x) === f(ks[0]!));
    const varies = ks.length > 0 && !(same((x) => x.min) && same((x) => x.max));
    return {
      min: varies ? null : (ks[0]?.min ?? first.min),
      max: varies ? null : (ks[0]?.max ?? first.max),
      varies,
      results: Object.fromEntries(
        PERIODS.map((p) => {
          const reporting = ks.filter((x) => x.results[p].result !== null);
          const exceeded = reporting.filter((x) => x.results[p].result === 'EXCEEDED LIMIT').length;
          return [
            p,
            {
              result: reporting.length === 0 ? null : exceeded > 0 ? 'EXCEEDED LIMIT' : 'WITHIN LIMIT',
              flag: reporting.length === 0 ? 'neutral' : exceeded > 0 ? 'bad' : 'ok',
              plantsExceeded: exceeded,
              plantsReporting: reporting.length,
            },
          ];
        }),
      ) as LabKind['results'],
      events: Object.fromEntries(
        PERIODS.map((p) => [p, ks.reduce((a, x) => a + (x.events[p] ?? 0), 0)]),
      ) as LabKind['events'],
    };
  };
  const events = {
    mtd: group.reduce((a, r) => a + r.events.mtd, 0),
    utd: group.reduce((a, r) => a + r.events.utd, 0),
  };
  return {
    ...first,
    act: values.today,
    avg: { mtd: values.mtd, utd: values.utd },
    events: { ...events, flag: events.mtd + events.utd > 0 ? 'bad' : 'ok' },
    values,
    standards: { bidding: kind('bidding'), actual: kind('actual') },
  };
}

function combineSnapshot<R extends StaffRow | SafetyRow>(
  parts: Array<SnapshotPeriod<R> | undefined>,
  key: (r: R) => string,
  numeric: Array<keyof R & string>,
  flagKey: keyof R & string,
  flagFrom: keyof R & string,
): SnapshotPeriod<R> {
  const present = parts.filter((p): p is SnapshotPeriod<R> => !!p);
  const rows = groupBy(
    present.map((p) => p.rows),
    key,
  ).map((g) => {
    const out = { ...g[0]! } as Record<string, unknown>;
    for (const k of numeric) out[k] = sumOrNull(g.map((r) => r[k] as number | null));
    const v = out[flagFrom] as number | null;
    out[flagKey] = v !== null && v > 0 ? 'bad' : 'ok';
    return out as R;
  });
  const total = Object.fromEntries(numeric.map((k) => [k, rows.reduce((a, r) => a + (Number(r[k]) || 0), 0)]));
  return {
    rows,
    total,
    dataDays: Math.max(0, ...present.map((p) => p.dataDays)),
    averaged: present.some((p) => p.averaged),
  };
}

const snapshotOf = <R>(
  block: { rows: R[]; total: Record<string, number>; periods?: Record<OnePeriod, SnapshotPeriod<R>> },
  p: OnePeriod,
): SnapshotPeriod<R> => block.periods?.[p] ?? { rows: block.rows, total: block.total, dataDays: 1, averaged: false };

export function combineMis(plants: PlantMis[], label: string): MisReport {
  const all = plants.map((p) => p.mis);
  const first = all[0]!;
  const tabs = (m: MisReport) => m.tabs;
  const keyOf = (m: MisReport) => tabs(m)?.key ?? m.keyParameters;
  const chemOf = (m: MisReport) => tabs(m)?.chemicals ?? m.chemicals;
  const labOf = (m: MisReport) => tabs(m)?.compliance.lab ?? m.lab;
  const regOf = (m: MisReport) => tabs(m)?.compliance.registers ?? m.registers;
  const cashOf = (m: MisReport): CashBlock => tabs(m)?.administrative.cash ?? m.cash;

  const keyParameters = groupBy(all.map(keyOf), (r) => r.code).map(combineParams);
  // revenue always last, like a single plant's MIS
  keyParameters.sort((a, b) => Number(a.code === 'REVENUE') - Number(b.code === 'REVENUE'));
  const chemicals = groupBy(all.map(chemOf), (r) => r.code).map(combineChemicals);
  const lab = {
    inlet: groupBy(
      all.map((m) => labOf(m).inlet),
      (r) => r.code,
    ).map(combineLab),
    outlet: groupBy(
      all.map((m) => labOf(m).outlet),
      (r) => r.code,
    ).map(combineLab),
  };
  const tagged = (rows: RegisterRow[], p: PlantMis) =>
    rows.map((r) => ({ ...r, label: `${p.plantName} · ${r.label}` }));
  const registers = {
    bankGuarantees: plants.flatMap((p) => tagged(regOf(p.mis).bankGuarantees, p)),
    insurance: plants.flatMap((p) => tagged(regOf(p.mis).insurance, p)),
  };
  const cashes = all.map(cashOf);
  const cash: CashBlock = {
    today: sumOrNull(cashes.map((c) => c.today)),
    mtd: cashes.reduce((a, c) => a + c.mtd, 0),
    utd: cashes.reduce((a, c) => a + c.utd, 0),
    received: sumOrNull(cashes.map((c) => c.received)),
    inHand: sumOrNull(cashes.map((c) => c.inHand)),
    description: null,
    alertLimit: null,
    periods: Object.fromEntries(
      PERIODS.map((p) => [
        p,
        {
          spent: sumOrNull(
            cashes.map((c) => c.periods?.[p]?.spent ?? (p === 'today' ? c.today : p === 'range' ? null : c[p])),
          ),
          received: sumOrNull(cashes.map((c) => c.periods?.[p]?.received ?? (p === 'today' ? c.received : null))),
        },
      ]),
    ) as CashBlock['periods'],
  };
  const staffPeriods = Object.fromEntries(
    PERIODS.map((p) => [
      p,
      combineSnapshot<StaffRow>(
        all.map((m) => snapshotOf(m.staff, p)),
        (r) => r.category,
        ['contract', 'vacant', 'present', 'leave', 'absent'],
        'absentFlag',
        'absent',
      ),
    ]),
  ) as Record<OnePeriod, SnapshotPeriod<StaffRow>>;
  const safetyPeriods = Object.fromEntries(
    PERIODS.map((p) => [
      p,
      combineSnapshot<SafetyRow>(
        all.map((m) => snapshotOf(m.safety, p)),
        (r) => r.item,
        ['required', 'actual', 'deficit'],
        'deficitFlag',
        'deficit',
      ),
    ]),
  ) as Record<OnePeriod, SnapshotPeriod<SafetyRow>>;

  const h = first.header;
  return {
    header: {
      ...h,
      plantName: label,
      logsheet: null,
      mtdDataDays: Math.max(...all.map((m) => m.header.mtdDataDays)),
      utdDataDays: Math.max(...all.map((m) => m.header.utdDataDays)),
      utdDays: Math.max(...all.map((m) => m.header.utdDays)),
      misStart: all.map((m) => m.header.misStart).sort()[0] ?? h.misStart,
    },
    keyParameters,
    chemicals,
    lab,
    registers,
    cash,
    staff: { rows: staffPeriods.today.rows, total: staffPeriods.today.total, periods: staffPeriods },
    safety: { rows: safetyPeriods.today.rows, total: safetyPeriods.today.total, periods: safetyPeriods },
    revenueDay: null,
    meta: {
      generatedAt:
        all
          .map((m) => m.meta.generatedAt)
          .sort()
          .at(-1) ?? first.meta.generatedAt,
    },
    versions: first.versions,
  };
}

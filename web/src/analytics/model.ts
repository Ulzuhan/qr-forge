// All calendar arithmetic is in UTC. The API, not the device clock, sets today.
export const MS = 86_400_000;
export const iso = (d: number) => new Date(d * MS).toISOString().slice(0, 10);
export function parseISO(s: string | null) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  const d = Math.floor(Date.parse(s + "T00:00:00Z") / MS);
  return Number.isFinite(d) && iso(d) === s ? d : NaN;
}
export type Range = { from: number; to: number };
export const size = ({ from, to }: Range) => to - from + 1;
export const recent = (n: number, end: number): Range => ({ from: end - n + 1, to: end });
export const previous = (r: Range) => recent(size(r), r.from - 1);
export function validRange(r: Range, data: Catalog) {
  return (
    Number.isInteger(r.from) &&
    Number.isInteger(r.to) &&
    r.from >= data.cutoffDay - 365 &&
    r.to <= data.today &&
    size(r) >= 1 &&
    size(r) <= 365
  );
}

export const dimensions = ["countries", "devices", "browsers"] as const;
export type Axis = (typeof dimensions)[number];
type Distribution = Record<Axis, Record<string, number> | null>;
export type Series = {
  id: string;
  title: string;
  campaign: string;
  type: "dynamic" | "static";
  createdDay: number;
  daily?: Record<number, number>;
  previous: Distribution;
  current: Distribution;
};
export type Snapshot = Range & {
  today: number;
  owner: string;
  cutoffDay: number;
  partialCutoff: boolean;
  retentionDays: number;
  codes: Series[];
};

export type Group = `g:${string}`;
type QR = `q:${string}`;
export type Code = { id: QR; group: Group; kind: Series["type"]; raw: Series };
export const isGroup = (id: string): id is Group => id.startsWith("g:");
export const isCode = (id: string): id is QR => id.startsWith("q:");
export type Status =
  "observed" | "outside" | "gap" | "untracked" | "partial" | "missing" | "notCreated";
export type Sample = { day: number; value: number | null; status: Status };
export type Totals = { total: number | null; observed: number; count: number; status: Status };
export type Report = Totals & {
  id: string;
  range: Range;
  points: Sample[];
  dynamic: number;
  active: number;
  activeDays: number;
  codes: number;
  peak: Sample | undefined;
  average: number | null;
  parts: Record<Axis, number[]>;
};
export type Pair = { now: Report; past: Report };
export function change(a: Totals, b: Totals) {
  if (a.status !== "observed" || b.status !== "observed") return null;
  return percent(a.total, b.total);
}
export function percent(a: number | null, b: number | null) {
  if (a === null || b === null) return null;
  return b === 0 ? (a === 0 ? 0 : ("new" as const)) : (100 * (a - b)) / b;
}
export type Panel = "summary" | "list" | "compare";
export type Scope = {
  id: string;
  compared: string | null;
  range: Range;
  past: boolean;
  panel: Panel;
  axis: Axis;
  daily: boolean;
};

// A catalog belongs to one owner and one pair of date ranges. No report state
// or per-account cache is shared between requests, sessions or tabs.
export function buildCatalog(data: Snapshot) {
  const { today, cutoffDay, partialCutoff, retentionDays } = data;
  const range = { from: data.from, to: data.to };
  const codes = data.codes.map((raw): Code => ({
    id: `q:${raw.id}`,
    group: `g:${raw.campaign}`,
    kind: raw.type,
    raw,
  }));
  const lookup = new Map(codes.map((q) => [q.id, q] as [string, Code]));
  const groups = new Map<Group, Code[]>();
  const recorded = new Set<number>();
  const known = {
    countries: new Set<string>(),
    devices: new Set<string>(),
    browsers: new Set<string>(),
  };
  for (const q of codes) {
    if (!groups.has(q.group)) groups.set(q.group, []);
    groups.get(q.group)!.push(q);
    if (q.kind === "static") continue;
    for (const [day, n] of Object.entries(q.raw.daily ?? {})) if (n > 0) recorded.add(Number(day));
    for (const axis of dimensions) {
      for (const dist of [q.raw.current, q.raw.previous]) {
        for (const key of Object.keys(dist[axis] ?? {})) known[axis].add(key || "unknown");
      }
    }
  }
  const campaigns = Array.from(groups.keys(), (id) => ({ id, name: id.slice(2) }));
  const marks = new Map(campaigns.map(({ id }, i) => [id, i]));
  const members = (id: string): Code[] =>
    id === "all"
      ? codes
      : isGroup(id)
        ? (groups.get(id) ?? [])
        : lookup.has(id)
          ? [lookup.get(id)!]
          : [];
  const code = (id: string) => lookup.get(id)!;
  const exists = (id: string | null): id is string =>
    !!id && (id === "all" || lookup.has(id) || (isGroup(id) && groups.has(id)));
  const tracked = (id: string) => members(id).some((q) => q.kind === "dynamic");
  const trackedGroups = campaigns.filter((g) => tracked(g.id));
  const dynamic = codes.filter((q) => q.kind === "dynamic");
  const axes = {
    countries: Array.from(known.countries).sort(),
    devices: Array.from(known.devices).sort(),
    browsers: Array.from(known.browsers).sort(),
  };

  const makeReport = (
    id: string,
    r: Range,
    part: "current" | "previous",
    selected = members(id),
  ): Report => {
    const measurable = selected.filter((q) => q.kind === "dynamic");
    const days = new Map<number, number>();
    let created = Infinity,
      active = 0;
    const parts: Record<Axis, number[]> = { countries: [], devices: [], browsers: [] };
    for (const k of dimensions) parts[k] = axes[k].map(() => 0);
    for (const { raw } of measurable) {
      created = Math.min(created, raw.createdDay);
      let seen = false;
      for (const [date, count] of Object.entries(raw.daily ?? {})) {
        const day = Number(date);
        if (day < r.from || day > r.to || count <= 0) continue;
        days.set(day, (days.get(day) ?? 0) + count);
        seen = true;
      }
      if (seen) active++;
      for (const k of dimensions) {
        const axis = raw[part][k];
        if (axis)
          axes[k].forEach((key, i) => {
            parts[k][i] += axis[key === "unknown" ? "" : key] ?? 0;
          });
      }
    }
    // Historic rows are an event log, without a service-uptime ledger. Never
    // synthesize a zero on silent account days or before a QR existed.
    const sample = (day: number): Sample => {
      if (!measurable.length) return { day, value: null, status: "untracked" };
      if (day < cutoffDay) return { day, value: null, status: "outside" };
      const value = days.get(day) ?? 0;
      if (!value && day < created) return { day, value: null, status: "notCreated" };
      if (!recorded.has(day)) return { day, value: null, status: "gap" };
      return {
        day,
        value,
        status: day === today || (day === cutoffDay && partialCutoff) ? "partial" : "observed",
      };
    };
    let total = 0,
      observed = 0,
      activeDays = 0,
      partial = false,
      peak: Sample | undefined;
    const count = size(r);
    for (let d = r.from; d <= r.to; d++) {
      const p = sample(d);
      if (p.value === null) continue;
      if (p.status === "partial") partial = true;
      observed++;
      total += p.value;
      if (p.value > 0) {
        activeDays++;
        if (!peak || p.value > peak.value!) peak = p;
      }
    }
    // Large accounts may rank thousands of QR codes. Materialize chart points
    // only for visible rows, the selected chart and the daily CSV.
    let points: Sample[] | undefined;
    return {
      id,
      range: r,
      active,
      activeDays,
      peak,
      observed,
      count,
      parts,
      codes: selected.length,
      dynamic: measurable.length,
      get points() {
        return (points ??= Array.from({ length: count }, (_, i) => sample(r.from + i)));
      },
      average: observed ? total / observed : null,
      total: observed ? total : null,
      status: !measurable.length
        ? "untracked"
        : !observed
          ? "missing"
          : partial || observed !== count
            ? "partial"
            : "observed",
    };
  };
  const cache = new Map<string, Pair>();
  const pair = (id: string) => {
    if (!exists(id)) throw Error("Unknown report scope");
    let value = cache.get(id);
    if (!value) {
      value = {
        now: makeReport(id, range, "current"),
        past: makeReport(id, previous(range), "previous"),
      };
      cache.set(id, value);
    }
    return value;
  };
  const selectionReport = (ids: string[], past: boolean) =>
    makeReport(
      "selected",
      past ? previous(range) : range,
      past ? "previous" : "current",
      ids.map(code),
    );
  return {
    selectionReport,
    owner: data.owner,
    range,
    cutoffDay,
    today,
    partialCutoff,
    retentionDays,
    codes,
    code,
    campaigns,
    marks,
    members,
    tracked,
    trackedGroups,
    dynamic,
    axes,
    pair,
    exists,
  };
}
export type Catalog = ReturnType<typeof buildCatalog>;

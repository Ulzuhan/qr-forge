import { isCode, isGroup, iso, size } from "./model";
import type { Axis, Pair, Scope, Status, Report } from "./model";
import type { Format } from "./i18n";
export type Kind = "comparison" | "daily" | "byCampaign" | "byQr" | Axis;
export type Selection = { state: Scope; top: Pair[]; ranked: Pair[]; f: Format };
export type Options = { kind: Kind; previous: boolean; sep: "," | ";" };
export type Entry = {
  type: "dailyRow" | "sum";
  name: string;
  campaign: string;
  id: string;
  category: string;
  when: string;
  from: string;
  to: string;
  date: string;
  scans: number | null;
  status: Status;
  observed: number | null;
  days: number | null;
  other?: { status: Status; observed: number; scans: number | null; difference: number | null };
};
export function defaultKind(s: Scope): Kind {
  return s.panel === "list"
    ? "byQr"
    : s.compared
      ? "comparison"
      : s.daily || isCode(s.id)
        ? "daily"
        : isGroup(s.id)
          ? "byQr"
          : "byCampaign";
}
export function kinds(s: Scope): Kind[] {
  if (s.panel === "list") return ["byQr", "daily"];
  const out: Kind[] = s.compared ? ["comparison", "daily"] : ["daily"];
  if (s.id === "all" || isGroup(s.id)) out.push("byQr");
  if (s.id === "all") out.push("byCampaign");
  out.push("countries", "devices", "browsers");
  return out;
}
const categoryKey = { countries: "country", browsers: "browser", devices: "device" } as const;
export function* createRows(sel: Selection, opts: Options): Generator<Entry> {
  const { state: s, top, ranked, f } = sel;
  const { kind } = opts;
  const { code, axes, codes, pair, selectionReport } = f.catalog;
  const label = (id: string) =>
    isGroup(id) ? f.title(id) : isCode(id) ? f.title(code(id).group) : "";
  function base(r: Report, prev: boolean): Entry {
    return {
      type: "dailyRow",
      id: r.id,
      name: r.id === "selected" ? f.t("source") : f.title(r.id),
      campaign: label(r.id),
      category: "",
      when: f.t(prev ? "prev" : "current"),
      from: iso(r.range.from),
      to: iso(r.range.to),
      date: "",
      scans: r.total,
      status: r.status,
      observed: r.dynamic ? r.observed : null,
      days: r.dynamic ? r.count : null,
    };
  }
  const getRows = (p: Pair, isPrevious: boolean) => (isPrevious ? p.past : p.now);
  const series = s.panel === "list" ? ranked : top;
  // The overview ranks campaigns, but its per-QR export must list the actual codes.
  const allCodes =
    kind === "byQr" && s.panel === "summary" && s.id === "all"
      ? codes.map((q) => pair(q.id))
      : null;
  const childRows = (p: Pair) => {
    if (allCodes) return allCodes;
    if (kind === "byCampaign") return ranked;
    if (!s.compared) return ranked;
    return ranked.filter((q) => code(q.now.id).group === p.now.id);
  };
  for (const prev of opts.previous ? [false, true] : [false]) {
    if (kind === "comparison") {
      if (!s.compared || top.length !== 2) throw Error("Choose two tracked series first");
      const [a, b] = top.map((p) => getRows(p, prev));
      const row = base(a, prev);
      for (const [i, pt] of a.points.entries()) {
        const other = b.points[i],
          v = other.value;
        yield {
          ...row,
          date: iso(pt.day),
          scans: pt.value,
          status: pt.status,
          observed: Number(pt.value !== null),
          days: 1,
          other: {
            status: other.status,
            observed: Number(v !== null),
            scans: v,
            difference:
              pt.status === "observed" && other.status === "observed" ? pt.value! - v! : null,
          },
        };
      }
      yield {
        ...row,
        type: "sum",
        other: {
          scans: b.total,
          status: b.status,
          observed: b.observed,
          difference:
            a.status === "observed" && b.status === "observed" ? a.total! - b.total! : null,
        },
      };
      continue;
    }
    if (s.panel === "list" && kind === "byQr") {
      for (const r of ranked) yield base(getRows(r, prev), prev);
      if (ranked.length) {
        const r = selectionReport(
          ranked.map((p) => p.now.id),
          prev,
        );
        yield { ...base(r, prev), type: "sum", name: f.t("source") };
      }
      continue;
    }
    for (const group of series) {
      const r = getRows(group, prev);
      const row = base(r, prev);
      if (kind === "daily") {
        for (const pt of r.points)
          yield {
            ...row,
            date: iso(pt.day),
            scans: pt.value,
            status: pt.status,
            observed: r.dynamic ? Number(pt.value !== null) : null,
            days: r.dynamic ? 1 : null,
          };
      } else if (kind === "byCampaign" || kind === "byQr") {
        for (const child of childRows(group)) yield base(getRows(child, prev), prev);
      } else if (r.total !== null) {
        const names = axes[kind];
        for (const { i, n } of r.parts[kind].map((n, i) => ({ i, n })).sort((a, b) => b.n - a.n)) {
          if (n > 0) yield { ...row, category: f.category(names[i]), scans: n };
        }
      }
      yield { ...row, type: "sum" };
    }
  }
}
type Cell = string | number | null;
export function csvCell(cell: Cell): string {
  if (cell === null) return "";
  if (typeof cell === "number") return String(cell);
  // Quote every textual cell. Defuse formula prefixes even after leading whitespace.
  const clean = cell.replaceAll(String.fromCharCode(0), "");
  const value = /^\s*[=+@＝＋＠－-]|^[\t\r\n]/u.test(clean) ? "'" + clean : clean;
  return '"' + value.replaceAll('"', '""') + '"';
}

// Previewing a list of 1,000 codes × 365 days × 2 periods must not build
// 730,000 rows (or a second copy of the file) just to display three examples.
export function preview(sel: Selection, opts: Options) {
  const dailyList = opts.kind === "daily" && sel.state.panel === "list";
  const slice = dailyList ? { ...sel, ranked: sel.ranked.slice(0, 3) } : sel;
  const rows = Array.from(createRows(slice, opts));
  const count = dailyList
    ? sel.ranked.length * (size(sel.state.range) + 1) * (opts.previous ? 2 : 1)
    : rows.length;
  return { rows, count };
}

export function* csvLines(sel: Selection, opts: Options): Generator<string> {
  const { f } = sel;
  const { t, catalog } = f;
  const axis = opts.kind in categoryKey ? (opts.kind as Axis) : null;
  const compare = opts.kind === "comparison";
  const descriptor = (id: string) =>
    f.title(id) +
    (isCode(id) ? " · " + catalog.code(id).raw.id + " · " + f.title(catalog.code(id).group) : "");
  const descriptions = compare ? sel.top.map((p) => descriptor(p.now.id)) : [];
  const values = compare
    ? [t("dayNow"), ...descriptions, t("readDiff")]
    : [
        ...(opts.kind === "daily" ? [t("dayNow")] : []),
        t("source"),
        t("identifier"),
        t("currentCampaign"),
        ...(axis ? [t(categoryKey[axis])] : []),
        t("scan"),
      ];
  const status = (label: string) => [t("state") + label, t("recordedDays") + label];
  const columns = (r: Entry) =>
    r.other
      ? [r.date, r.scans, r.other.scans, r.other.difference]
      : [
          ...(opts.kind === "daily" ? [r.date] : []),
          r.name,
          isCode(r.id) ? catalog.code(r.id).raw.id : "",
          r.campaign,
          ...(axis ? [r.category] : []),
          r.scans,
        ];
  const line = (fields: Cell[]) => fields.map(csvCell).join(opts.sep) + "\r\n";
  const state = (s: Status, daily: boolean) => t(s === "partial" && daily ? "dayPartial" : s);
  yield (
    "\ufeff" +
    line([
      t("rowType"),
      t("period"),
      t("from") + " UTC",
      t("to") + " UTC",
      ...values,
      ...(compare ? descriptions.flatMap((label) => status(" · " + label)) : status("")),
      t("periodDays"),
      t("retentionDays"),
    ])
  );
  for (const r of createRows(sel, opts)) {
    yield line([
      t(r.type),
      r.when,
      r.from,
      r.to,
      ...columns(r),
      state(r.status, !!r.date),
      r.observed,
      ...(r.other ? [state(r.other.status, !!r.date), r.other.observed] : []),
      r.days,
      catalog.retentionDays,
    ]);
  }
}

// Yield to the browser between chunks. Closing the dialog cancels large files.
export async function csvFile(sel: Selection, opts: Options, signal: AbortSignal) {
  const { f, state: s } = sel;
  const chunks: Blob[] = [];
  let chunk: string[] = [];
  let start = performance.now();
  for (const line of csvLines(sel, opts)) {
    chunk.push(line);
    if (chunk.length === 1024) {
      chunks.push(new Blob(chunk));
      chunk = [];
      if (performance.now() - start > 32) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        signal.throwIfAborted();
        start = performance.now();
      }
    }
  }
  if (chunk.length) chunks.push(new Blob(chunk));
  signal.throwIfAborted();
  return {
    data: new Blob(chunks, { type: "text/csv;charset=utf-8;" }),
    filename:
      ["qr-forge", f.lang, opts.kind, iso(s.range.from), iso(s.range.to)].join("-") + ".csv",
  };
}

export function download(file: { data: Blob; filename: string }) {
  const owner = window.frameElement?.ownerDocument ?? document;
  const a = owner.createElement("a");
  a.href = URL.createObjectURL(file.data);
  a.download = file.filename;
  owner.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

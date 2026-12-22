import { describe, expect, it } from "vitest";
import {
  buildCatalog,
  change,
  dimensions,
  iso,
  parseISO,
  previous,
  validRange,
  type Series,
  type Snapshot,
} from "./model";
import { noFilter, parseFilter, queryFor, scopeFor, locationFor } from "./navigation";
import {
  createRows,
  csvCell,
  csvFile,
  csvLines,
  preview,
  type Options,
  type Selection,
} from "./export";
import { fmt, langs } from "./i18n";

function distribution(n: number) {
  return {
    countries: n ? { ES: n } : null,
    devices: n ? { "": n } : null,
    browsers: n ? { Safari: n } : null,
  };
}
function qr(id: string, campaign: string, daily: Record<number, number>, createdDay = 70): Series {
  const sum = (cur: boolean) =>
    Object.entries(daily).reduce((v, [d, n]) => (+d >= 97 === cur ? v + n : v), 0);
  return {
    id,
    title: "Same name",
    campaign,
    type: "dynamic",
    createdDay,
    daily,
    current: distribution(sum(true)),
    previous: distribution(sum(false)),
  };
}
function fixture(): Snapshot {
  return {
    owner: "one",
    today: 100,
    from: 97,
    to: 99,
    cutoffDay: 80,
    retentionDays: 20,
    partialCutoff: true,
    codes: [
      qr("all", "all", { 94: 1, 95: 2, 96: 3, 97: 4, 98: 2, 99: 3 }),
      qr("new", "all", { 99: 2 }, 99),
      qr("zero", "", {}),
      { ...qr("paper", "static", {}), type: "static" },
    ],
  };
}
function selection(view: string, snapshot = fixture()): Selection {
  const d = buildCatalog(snapshot);
  const state = scopeFor(new URLSearchParams(view), d);
  const { id, compared, panel } = state;
  const ids =
    panel === "list"
      ? d.codes.map((q) => q.id)
      : id === "all"
        ? d.campaigns.map((g) => g.id)
        : [id, ...(compared ? [compared] : [])].flatMap((k) => d.members(k).map((q) => q.id));
  return {
    state,
    top: [id, ...(compared ? [compared] : [])].map(d.pair),
    ranked: ids.map(d.pair),
    f: fmt("es", d),
  };
}
const options: Options = { kind: "byQr", previous: false, sep: ";" };
describe("UTC analytics", () => {
  it("never uses locale time for ISO parsing and inclusive ranges", () => {
    expect(iso(parseISO("2028-02-29"))).toBe("2028-02-29");
    expect(parseISO("2027-02-29")).toBeNaN();
    expect(parseISO("2027-06-10T00:00Z")).toBeNaN();
    const c = buildCatalog(fixture());
    expect(previous(c.range)).toEqual({ from: 94, to: 96 });
    expect(validRange({ from: -264, to: 100 }, c)).toBe(true);
    expect(validRange({ from: -265, to: 100 }, c)).toBe(false);
    expect(validRange({ from: 100, to: 101 }, c)).toBe(false);
  });
  it("distinguishes slugs, same-named campaigns, zeros, static codes and dates before creation", () => {
    const d = buildCatalog(fixture());
    const r = d.pair("all").now;
    expect([r.codes, r.dynamic, r.active, r.total, r.average, r.activeDays]).toEqual([
      4,
      3,
      2,
      11,
      11 / 3,
      3,
    ]);
    expect(r.peak).toMatchObject({ day: 99, value: 5 });
    expect(d.pair("g:all").now.total).toBe(11);
    expect(d.pair("q:all").now.total).toBe(9);
    expect(d.pair("q:new").now.points.map((p) => p.status)).toEqual([
      "notCreated",
      "notCreated",
      "observed",
    ]);
    expect(d.pair("g:").now.total).toBe(0);
    expect(d.pair("g:static").now).toMatchObject({ status: "untracked", total: null, dynamic: 0 });
    expect(d.pair("q:paper").past.total).toBeNull();
    expect(change(r, d.pair("all").past)).toBeCloseTo(83.33333);
    expect(change(r, d.pair("q:zero").past)).toBe("new");
    expect(change(d.pair("q:new").now, d.pair("q:new").past)).toBeNull();
    for (const k of dimensions) expect(r.parts[k].reduce((a, b) => a + b, 0)).toBe(r.total);
  });
  it("marks silent, expired and partial days without imputing visits or percentage changes", () => {
    const v = fixture();
    v.codes = [qr("a", "A", { 97: 1, 99: 5 })];
    const now = buildCatalog(v).pair("all").now;
    expect(now).toMatchObject({ total: 6, status: "partial", average: 3, observed: 2 });
    expect(now.points[1]).toMatchObject({ value: null, status: "gap" });
    const r = buildCatalog({ ...v, cutoffDay: 97, today: 99 }).pair("all");
    expect(r.now.points.map((x) => x.status)).toEqual(["partial", "gap", "partial"]);
    expect(r.past.points.map((x) => x.status)).toEqual(["outside", "outside", "outside"]);
    expect(change(r.now, r.now)).toBeNull();
    expect(r.past.total).toBeNull();
    expect(buildCatalog({ ...v, codes: [] }).pair("all").now.total).toBeNull();
  });
  it("uses current membership in both windows, with no cross-snapshot cache", () => {
    const v = fixture(),
      old = buildCatalog(v);
    const changed = buildCatalog({
      ...v,
      codes: v.codes.map((c) => (c.id === "all" ? { ...c, campaign: "B" } : c)),
    });
    expect(changed.pair("g:B").past.total).toBe(6);
    expect(changed.pair("g:all").now.total).toBe(2);
    expect(changed.pair("all").now.total).toBe(old.pair("all").now.total);
    expect(old.exists("g:B")).toBe(false);
  });
  it("keeps identical QR titles distinguishable without changing the CSV field", () => {
    const d = buildCatalog(fixture());
    for (const lang of langs) {
      const f = fmt(lang, d);
      expect(f.label("q:all")).toBe("Same name · all");
      expect(f.label("q:new")).toBe("Same name · new");
      expect(f.title("q:all")).toBe("Same name");
      expect(f.label("g:all")).toBe("all");
    }
    expect(parseFilter(new URLSearchParams("page=2"), d).page).toBe(1);
    for (const input of ["-1", "1.9", "9e20", "NaN"]) {
      expect(parseFilter(new URLSearchParams("page=" + input), d).page).toBe(0);
    }
  });
  it("validates links and keeps filter text and campaigns in the fragment", () => {
    const d = buildCatalog(fixture());
    const args = new URLSearchParams({
      panel: "list",
      q: "Private / & #",
      page: "3",
      campaign: "g:all",
      kind: "tracked",
    });
    const s = scopeFor(args, d),
      filter = parseFilter(args, d);
    const url = new URL(locationFor(s, filter, d.today), "http://localhost");
    expect(url.search).not.toMatch(/Private|campaign/);
    expect(queryFor(url.searchParams)).toBe("from=" + iso(97) + "&to=" + iso(99));
    expect(parseFilter(new URLSearchParams(url.hash.slice(1)), d)).toEqual({
      ...noFilter,
      campaign: "g:all",
      kind: "tracked",
      query: "Private / & #",
      page: 2,
    });
    for (const vs of ["all", "q:all", "g:all", "q:missing", "q:paper"]) {
      expect(scopeFor(new URLSearchParams({ focus: "q:all", vs }), d).compared).toBeNull();
    }
  });
});

describe("CSV reports", () => {
  it("exports actual QR IDs, escaped text, UTC intervals and no untracked totals", async () => {
    const v = fixture();
    v.codes[0].title = ' =HYPERLINK("abc");\nà';
    const sel = selection("", v);
    const opts = { ...options, previous: true };
    const rows = [...createRows(sel, opts)];
    expect(rows).toHaveLength(10);
    expect(rows.map((r) => r.scans)).toEqual([9, 2, 0, null, 11, 6, null, 0, null, 6]);
    const file = await csvFile(sel, opts, new AbortController().signal);
    const data = [...csvLines(sel, opts)].join("");
    expect(data).toContain('"\u0027 =HYPERLINK(""abc"");\nà";"all";"all"');
    expect(data).toContain('"ID del QR"');
    expect(data).not.toContain("q:paper");
    expect([...new Uint8Array((await file.data.arrayBuffer()).slice(0, 3))]).toEqual([
      239, 187, 191,
    ]);
    expect(await file.data.text()).toBe(data.slice(1));
    for (const bad of ["+1", " @a", "\t12", "\x00=3", "-cmd", "＝1"])
      expect(csvCell(bad).startsWith('"\u0027')).toBe(true);
    expect(csvCell(-1)).toBe("-1");
  });
  it("keeps independent coverage for two QR codes created on different days", () => {
    const sel = selection("focus=q:all&vs=q:new");
    const opts = { ...options, kind: "comparison" as const };
    const rows = Array.from(createRows(sel, opts));
    expect(rows.map((r) => r.other?.difference)).toEqual([null, null, 1, null]);
    expect(rows[0].other).toMatchObject({ scans: null, observed: 0, status: "notCreated" });
    expect(rows[3].other).toMatchObject({ scans: 2, observed: 1, status: "partial" });
    expect(rows[3].observed).toBe(3);
    expect([...csvLines(sel, opts)][0]).toContain("Same name · new · all");
  });
  it("includes all filtered results and computes totals from the selection rather than its first item", () => {
    const sel = selection("panel=list");
    sel.ranked = sel.ranked
      .filter((r) => ["q:paper", "q:new", "q:zero"].includes(r.now.id))
      .reverse();
    const rows = [...createRows(sel, options)];
    expect(rows.map((r) => r.scans)).toEqual([null, 0, 2, 2]);
    expect(rows[3]).toMatchObject({ type: "sum", status: "observed", observed: 3, days: 3 });
    expect([...csvLines(sel, options)].join("")).not.toContain('"all";"all"');
    sel.ranked = sel.ranked.slice(0, 1);
    expect([...createRows(sel, options)].at(-1)).toMatchObject({
      scans: null,
      status: "untracked",
    });
  });
  it("previews only the first examples even for a large list and cancels abandoned exports", async () => {
    const sel = selection("panel=list");
    sel.ranked = Array.from({ length: 1000 }, (_, i) => sel.ranked[i % 4]);
    const opts = { ...options, kind: "daily" as const, previous: true };
    const sample = preview(sel, opts);
    expect(sample.count).toBe(8000);
    expect(sample.rows.length).toBe(24);
    const c = new AbortController();
    c.abort();
    await expect(csvFile(sel, opts, c.signal)).rejects.toThrow();
  });
  it.each(langs)("reconciles both periods and all dimensions in %s", (lang) => {
    const sel = selection("focus=g:all&vs=g:");
    sel.f = fmt(lang, sel.f.catalog);
    expect(sel.f.t("historyText")).toContain("20");
    expect(sel.f.title("g:")).toBe(sel.f.t("unassigned"));
    for (const kind of [...dimensions, "byQr", "daily", "comparison"] as const) {
      const opts = { ...options, kind, previous: true };
      const rows = [...createRows(sel, opts)];
      expect(rows.filter((r) => r.type === "sum").map((r) => r.scans)).toEqual(
        kind === "comparison" ? [11, 6] : [11, 0, 6, 0],
      );
      expect([...csvLines(sel, opts)].join("")).not.toMatch(/undefined|NaN|Infinity|http:|data:|@/);
    }
  });
});

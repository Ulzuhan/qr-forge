import {
  type Catalog,
  type Scope,
  type Range,
  type Axis,
  dimensions,
  isGroup,
  iso,
  size,
} from "./model";
export type Order = "name" | "scan" | "variation";
export type Filter = {
  page: number;
  order: Order;
  asc: boolean;
  query: string;
  kind: "allCodes" | "tracked" | "static" | "quiet";
  campaign: string;
};
export const noFilter: Filter = {
  page: 0,
  order: "scan",
  asc: false,
  query: "",
  kind: "allCodes",
  campaign: "all",
};

// Keep campaign names and free-text searches out of server / reverse proxy logs.
export function reportLocation() {
  const params = new URLSearchParams(location.search);
  new URLSearchParams(location.hash.slice(1)).forEach((v, k) => params.set(k, v));
  return params;
}

export function queryFor(p: URLSearchParams) {
  if (p.has("from") || p.has("to"))
    return new URLSearchParams({ from: p.get("from") ?? "", to: p.get("to") ?? "" }).toString();
  return new URLSearchParams({ days: p.get("days") ?? "30" }).toString();
}

export function datesFor(range: Range, today: number) {
  if (range.to === today - 1 && [7, 30, 90].includes(size(range))) return "days=" + size(range);
  if (range.from === today && range.to === today) return "days=1";
  return "from=" + iso(range.from) + "&to=" + iso(range.to);
}

export function parseFilter(params: URLSearchParams, data: Catalog) {
  const f = { ...noFilter };
  const page = Number(params.get("page"));
  if (Number.isSafeInteger(page) && page > 0) f.page = page - 1;
  if (params.get("panel") === "list") {
    const campaign = params.get("campaign");
    if (data.exists(campaign) && isGroup(campaign)) f.campaign = campaign;
    const kind = params.get("kind");
    if (kind === "static" || kind === "tracked" || kind === "quiet") f.kind = kind;
    f.query = (params.get("q") ?? "").slice(0, 160);
  }
  const order = params.get("sort");
  if (order === "name" || (order === "variation" && params.get("prev") !== "0")) f.order = order;
  f.asc = params.get("asc") === "1";
  return f;
}

export function scopeFor(params: URLSearchParams, data: Catalog): Scope {
  const id = params.get("focus"),
    vs = params.get("vs");
  const axis = params.get("axis") as Axis;
  const state: Scope = {
    id: data.exists(id) ? id : "all",
    compared: null,
    range: data.range,
    daily: params.get("daily") === "1",
    past: params.get("prev") !== "0",
    panel: "summary",
    axis: dimensions.includes(axis) ? axis : "countries",
  };
  if (
    state.id !== "all" &&
    data.exists(vs) &&
    vs !== "all" &&
    vs !== state.id &&
    isGroup(state.id) === isGroup(vs) &&
    data.tracked(state.id) &&
    data.tracked(vs)
  ) {
    state.compared = vs;
    state.panel = "compare";
  } else if (params.get("panel") === "list") {
    state.panel = "list";
    state.id = "all";
  }
  return state;
}

export function locationFor(s: Scope, f: Filter, today: number) {
  const p = new URLSearchParams();
  if (s.id !== "all") p.set("focus", s.id);
  if (s.compared) p.set("vs", s.compared);
  if (s.panel === "list") {
    p.set("panel", "list");
    if (f.query) p.set("q", f.query);
    if (f.kind !== "allCodes") p.set("kind", f.kind);
    if (f.campaign !== "all") p.set("campaign", f.campaign);
  }
  if (s.panel === "list" || (s.panel === "summary" && (s.id === "all" || isGroup(s.id)))) {
    if (f.page > 0) p.set("page", String(f.page + 1));
    if (f.order !== "scan") p.set("sort", f.order);
    if (f.asc) p.set("asc", "1");
  }
  if (s.daily) p.set("daily", "1");
  if (!s.past) p.set("prev", "0");
  if (s.axis !== "countries") p.set("axis", s.axis);
  return "/reports/scans?" + datesFor(s.range, today) + (p.size ? "#" + p.toString() : "");
}

export const clean = (n: string) =>
  n
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

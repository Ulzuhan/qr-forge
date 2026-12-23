import type { Style } from "../studio/art";
import type { StaticKind } from "../lib/api";
export type T = (key: string) => string;
export const palette = [
  "#26835e",
  "#8756db",
  "#2c79d1",
  "#d3642a",
  "#647691",
  "#178997",
  "#c34477",
  "#b48515",
];
export type Folder = {
  id: string;
  label: string;
  revision: string;
  color: string;
};
export type Item = {
  id: string;
  v: string;
  revision: string;
  hasDesign: boolean;
  title: string;
  description: string | null;
  kind: "dynamic" | StaticKind;
  printed: string;
  url: string;
  raw: string;
  campaign: string;
  folder: string;
  tags: string[];
  star: boolean;
  scans: number;
  created: number;
  expires: number;
  paused: boolean;
  scene: number;
  style?: Style;
  failed?: boolean;
};
export type Library = {
  account: string;
  folders: Folder[];
  items: Item[];
};
export const day = 86400000;
export const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .trim()
    .toLowerCase();
export const statuses = [
  "active",
  "soon",
  "paused",
  "expired",
  "static",
] as const;
export type State = (typeof statuses)[number];
export function state(q: Item, now = Date.now()): State {
  if (q.kind !== "dynamic") return "static";
  if (q.expires && q.expires <= now) return "expired";
  if (q.paused) return "paused";
  return q.expires && q.expires <= now + 7 * day ? "soon" : "active";
}
export const kinds = [
  "dynamic",
  "static",
  "wifi",
  "event",
  "contact",
  "location",
  "text",
  "url",
  "email",
] as const;
export function dateField(ms: number) {
  const d = new Date(ms);
  return ms
    ? new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    : "";
}
// Local calendar dates, including the short/long days around DST.
export function daysUntil(ms: number, now = Date.now()) {
  const calendar = (time: number) => {
    const date = new Date(time);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  };
  return Math.max(0, Math.round((calendar(ms) - calendar(now)) / day));
}
export function expiry(iso: string) {
  return iso ? new Date(iso + "T23:59:59.999").getTime() : 0;
}
export function words(s: string) {
  const all = s
    .split(/[,;\n]+/)
    .map((k) => k.trim().replace(/^#+/, "").trim())
    .filter(Boolean);
  return all.filter(
    (e, i) => i === all.findIndex((k) => k.toLowerCase() === e.toLowerCase()),
  );
}
// Suggest from the whole library while keeping the dialog compact. Only
// replace an unfinished token, never an earlier tag in the same field.
export function tagSuggestions(all: string[], value: string) {
  const split =
    Math.max(
      value.lastIndexOf(","),
      value.lastIndexOf(";"),
      value.lastIndexOf("\n"),
    ) + 1;
  const last = value.slice(split).trim().replace(/^#+/, "").trim();
  const complete = all.some((tag) => tag.toLowerCase() === last.toLowerCase());
  const prefix = complete ? "" : norm(last);
  const chosen = words(complete ? value : value.slice(0, split));
  const seen = new Set(chosen.map((tag) => tag.toLowerCase()));
  if (chosen.length >= 12) return [];
  return all
    .filter(
      (tag) =>
        !seen.has(tag.toLowerCase()) &&
        (!prefix || norm(tag).startsWith(prefix)),
    )
    .slice(0, 8)
    .map((tag) => ({ tag, value: [...chosen, tag].join(", ") }));
}
export type Filters = {
  kind: string;
  status: string;
  campaign: string;
  tag: string;
  from: string;
  until: string;
};
export const empty: Filters = {
  kind: "",
  status: "",
  campaign: "",
  tag: "",
  from: "",
  until: "",
};
export const sorts = [
  "recent",
  "oldest",
  "popular",
  "alphabet",
  "expiry",
] as const;
export type View = Filters & {
  query: string;
  scope: string;
  sort: string;
  layout: "grid" | "list";
  page: number;
  size: number;
};
export const start: View = {
  ...empty,
  query: "",
  scope: "all",
  sort: "recent",
  layout: "grid",
  page: 1,
  size: 24,
};
export function subset(
  lib: Library,
  f: View,
  locale: string,
  now = Date.now(),
) {
  const collator =
    f.sort === "alphabet"
      ? new Intl.Collator(locale, { numeric: true, sensitivity: "base" })
      : null;
  const search = norm(f.query).split(/\s+/).filter(Boolean);
  const folders = new Map(lib.folders.map((v) => [v.id, v.label]));
  const lo = f.from ? new Date(f.from + "T00:00").getTime() : 0;
  const hi = expiry(f.until) || Infinity;
  return lib.items
    .filter((q) => {
      if (
        f.scope === "fav"
          ? !q.star
          : f.scope === "loose"
            ? !!q.folder
            : f.scope !== "all" && q.folder !== f.scope
      )
        return false;
      if (f.status && state(q, now) !== f.status) return false;
      if (
        f.kind &&
        (f.kind === "static" ? q.kind === "dynamic" : f.kind !== q.kind)
      )
        return false;
      if (
        (f.campaign && f.campaign !== q.campaign) ||
        (f.tag && !q.tags.includes(f.tag)) ||
        q.created < lo ||
        q.created > hi
      )
        return false;
      if (!search.length) return true;
      const terms = norm(
        [
          q.id,
          q.title,
          q.campaign,
          folders.get(q.folder),
          q.url,
          q.kind === "dynamic" ? q.printed : "",
          q.description,
          ...q.tags,
        ].join(" "),
      );
      return search.every((k) =>
        k.startsWith("#")
          ? q.tags.some((tag) => norm(tag) === k.slice(1))
          : terms.includes(k),
      );
    })
    .sort((a, b) => {
      if (collator) return collator.compare(a.title, b.title);
      if (f.sort === "oldest") return a.created - b.created;
      if (f.sort === "popular")
        return (
          Number(b.kind === "dynamic") - Number(a.kind === "dynamic") ||
          b.scans - a.scans
        );
      if (f.sort === "expiry")
        return (
          (a.expires > now ? a.expires : Infinity) -
            (b.expires > now ? b.expires : Infinity) || b.created - a.created
        );
      return b.created - a.created;
    });
}
export type Ref = { id: string; v: string };
export type Target = { account: string; refs: Ref[] };
export function pick(lib: Library, rows: Ref[]): Target {
  return { account: lib.account, refs: rows.map(({ id, v }) => ({ id, v })) };
}
export type Op =
  | "move"
  | "tag"
  | "pause"
  | "resume"
  | "download"
  | "assign"
  | "star"
  | "unstar";
export type Change = { op: Op; val?: string };
export type Outcome =
  | "ok"
  | "changed"
  | "notFound"
  | "already"
  | "fixed"
  | "renewFirst"
  | "invalid"
  | "unreadable"
  | "pending"
  | "unknown";
export type Report = { id: string; result: Outcome };

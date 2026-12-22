import { isGroup, MS, type Range, type Catalog } from "./model";
export const langs = ["es", "en", "fr", "de"] as const;
export type Lang = (typeof langs)[number];
import es from "./locales/es.json";
import en from "./locales/en.json";
import fr from "./locales/fr.json";
import de from "./locales/de.json";
const messages = { es, en, fr, de } satisfies Record<Lang, typeof en>;
export type Key = keyof typeof en;
export const translate = (lang: Lang) => (k: Key) => messages[lang][k];
export function fmt(lang: Lang, catalog: Catalog) {
  const t = (k: Key) => messages[lang][k].replace("{n}", String(catalog.retentionDays));
  const loc = { es: "es-ES", en: "en-GB", fr: "fr-FR", de: "de-DE" }[lang];
  const num = new Intl.NumberFormat(loc, { maximumFractionDigits: 0, useGrouping: "always" });
  const decimals = new Intl.NumberFormat(loc, { maximumFractionDigits: 1, useGrouping: "always" });
  const int = (n: number | null) => (n === null ? "—" : num.format(n));
  const decimal = (n: number | null) => (n === null ? "—" : decimals.format(n));
  const region = new Intl.DisplayNames(loc, { type: "region" });
  const category = (id: string) =>
    id === "Bot"
      ? t("automation")
      : id === "unknown"
        ? t("unknown")
        : /^[A-Z]{2}$/.test(id)
          ? region.of(id) || id
          : id;
  const month = new Intl.DateTimeFormat(loc, { month: "short", day: "numeric", timeZone: "UTC" });
  const year = new Intl.DateTimeFormat(loc, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const day = (d: number, full = false) =>
    (full ? year : month)
      .format(d * MS)
      .replace(/\.(?=\s|$)/g, lang === "de" ? "." : "")
      .replace(/^0/, "");
  const span = (range: Range, withYear = false) => {
    const a = new Date(range.from * MS),
      b = new Date(range.to * MS);
    if (range.from === range.to) return day(range.to, withYear);
    const crosses = a.getUTCFullYear() !== b.getUTCFullYear();
    if (!crosses && a.getUTCMonth() === b.getUTCMonth())
      return a.getUTCDate() + (lang === "de" ? "." : "") + "–" + day(range.to, withYear);
    return day(range.from, crosses) + " – " + day(range.to, crosses || withYear);
  };
  const title = (id: string) =>
    id === "all"
      ? t("all")
      : isGroup(id)
        ? id.slice(2) || t("unassigned")
        : catalog.code(id).raw.title || catalog.code(id).raw.id;
  const names = new Set<string>();
  const ambiguous = new Set<string>();
  for (const code of catalog.codes) {
    const name = title(code.id);
    if (names.has(name)) ambiguous.add(name);
    names.add(name);
  }
  const label = (id: string) =>
    id.startsWith("q:") && ambiguous.has(title(id))
      ? title(id) + " · " + catalog.code(id).raw.id
      : title(id);
  return { lang, t, catalog, int, decimal, category, day, span, title, label, loc };
}
export type Format = ReturnType<typeof fmt>;

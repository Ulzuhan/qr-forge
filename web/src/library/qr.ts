import { defaults, classic, draw, type Style } from "../studio/art";
import type { Item } from "./model";
export const colors = [
  "#247653",
  "#8952d1",
  "#2468c8",
  "#dd5322",
  "#52617e",
  "#aa6524",
  "#138990",
  "#be3c68",
];
export function sceneFor(key: string) {
  let hash = 0;
  for (const c of key) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return hash % colors.length;
}
// Templates have matching poster art. A custom palette chooses one of the
// alternate backgrounds. Neither decoration is printed or included in exports.
export function designScene(style: Style) {
  if (style.a.toLowerCase() === defaults(style.preset).a.toLowerCase())
    return style.preset;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(style.a.slice(i, i + 2), 16));
  if (r > g && r > b) return g > b ? 5 : 7;
  return 6;
}
export const design = (q: Item): Style =>
  q.style ?? { ...defaults(0), ...classic };
export const printed = (q: Item) => q.printed;
export const target = (q: Item) => q.url;
export const make = (q: Item, width: number) =>
  draw(design(q), printed(q), width);
const cache = new Map<string, string>();
export function thumb(q: Item, owner: string) {
  const k = owner + q.id + ":" + q.v;
  const exists = cache.get(k);
  if (exists) return exists;
  const url = make(q, 384)?.url || "";
  if (cache.size >= 84) cache.delete(cache.keys().next().value!);
  cache.set(k, url);
  return url;
}

// Build-time only. Natural Earth via world-atlas (ISC), 1:110m.
// Emit paths of dots instead of sending the full geometry to the browser.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
type Atlas = {
  transform: { scale: number[]; translate: number[] };
  arcs: [number, number][][];
  objects: {
    countries: {
      geometries: ({ id?: string } & (
        { type: "Polygon"; arcs: number[][] } | { type: "MultiPolygon"; arcs: number[][][] }
      ))[];
    };
  };
};
export function countryDots() {
  const resolve = createRequire(import.meta.url).resolve;
  const src: Atlas = JSON.parse(readFileSync(resolve("world-atlas/countries-110m.json"), "utf8"));
  const license = readFileSync(resolve("world-atlas/LICENSE"), "utf8");
  const xy = ([lng, lat]: [number, number]) => [
    240 + 1.35 * lng * (1 - 0.18 * Math.pow(Math.abs(lat) / 90, 2)),
    (84 - lat) * 1.285,
  ];
  const { scale, translate } = src.transform;
  const arcs = src.arcs.map((arc) => {
    let x = 0,
      y = 0;
    return arc.map(([dx, dy]) =>
      xy([(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]),
    );
  });
  const grid = new Map<string, string>();
  for (const shape of src.objects.countries.geometries) {
    if (shape.id === "010") continue;
    const region = shape.id ? new Intl.Locale("und-" + shape.id).region : undefined;
    const key = region && /^[A-Z]{2}$/.test(region) ? region : "land";
    for (const polygon of shape.type === "Polygon" ? [shape.arcs] : shape.arcs) {
      const rings = polygon.map((indices) =>
        indices.flatMap((i) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i])),
      );
      for (let y = 2; y < 181; y += 4) {
        const cuts: number[] = [];
        for (const ring of rings)
          for (let j = 1; j < ring.length; j++) {
            const [x1, y1] = ring[j - 1],
              [x2, y2] = ring[j];
            if (y1 > y === y2 > y) continue;
            cuts.push(x1 + ((x2 - x1) * (y - y1)) / (y2 - y1));
          }
        cuts.sort((a, b) => a - b);
        for (let i = 0; i < cuts.length; i += 2) {
          for (let x = 2 + 4 * Math.ceil((cuts[i] - 2) / 4); x < cuts[i + 1]; x += 4) {
            if (x > 0 && x < 480) grid.set(x + " " + y, key);
          }
        }
      }
    }
  }
  const paths: Record<string, string> = {};
  for (const [pos, code] of grid) paths[code] = (paths[code] || "") + "M" + pos + "h.01";

  return "export const credit=" + JSON.stringify(license) + ";export default " + JSON.stringify(paths);
}

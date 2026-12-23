import { useEffect, useMemo, useState } from "react";
import { colors, sceneFor } from "./colors";
import { designScene } from "./qr";
import { assets } from "./api";
import type { Item, Library, Ref } from "./model";
import type { Style } from "../studio/art";

// The dashboard requests only the current page and (if needed) the open detail.
// Scope the cache to the mounted account, not to the origin or local storage.
export function useStyles(lib: Library, visible: Item[]) {
  const owner = lib.account;
  // Keep only the palette index when a large style is evicted. Prefer the
  // newest known design of a campaign across pages and both layouts.
  const [tones, setTones] = useState(new Map<string, number>());
  const campaigns = useMemo(() => {
    const table = new Map<string, number>();
    for (const q of lib.items) {
      if (q.campaign && !table.has(q.campaign) && tones.has(q.v))
        table.set(q.campaign, tones.get(q.v)!);
    }
    return table;
  }, [tones, lib.items]);
  const [cache, set] = useState<Map<string, Style | null>>(new Map());
  const pending = JSON.stringify([
    ...new Map(
      visible
        .filter((q) => q.hasDesign && !cache.has(q.v))
        .map(({ id, v }) => [v, { id, v }]),
    ).values(),
  ]);
  useEffect(() => {
    if (pending === "[]") return;
    const ctrl = new AbortController();
    const refs: Ref[] = JSON.parse(pending);
    async function load() {
      const loaded = new Map<string, Style | null>();
      for (let i = 0; i < refs.length && !ctrl.signal.aborted; i += 24) {
        const part = refs.slice(i, i + 24);
        try {
          const rows = await assets(owner, part, ctrl.signal);
          rows.forEach((row, n) =>
            loaded.set(
              part[n].v,
              row.result === "ok" && row.style ? row.style : null,
            ),
          );
        } catch {
          for (const r of part) loaded.set(r.v, null);
        }
      }
      if (ctrl.signal.aborted) return;
      setTones((prev) => {
        const next = new Map(prev);
        for (const [key, style] of loaded)
          if (style) next.set(key, designScene(style));
        while (next.size > 2000) next.delete(next.keys().next().value!);
        return next;
      });
      set((prev) => {
        const next = new Map([...prev, ...loaded]);
        while (next.size > 96) next.delete(next.keys().next().value!);
        return next;
      });
    }
    void load();
    return () => ctrl.abort();
  }, [owner, pending]);

  return {
    campaignColor(title: string) {
      return title
        ? colors[campaigns.get(title) ?? sceneFor(title)]
        : "var(--line)";
    },
    attach(q: Item): Item {
      if (!q.hasDesign)
        return campaigns.has(q.campaign)
          ? { ...q, scene: campaigns.get(q.campaign)! }
          : q;
      const style = cache.get(q.v);
      return style
        ? { ...q, style, scene: designScene(style) }
        : style === null
          ? { ...q, failed: true }
          : q;
    },
    retry: () => set((prev) => new Map([...prev].filter(([, style]) => style))),
    failed: visible.some((q) => cache.get(q.v) === null),
  };
}

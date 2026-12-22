import { raster } from "../studio/art";
import { assets, batch } from "./api";
import type { Item, Library, Report, Target } from "./model";

export async function bundle(
  lib: Library,
  sel: Target,
  preview: Report[],
  mark: (n: number) => void,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const worker = new Worker(new URL("./exportWorker.ts", import.meta.url), {
    type: "module",
  });
  let base = 0;
  function produce<T>(message: { items: Item[] } | { allow: string[] }) {
    return new Promise<T>((resolve, reject) => {
      const cancel = () => reject(signal.reason);
      signal.addEventListener("abort", cancel, { once: true });
      worker.onmessage = async ({ data }) => {
        if (data.progress) {
          mark(base + data.progress);
          return;
        }
        if (data.raster) {
          try {
            const c = await raster(data.raster);
            const pixels = c
              .getContext("2d")!
              .getImageData(0, 0, c.width, c.height);
            c.width = c.height = 0;
            if (!signal.aborted)
              worker.postMessage({ pixels }, [pixels.data.buffer]);
          } catch {
            worker.postMessage({ pixels: null });
          }
          return;
        }
        signal.removeEventListener("abort", cancel);
        if (data.error) reject(Error("Export failed"));
        else resolve(data);
      };
      worker.onmessageerror = worker.onerror = reject;
      worker.postMessage(message);
    });
  }
  const index = new Map(lib.items.map((q) => [q.id, q]));
  const failed = new Map(
    preview.filter((r) => r.result !== "ok").map((r) => [r.id, r]),
  );
  const refs = sel.refs.filter((r) => !failed.has(r.id));
  const allow: string[] = [];
  try {
    for (let i = 0; i < refs.length; i += 24) {
      const group = refs.slice(i, i + 24);
      const codes: Item[] = [];
      const rows = await assets(sel.account, group, signal);
      rows.forEach(({ id, result, style }, n) => {
        const q = index.get(id);
        if (result !== "ok") failed.set(id, { id, result });
        else if (!q || q.v !== group[n].v)
          failed.set(id, { id, result: "changed" });
        else if (q.hasDesign && !style)
          failed.set(id, { id, result: "unreadable" });
        else codes.push({ ...q, style });
      });
      base = i;
      const response = await produce<{ failed: string[] }>({ items: codes });
      for (const id of response.failed)
        failed.set(id, { id, result: "unreadable" });
      for (const q of codes) if (!failed.has(q.id)) allow.push(q.id);
      mark(i + group.length);
    }
    let ids = allow;
    while (ids.length) {
      const { file } = await produce<{ file: Blob }>({ allow: ids });
      const latest = await batch(sel, { op: "download" }, false, signal);
      signal.throwIfAborted();
      for (const r of latest)
        if (r.result !== "ok" && !failed.has(r.id)) failed.set(r.id, r);
      const valid = ids.filter((id) => !failed.has(id));
      if (valid.length < ids.length) {
        ids = valid;
        continue;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = "QR-Forge-" + ids.length + ".zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      break;
    }
    return preview.map((row) => failed.get(row.id) ?? row);
  } finally {
    worker.terminate();
  }
}

import { useEffect, useMemo, useState } from 'react';
import { matrix, type Code, type Graphic } from './model';
import { savedMatrices } from './print';

let seq = 0,
  worker: Worker | undefined,
  unavailable = false;
const pending = new Map<number, (graphic?: Graphic) => void>();
function stopWorker() {
  unavailable = true;
  worker?.terminate();
  worker = undefined;
  for (const complete of pending.values()) complete();
  pending.clear();
}
function render(payload: string): Promise<Graphic> {
  if (unavailable) return Promise.resolve(matrix(payload));
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(stopWorker, 9000);
    pending.set(id, (graphic) => {
      clearTimeout(timer);
      try {
        resolve(graphic ?? matrix(payload));
      } catch (error) {
        reject(error);
      }
    });
    try {
      if (!worker) {
        worker = new Worker(new URL('./verify.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }: { data: { id: number; graphic?: Graphic } }) => {
          const callback = pending.get(data.id);
          pending.delete(data.id);
          callback?.(data.graphic);
        };
        worker.onerror = stopWorker;
        worker.onmessageerror = stopWorker;
      }
      worker.postMessage({ id, payload });
    } catch {
      stopWorker();
    }
  });
}
export function usePreview(payload: string) {
  const [last, set] = useState<{ payload: string; graphic: Graphic }>();
  useEffect(() => {
    if (!payload) {
      set(undefined);
      return;
    }
    let live = true;
    const task = setTimeout(() => {
      render(payload).then((graphic) => {
        if (live) set({ payload, graphic });
      });
    }, 80);
    return () => {
      live = false;
      clearTimeout(task);
    };
  }, [payload]);
  // Draw immediately, then substitute the verified mask without altering the content.
  const initial = useMemo(() => (payload ? matrix(payload) : undefined), [payload]);
  return {
    pending: !!payload && payload !== last?.payload,
    graphic: last?.payload === payload ? last.graphic : initial,
  };
}
const inProgress = new WeakMap<Code, Promise<Graphic>>();
export function prepareCode(code: Code): Promise<Graphic> {
  const known = savedMatrices.get(code);
  if (known) return Promise.resolve(known);
  const active = inProgress.get(code);
  if (active) return active;
  const task = render(code.payload)
    .then((graphic) => {
      savedMatrices.set(code, graphic);
      return graphic;
    })
    .finally(() => inProgress.delete(code));
  inProgress.set(code, task);
  return task;
}
export function useSheet(codes: Code[]) {
  const [failed, fail] = useState<Code[]>();
  const [done, set] = useState<{ list: Code[]; symbols: Graphic[] }>();
  const ready = useMemo(
    () => (codes.every((c) => savedMatrices.has(c)) ? codes.map((c) => savedMatrices.get(c)!) : null),
    [codes],
  );
  useEffect(() => {
    if (ready) return;
    let live = true;
    async function draw() {
      const graphics: Graphic[] = [];
      // One at a time so typing in the editor can pre-empt a long sheet.
      for (const code of codes) {
        graphics.push(await prepareCode(code));
        if (!live) return;
      }
      set({ list: codes, symbols: graphics });
    }
    void draw().catch(() => {
      if (live) fail(codes);
    });
    return () => {
      live = false;
    };
  }, [codes, ready]);
  return { items: ready ?? (done?.list === codes ? done.symbols : []), failed: codes === failed };
}

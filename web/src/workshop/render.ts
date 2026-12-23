import { useEffect, useMemo, useState } from 'react';
import { matrix, type Code, type Graphic } from './model';
import { savedMatrices } from './print';

// The editor shares the first worker. Keep only one outstanding item per
// sheet per worker so an edit or a new selection can pre-empt a long batch.
function verifier() {
  let seq = 0, worker: Worker | undefined, unavailable = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const pending = new Map<number, (graphic?: Graphic) => void>();
  function release() {
    clearTimeout(idle);
    worker?.terminate();
    worker = undefined;
  }
  function stop() {
    unavailable = true;
    release();
    for (const finish of pending.values()) finish();
    pending.clear();
  }
  return function render(payload: string): Promise<Graphic> {
    if (unavailable) return localGraphic(payload);
    return new Promise((resolve, reject) => {
      clearTimeout(idle);
      const id = ++seq;
      const timer = setTimeout(stop, 9000);
      pending.set(id, (graphic) => {
        clearTimeout(timer);
        if (graphic) resolve(graphic);
        else localGraphic(payload).then(resolve, reject);
        if (!pending.size && worker) idle = setTimeout(release, 30000);
      });
      try {
        if (!worker) {
          worker = new Worker(new URL('./verify.worker.ts', import.meta.url), { type: 'module' });
          worker.onmessage = ({ data }: { data: { id: number; graphic?: Graphic } }) => {
            const callback = pending.get(data.id);
            pending.delete(data.id);
            callback?.(data.graphic);
          };
          worker.onerror = stop;
          worker.onmessageerror = stop;
        }
        worker.postMessage({ id, payload });
      } catch {
        stop();
      }
    });
  };
}

// When workers are unavailable, retain the same readability checks and
// yield between codes. Never silently export a less-tested batch.
async function localGraphic(payload: string) {
  const { stableGraphic } = await import('./masks');
  await new Promise((resolve) => setTimeout(resolve, 0));
  return stableGraphic(payload);
}
const workers = [verifier(), verifier(), verifier()];
const render = workers[0];

export function usePreview(payload: string) {
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState('');
  const [last, set] = useState<{ payload: string; graphic: Graphic }>();
  useEffect(() => {
    setFailed('');
    if (!payload) {
      set(undefined);
      return;
    }
    let live = true;
    const task = setTimeout(() => {
      render(payload).then((graphic) => {
        if (live) set({ payload, graphic });
      }, () => {
        if (live) setFailed(payload);
      });
    }, 80);
    return () => {
      live = false;
      clearTimeout(task);
    };
  }, [payload, attempt]);
  // Draw immediately, then substitute the verified mask without altering the content.
  const initial = useMemo(() => (payload ? matrix(payload) : undefined), [payload]);
  return {
    pending: !!payload && payload !== last?.payload,
    failed: !!payload && payload === failed,
    retry: () => retry((v) => v + 1),
    graphic: last?.payload === payload ? last.graphic : initial,
  };
}
const inProgress = new WeakMap<Code, Promise<Graphic>>();
function prepareCode(code: Code, worker: number): Promise<Graphic> {
  const known = savedMatrices.get(code);
  if (known) return Promise.resolve(known);
  const active = inProgress.get(code);
  if (active) return active;
  const task = workers[worker](code.payload)
    .then((graphic) => {
      savedMatrices.set(code, graphic);
      return graphic;
    })
    .finally(() => inProgress.delete(code));
  inProgress.set(code, task);
  return task;
}
export async function prepareSheet(codes: Code[], live = () => true) {
  const capacity = typeof navigator === 'undefined' ? 1 : navigator.hardwareConcurrency || 1;
  const ram = typeof navigator !== 'undefined' && 'deviceMemory' in navigator
    ? Number(navigator.deviceMemory) : 4;
  const limit = codes.length < 12 || ram <= 2 ? 1 : ram <= 4 ? 2 : workers.length;
  const width = Math.min(limit, Math.max(1, Math.floor(capacity / 2)));
  const result = new Array<Graphic>(codes.length);
  let next = 0, stopped = false;
  async function take(index: number) {
    while (!stopped && live() && next < codes.length) {
      const i = next++;
      result[i] = await prepareCode(codes[i], index);
    }
  }
  try {
    await Promise.all(Array.from({ length: width }, (_, i) => take(i)));
    return live() ? result : [];
  } finally {
    stopped = true;
  }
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
      const graphics = await prepareSheet(codes, () => live);
      if (live) set({ list: codes, symbols: graphics });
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

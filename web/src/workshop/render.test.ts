import { afterEach, expect, test, vi } from 'vitest';
import type { Code } from './model';
import { savedMatrices } from './print';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});

function series(): Code[] {
  return Array.from({ length: 24 }, (_, id) => ({
    id, key: 'series-' + id, alias: 'Label', kind: 'dynamic',
    campaign: 'c:Print', revision: 'r1', payload: 'https://link.example/test-' + id,
  }));
}

test('a cancelled sheet stops taking work and older results cannot reorder a new sheet', async () => {
  vi.useFakeTimers();
  let waiting = 0, peak = 0, calls = 0, ended = 0;
  class Fake {
    onmessage?: (e: unknown) => void;
    postMessage({ id, payload }: { id: number; payload: string }) {
      calls++;
      peak = Math.max(peak, ++waiting);
      setTimeout(() => {
        waiting--;
        this.onmessage?.({ data: { id, graphic: { size: 37, path: payload } } });
      }, payload.endsWith('0') ? 30 : 2);
    }
    terminate() { ended++; }
  }
  vi.stubGlobal('Worker', Fake);
  vi.stubGlobal('navigator', { hardwareConcurrency: 8, deviceMemory: 8 });
  const { prepareSheet } = await import('./render');
  const codes = series();
  let live = true;
  const previous = prepareSheet(codes, () => live);
  live = false;
  await vi.advanceTimersByTimeAsync(31);
  expect(await previous).toEqual([]);
  expect(calls).toBe(3);
  const next = prepareSheet(codes);
  await vi.advanceTimersByTimeAsync(200);
  expect((await next).map((v) => v.path)).toEqual(codes.map((v) => v.payload));
  expect(calls).toBe(codes.length);
  expect(peak).toBe(3);
  await vi.advanceTimersByTimeAsync(31000);
  expect(ended).toBe(3);
});

test('worker failure preserves the same verified SVG as a normal export', async () => {
  vi.stubGlobal('Worker', class { constructor() { throw new Error('unavailable'); } });
  const { prepareSheet } = await import('./render');
  const { stableGraphic } = await import('./masks');
  const sample = { ...series()[0], payload: 'http://127.0.0.1:51002/r/slot-126' };
  const [graphic] = await prepareSheet([sample]);
  expect(graphic).toEqual(stableGraphic(sample.payload));
  expect(!!graphic.path).toBe(true);
  savedMatrices.delete(sample);
});

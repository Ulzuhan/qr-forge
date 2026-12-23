import type { Code } from './model';
import { archive, pdf, symbols, type Sheet } from './print';

// The isolated export worker only receives the graphic and internal references.
// The browser owns the download. There are no upload or API routes.
export async function output(codes: Code[], sheet?: Sheet): Promise<Uint8Array> {
  const rows = codes.map(({ id, batch, source }) => ({ id, batch, source }));
  const items = symbols(codes);
  let worker: Worker | undefined;
  let timer: number | undefined;
  try {
    const target = new Worker(new URL('./files.worker.ts', import.meta.url), { type: 'module' });
    worker = target;
    return await new Promise<Uint8Array>((resolve, reject) => {
      timer = window.setTimeout(() => reject(new Error('Render timeout')), 120000);
      target.onmessage = ({ data }) =>
        data.bytes instanceof Uint8Array ? resolve(data.bytes) : reject(new Error('Render failed'));
      target.onerror = () => reject(new Error('Worker unavailable'));
      target.onmessageerror = () => reject(new Error('Transfer failed'));
      target.postMessage({ rows, sheet, items });
    });
  } catch {
    worker?.terminate();
    return sheet ? pdf(rows, sheet, items) : archive(rows, items);
  } finally {
    worker?.terminate();
    clearTimeout(timer);
  }
}

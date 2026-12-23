import { matrix, ref, batchRef, type Code } from './model';
import { csvText } from './csv';
import { cellsAt, marksAt, minimumModule, points, printOrigin, type Sheet } from './geometry';
export * from './geometry';
export const savedMatrices = new WeakMap<Code, ReturnType<typeof matrix>>();
export function symbols(codes: Code[]) {
  const cache = new Map<string, ReturnType<typeof matrix>>();
  return codes.map((code) => {
    let draw = savedMatrices.get(code) ?? cache.get(code.payload);
    if (!draw) draw = matrix(code.payload);
    savedMatrices.set(code, draw);
    cache.set(code.payload, draw);
    return draw;
  });
}
export type SymbolSet = ReturnType<typeof symbols>;
export const suggested = (items: SymbolSet) =>
  Math.ceil(Math.max(...items.map((q) => q.size), 0) * minimumModule);
export function svgFor(payload: string, m = matrix(payload)) {
  // Extra space belongs to the standalone export only. The PDF grid and its
  // minimum physical module size use the original four-module border.
  const inset = m.svgInset ?? 0;
  const side = m.size + 2 * inset;
  const dim = side * 12;
  const shift = inset ? ` transform="translate(${inset} ${inset})"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" width="${dim}" height="${dim}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path${shift} d="${m.path}" fill="#101a2a"/></svg>`;
}
export function download(name: string, data: string | Uint8Array, type: string) {
  const link = document.createElement('a');
  const blob = new Blob([typeof data === 'string' ? data : new Uint8Array(data)], { type });
  const href = URL.createObjectURL(blob);
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 45000);
}
export type Printed = Pick<Code, 'id' | 'source' | 'batch'>;
export async function archive(codes: Printed[], items: SymbolSet) {
  const { zipSync, strToU8 } = await import('fflate');
  const index = [['reference', 'batch', 'source_row', 'file']];
  const files: Record<string, Uint8Array> = {};
  for (const [i, c] of codes.entries()) {
    const id = ref(c.id),
      name = id + '.svg';
    files[name] = strToU8(svgFor('', items[i]));
    index.push([id, c.batch ? batchRef(c.batch) : '', c.source ? String(c.source) : '', name]);
    if (i % 20 === 19) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  files['index.csv'] = strToU8(csvText(index));
  return zipSync(files, { level: 5 });
}
export async function pdf(codes: Printed[], sheet: Sheet, items: SymbolSet) {
  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('QR-Forge · ' + sheet.settings.paper);
  doc.setAuthor('QR-Forge');
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(16 / 255, 26 / 255, 42 / 255),
    guide = rgb(0.48, 0.53, 0.61),
    mm = points;
  for (let n = 0; n < sheet.pages; n++) {
    const page = doc.addPage([sheet.width * mm, sheet.height * mm]);
    const pos = (x: number, y: number) => ({ x: x * mm, y: (sheet.height - y) * mm });
    for (const cell of cellsAt(sheet, n)) {
      const item = items[cell.number],
        id = ref(codes[cell.number].id);
      page.drawSvgPath(item.path, {
        ...pos(printOrigin(cell.qx), printOrigin(cell.qy)),
        scale: (sheet.settings.size * mm) / item.size,
        color: ink,
      });
      if (sheet.settings.labels) {
        const size = 3.2 * mm;
        page.drawText(id, {
          ...pos(cell.center - font.widthOfTextAtSize(id, size) / mm / 2, cell.base),
          size,
          font,
          color: ink,
        });
      }
    }
    for (const { x, y } of marksAt(sheet, n)) {
      page.drawLine({ start: pos(x - 1.65, y), end: pos(x + 1.65, y), thickness: 0.16 * mm, color: guide });
      page.drawLine({ start: pos(x, y - 1.65), end: pos(x, y + 1.65), thickness: 0.16 * mm, color: guide });
    }
    if (n % 2 === 1) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return doc.save();
}

import QR from 'qrcode';
import { paths, type Graphic } from './model';
import { initial, layout, cellsAt } from './geometry';
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library';

// A vector symbol can land between printer dots. Try both an integral and
// fractional number of dots per cell before accepting the default QR mask.
const reader = new QRCodeReader();
// Test opposing positions on real A4 and Letter sheets as well. At 300 dpi
// the two axes generally have different offsets from the nearest pixel.
const dots = 300 / 25.4;
const phase = (mm: number) => mm * dots - Math.round(mm * dots);
const positions = (['A4', 'Letter'] as const).flatMap((paper) => {
  const sheet = layout({ ...initial, paper }, 24);
  const cells = cellsAt(sheet, 0);
  return [cells[0], cells[sheet.cols * 2 - 1]].map((c) => [phase(c.qx), phase(c.qy)] as const);
});
function readable(code: QR.QRCode, payload: string, pitch: number, ox = 0, oy = 0, inset = 0) {
  const { data, size } = code.modules;
  const edge = (i: number, offset: number) => Math.ceil((i + 4 + inset) * pitch - 0.5 + offset);
  const side = Math.round((size + 8 + 2 * inset) * pitch);
  const light = new Uint8ClampedArray(side * side);
  light.fill(255);
  for (let y = 0; y < size; y++) {
    const top = edge(y, oy),
      bottom = edge(y + 1, oy),
      start = top * side;
    for (let x = 0; x < size; x++)
      if (data[y * size + x]) light.fill(24, start + edge(x, ox), start + edge(x + 1, ox));
    for (let j = top + 1; j < bottom; j++) light.copyWithin(j * side, start, start + side);
  }
  try {
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(light, side, side)));
    return reader.decode(bitmap).getText() === payload;
  } catch {
    return false;
  }
}
export function stableGraphic(payload: string): Graphic {
  const original = QR.create(payload, { errorCorrectionLevel: 'M' });
  const presets =
    original.modules.size <= 41
      ? [4, 4.5, 6.75, 8.25, 13.6]
      : original.modules.size <= 72
        ? [3, 4, 4.5, 6, 6.75, 8.25]
        : [3, 3.25, 4, 3.5];
  const pitch = (initial.size * dots) / (original.modules.size + 8);
  const samples = [
    ...presets.map((p) => [p, 0, 0] as const),
    ...positions.map(([x, y]) => [pitch, x, y] as const),
    // The ticket's graphic occupies 262 units at 3x, with a clear border.
    [786 / (original.modules.size + 8), 0, 0] as const,
  ];
  // At fractional scales every mask can share the same misaligned finder
  // patterns. Test dense symbols at mobile and desktop widths, keeping the
  // print score first. Only widen the SVG if it actually improves decoding.
  const widths = original.modules.size > 41
    ? [320, 390, 512, 720, 824].filter((width) => width >= 3 * (original.modules.size + 8))
    : [];
  let best = original,
    score = -1,
    screenScore = -1,
    svgInset = 0;
  const masks = [0, 1, 2, 3, 4, 5, 6, 7] as const;
  for (const mask of [original.maskPattern, ...masks.filter((m) => m !== original.maskPattern)]) {
    const candidate =
      mask === original.maskPattern
        ? original
        : QR.create(payload, { errorCorrectionLevel: 'M', maskPattern: mask });
    let count = 0;
    for (const [i, [p, x, y]] of samples.entries()) {
      if (readable(candidate, payload, p, x, y)) count++;
      else if (count + samples.length - i - 1 < score) break;
    }
    if (count < score) continue;
    for (const inset of [0, 2]) {
      const side = candidate.modules.size + 8 + 2 * inset;
      let hits = 0;
      for (const [i, width] of widths.entries()) {
        if (readable(candidate, payload, width / side, 0, 0, inset)) hits++;
        else if (count === score && hits + widths.length - i - 1 <= screenScore) break;
      }
      if (count > score || hits > screenScore) {
        best = candidate;
        score = count;
        screenScore = hits;
        svgInset = inset;
      }
      if (hits === widths.length) break;
    }
    if (score === samples.length && screenScore === widths.length) break;
  }
  return { ...paths(best.modules), svgInset };
}

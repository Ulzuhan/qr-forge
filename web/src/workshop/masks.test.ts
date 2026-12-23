import { test, expect } from 'vitest';
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library';
import QR from 'qrcode';
import { fileOptions, stableGraphic } from './masks';
import { svgFor } from './print';

// Read the exported path, not the QR encoder's internal matrix. Sample each
// pixel at its centre as a browser does with crisp SVG edges.
function scan(svg: string, width: number) {
  const side = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)?.[1]);
  const inset = Number(svg.match(/translate\((\d+) \d+\)/)?.[1] ?? 0);
  const cells = new Uint8ClampedArray(side * side).fill(255);
  for (const [, left, top, length] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const offset = (Number(top) + inset) * side + Number(left) + inset;
    cells.fill(24, offset, offset + Number(length));
  }
  const pixel = (n: number) => Math.floor(((n + 0.5) * side) / width);
  const bitmap = new Uint8ClampedArray(width * width);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) bitmap[y * width + x] = cells[pixel(y) * side + pixel(x)];
  }
  const source = new RGBLuminanceSource(bitmap, width, width);
  return new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source))).getText();
}

test('dense calendar SVG survives fractional resizing without changing the PDF grid or payload', () => {
  const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QR-Forge//Studio//EN',
    'BEGIN:VEVENT',
    'UID:4ecaf897256fb78b04aa@qr.invalid',
    'DTSTAMP:20261223T141324Z',
    'DTSTART:20270619T163000Z',
    'DTEND:20270619T210000Z',
    'SUMMARY:Prisma Live 2027',
    'LOCATION:La Marina\\, València',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
  const graphic = stableGraphic(calendar);
  const svg = svgFor(calendar, graphic);
  expect(graphic.size).toBe(73);
  expect(graphic.path.startsWith('M4 4h7v1')).toBe(true);
  expect(svg).not.toContain('Prisma');
  for (const width of [320, 360, 390, 512, 700, 720, 824, 1024]) expect(scan(svg, width)).toBe(calendar);
});

test('short symbols keep the original four-module SVG border', () => {
  const text = 'https://example.org/';
  const graphic = stableGraphic(text);
  const svg = svgFor(text, graphic);
  expect(svg).not.toContain('transform=');
  expect(scan(svg, 320)).toBe(text);
});

test('short label URLs survive the same SVG resizing as long payloads', () => {
  for (const id of [1, 126, 250]) {
    const value = 'http://127.0.0.1:51002/r/slot-' + id;
    const svg = svgFor(value, stableGraphic(value));
    for (const width of [320, 390, 512, 720, 824]) {
      let read = '';
      try { read = scan(svg, width); } catch { /* Assert with the failing size below. */ }
      expect.soft(read, 'slot ' + id + ' at ' + width).toBe(value);
    }
  }
});

test('individual PNG and SVG downloads survive integer and fractional rasterization', () => {
  for (const value of [
    'http://127.0.0.1:51002/r/slot-126',
    'http://127.0.0.1:18727/r/1d6ccf8c8b',
    'http://127.0.0.1:18727/r/26c40683ff8f2b68',
  ]) {
    const { maskPattern, margin } = fileOptions(value);
    const { size, data } = QR.create(value, { errorCorrectionLevel: 'M', maskPattern }).modules;
    expect(margin).toBeGreaterThanOrEqual(4);
    for (const [side, sample] of [[1024, 0], [824, 0.5], [1024, 0.5]]) {
      const bitmap = new Uint8ClampedArray(side * side).fill(255);
      const cell = (p: number) => Math.floor((p + sample) * (size + 2 * margin) / side) - margin;
      for (let y = 0; y < side; y++) {
        const row = cell(y);
        if (row < 0 || row >= size) continue;
        for (let x = 0; x < side; x++) {
          const col = cell(x);
          if (col >= 0 && col < size && data[row * size + col]) bitmap[y * side + x] = 0;
        }
      }
      const raw = new RGBLuminanceSource(bitmap, side, side);
      expect(new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(raw))).getText()).toBe(value);
    }
  }
});

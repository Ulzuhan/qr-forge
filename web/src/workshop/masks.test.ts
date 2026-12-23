import { test, expect } from 'vitest';
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library';
import { stableGraphic } from './masks';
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

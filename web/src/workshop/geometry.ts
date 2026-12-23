export const papers = { A4: [210, 297], Letter: [215.9, 279.4] } as const;
export type Settings = {
  paper: keyof typeof papers;
  size: number;
  margin: number;
  copies: number;
  marks: boolean;
  labels: boolean;
  offset: number;
};
export const initial: Settings = {
  paper: 'A4',
  size: 38,
  margin: 10,
  copies: 1,
  marks: true,
  labels: true,
  offset: 0,
};
export const points = 72 / 25.4;
// Position a symbol on the same 300 dpi grid in every slot. This changes
// its origin by at most 0.043 mm and leaves size, text and cut marks intact.
export const dotsPerMM = 300 / 25.4;
export const printOrigin = (mm: number) => Math.round(mm * dotsPerMM) / dotsPerMM;
export const minimumModule = 0.4;
export const padding = 4;
export function layout(s: Settings, count: number) {
  const [width, height] = papers[s.paper];
  const cellW = s.size + padding * 2,
    cellH = cellW + (s.labels ? 6 : 0);
  const cols = Math.floor((width - 2 * s.margin) / cellW),
    rows = Math.floor((height - 2 * s.margin) / cellH);
  const capacity = cols * rows,
    total = count * s.copies;
  const first = Math.min(Math.max(s.offset, 0), capacity - 1);
  const pages = total ? Math.ceil((total + first) / capacity) : 0;
  const x0 = (width - cellW * cols) / 2,
    y0 = (height - cellH * rows) / 2;
  return { width, height, cellW, cellH, cols, rows, capacity, pages, total, first, x0, y0, settings: s };
}
export type Sheet = ReturnType<typeof layout>;
export function cellsAt(sheet: Sheet, page: number) {
  const cells = [];
  for (let index = 0; index < sheet.capacity; index++) {
    const i = index + page * sheet.capacity - sheet.first;
    if (i < 0 || i >= sheet.total) continue;
    const x = sheet.x0 + (index % sheet.cols) * sheet.cellW,
      y = sheet.y0 + Math.floor(index / sheet.cols) * sheet.cellH;
    const center = x + sheet.cellW / 2;
    cells.push({
      x,
      y,
      center,
      qx: x + padding,
      qy: y + padding,
      base: y + padding + sheet.settings.size + 4.25,
      slot: index,
      number: Math.floor(i / sheet.settings.copies),
    });
  }
  return cells;
}
export function marksAt(sheet: Sheet, page: number) {
  const points = new Map<string, { x: number; y: number }>();
  if (sheet.settings.marks)
    for (const cell of cellsAt(sheet, page)) {
      for (const x of [cell.x, cell.x + sheet.cellW])
        for (const y of [cell.y, cell.y + sheet.cellH])
          points.set(x.toFixed(3) + ',' + y.toFixed(3), { x, y });
    }
  return [...points.values()];
}

import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  encodeDraft,
  makeDraft,
  defaults,
  instant,
  tzOffset,
  matrix,
  fold,
  kinds,
  type Code,
  type Kind,
  type Values,
} from './model';
import { tokens, fmt } from './i18n';
import { columns, csvText, parse, mapOK, autoMap, example, mapRows, validateRows } from './csv';
import { layout, initial, symbols, cellsAt, marksAt, svgFor, suggested, printOrigin, dotsPerMM } from './print';
const seedCodes = (): Code[] => [
  { alias: 'existing', key: 'old', id: 1, revision: 'v', campaign: 'c:', kind: 'text', payload: 'value' },
];
const set = (kind: Kind, patch: Values) => encodeDraft(makeDraft(kind, { ...defaults[kind], ...patch }));
const read = (raw: string) => {
  const csv = parse(raw);
  if (typeof csv === 'string') throw new Error(csv);
  return csv;
};
test('all seven samples are encodable with the four-module quiet zone', () => {
  for (const kind of kinds) {
    const result = set(kind, {});
    assert.deepEqual(result.errors, {});
    assert.ok(result.payload);
    const m = matrix(result.payload);
    assert.equal((m.size - 29) % 4, 0);
    assert.ok(m.path.startsWith('M4 4h7v1'));
  }
});
test('four complete dictionaries, consistent placeholders and type labels', () => {
  for (const [key, row] of Object.entries(tokens)) {
    assert.equal(row.length, 4, key);
    assert.ok(
      row.every((s) => s.trim().length > 0),
      key,
    );
    for (const text of row)
      assert.deepEqual((text.match(/\{\d+\}/g) || []).sort(), (row[0].match(/\{\d+\}/g) || []).sort(), key);
  }
  for (const lang of ['es', 'en', 'fr', 'de'] as const) {
    const { t } = fmt(lang);
    for (const kind of kinds) {
      assert.ok(t(kind));
      assert.ok(t(`${kind}Head`));
      assert.ok(t(`${kind}Action`));
    }
    for (const key of columns) assert.ok(t(key));
  }
});
test('calendar conversions use the event zone, including half-hour offsets', () => {
  for (const [zone, raw, iso] of [
    ['Europe/Madrid', '2027-06-19T18:30', '2027-06-19T16:30:00Z'],
    ['Europe/Berlin', '2027-01-03T00:15', '2027-01-02T23:15:00Z'],
    ['America/Los_Angeles', '2027-08-01T19:15', '2027-08-02T02:15:00Z'],
    ['Asia/Kolkata', '2027-12-31T23:45', '2027-12-31T18:15:00Z'],
    ['Pacific/Chatham', '2027-06-15T09:00', '2027-06-14T20:15:00Z'],
  ])
    assert.equal(instant(raw, zone), Date.parse(iso), zone);
  assert.equal(tzOffset(Date.parse('2027-12-31T18:15:00Z'), 'Asia/Kolkata'), 'UTC+05:30');
  assert.equal(instant('2027-07-10T12:10', 'no/such'), 'badZone');
  assert.equal(instant('2027-02-29T08:30', 'UTC'), 'badDate');
  assert.equal(instant('2027-12-25T25:40', 'UTC'), 'badDate');
});
test('nonexistent and repeated local times are refused', () => {
  assert.equal(instant('2027-03-28T02:30', 'Europe/Madrid'), 'badTime');
  assert.equal(instant('2027-10-31T02:30', 'Europe/Madrid'), 'ambiguous');
  assert.equal(instant('2027-11-07T01:30', 'America/New_York'), 'ambiguous');
  assert.equal(instant('2027-03-14T02:30', 'America/New_York'), 'badTime');
  assert.equal(set('event', { end: defaults.event.start }).errors.end, 'order');
  assert.equal(set('event', { zone: '' }).errors.zone, 'required');
});
test('event payload has stable UID and CRLF, calendar text is escaped', () => {
  const event = makeDraft('event', { ...defaults.event, title: 'València, café; jazz', note: '1\n2, 3\\4' });
  const value = encodeDraft(event).payload;
  assert.equal(encodeDraft(event).payload, value);
  assert.ok(value.includes('UID:' + event.uid));
  assert.ok(value.includes('SUMMARY:València\\, café\\; jazz\r\n'));
  assert.ok(value.includes('DESCRIPTION:1\\n2\\, 3\\\\4'));
  assert.ok(value.includes('DTEND:20270619T210000Z'));
  assert.match(value, /END:VEVENT\r\nEND:VCALENDAR\r\n$/);
});
test('long UTF-8 contact fields fold safely and resist injected fields', () => {
  const address = 'Rue de l’Été, 15 ; 2º\nVía de Málaga 🧭 '.repeat(6);
  const result = set('contact', { address });
  for (const line of result.payload.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  const unfolded = result.payload.replaceAll('\r\n ', '');
  assert.ok(unfolded.includes('N:Núñez;Inés;;;'));
  assert.ok(unfolded.includes('FN:Inés Núñez'));
  assert.ok(unfolded.includes('ADR;TYPE=WORK:;;Rue de l’Été\\, 15 \\; 2º\\nVía de Málaga 🧭'));
  assert.equal(set('contact', { name: 'Iván\r\nURL:something' }).payload, '');
  assert.equal(set('contact', { phone: 'ABC' }).errors.phone, 'badPhone');
  assert.equal(set('contact', { email: 'foo@@example.org' }).errors.email, 'badMail');
  assert.equal(fold('é'.repeat(110)).replaceAll('\r\n ', ''), 'é'.repeat(110));
});
test('location values accept decimal commas and reject invalid coordinates', () => {
  assert.equal(set('location', { lat: '-0,125', lon: '179.9500' }).payload, 'geo:-0.125,179.95');
  assert.equal(set('location', { lat: '90', lon: '-180' }).payload, 'geo:90,-180');
  for (const lat of ['91', '-91', '4e2', 'NaN', '34 30', '']) assert.ok(set('location', { lat }).errors.lat);
  for (const lon of ['-181', '181', '−1', '1,2,3']) assert.ok(set('location', { lon }).errors.lon);
});
test('Wi-Fi, email, plain text and links preserve data without unintended actions', () => {
  assert.equal(
    set('wifi', { ssid: 'a,b:c;d', security: 'WPA', pass: 'Demo;1234' }).payload,
    'WIFI:T:WPA;S:a\\,b\\:c\\;d;P:Demo\\;1234;;',
  );
  assert.equal(set('wifi', { security: 'WPA', pass: 'a' }).errors.pass, 'badPassword');
  assert.equal(set('wifi', { ssid: 'á'.repeat(17) }).errors.ssid, 'badSSID');
  assert.ok(!set('wifi', { security: 'nopass', pass: 'DEMO ONLY' }).payload.includes('DEMO ONLY'));
  assert.equal(set('text', { text: '  Café\n  😀 ' }).payload, '  Café\n  😀 ');
  assert.equal(
    set('email', { subject: 'Sí & no', body: 'a\nb' }).payload,
    'mailto:prisma@example.org?subject=S%C3%AD%20%26%20no&body=a%0D%0Ab',
  );
  for (const url of [
    'data:text/plain,test',
    'https:/example.org',
    'https://a@b.test/',
    'ftp://example.org',
    'javascript:void(0)',
  ])
    assert.equal(set('url', { url }).errors.url, 'badUrl');
  assert.equal(set('text', { text: 'é'.repeat(601) }).errors.text, 'tooLong');
});
test('CSV handles BOM, CRLF, embedded quotes, separators and empty cells', () => {
  const content = 'Árbol "1", música;\nCanal 2';
  const doc = read(
    csvText([
      ['alias', 'value', 'type'],
      ['demo', content, 'text'],
    ]),
  );
  assert.equal(doc.data[0][1], content);
  const semi = read('Identificador;Contenido;Tipo\r\núnico;"a;b";texto\r\n');
  assert.equal(semi.delimiter, ';');
  const map = autoMap(semi.headers);
  assert.equal(mapOK(map), false);
  map.alias = 0;
  assert.ok(mapOK(map));
  const items = mapRows(semi, map);
  assert.equal(encodeDraft(items[0].draft).payload, 'a;b');
  assert.equal(read('id\turl\nfoo\thttps://example.org').delimiter, '\t');
  assert.equal(parse('alias,value\n1,"broken'), 'syntaxFile');
  assert.equal(parse('id,id\n1,x'), 'headerFile');
  assert.equal(parse('id,url\n1,x,y'), 'shapeFile');
  assert.equal(parse('a,b\n'), 'emptyFile');
  assert.equal(parse('a,b\n' + 'x,y\n'.repeat(251)), 'sizeFile');
  assert.equal(parse('a,b\nx,\0\n'), 'encodingFile');
});
test('mixed example validates, preserves source rows and distinguishes duplicate, stored and malformed', () => {
  const parsed = read(example());
  const rows = mapRows(parsed, autoMap(parsed.headers));
  const report = validateRows(rows, seedCodes());
  assert.deepEqual(
    report.filter((r) => r.issue).map((r) => [r.idx, r.issue, r.duplicateOf]),
    [
      [4, 'badUrl', undefined],
      [5, 'duplicate', 1],
      [8, 'duplicate', 2],
    ],
  );
  assert.deepEqual(
    report.filter((r) => r.status === 'ready').map((r) => r.idx),
    [1, 2, 3, 6, 7, 9, 10],
  );
  const saved = rows.map((r) => (r.idx === 1 ? { ...r, saved: 101 } : r));
  assert.equal(validateRows(saved, seedCodes()).filter((r) => r.status === 'ready').length, 6);
  assert.equal(validateRows(saved, seedCodes())[4].issue, 'duplicate');
  const clean = read(example(false));
  assert.equal(
    validateRows(mapRows(clean, autoMap(clean.headers)), seedCodes()).filter((r) => r.status === 'ready')
      .length,
    10,
  );
});
test('CSV normalization, exclusions and invalid type or missing primary field', () => {
  const doc = read(
    'Alias,Typ,Wert\ncafé,Text,café\nCAFÉ,text,z\ncadeau,xxx,broken\nout,contact,\nvideo,geo,"40.1,2.2"',
  );
  const out = mapRows(doc, autoMap(doc.headers));
  const list = validateRows(out, []);
  assert.equal(list[1].issue, 'duplicate');
  assert.equal(list[2].issue, 'unknownType');
  assert.equal(list[3].issue, 'required');
  assert.equal(list[4].payload, 'geo:40.1,2.2');
  out[0].skip = true;
  assert.equal(validateRows(out, [])[1].status, 'ready');
  assert.equal(mapOK({ alias: 0, value: 0 }), false);
});
test('A4 and Letter grid, margins, marks, skip and copy order', () => {
  for (const paper of ['A4', 'Letter'] as const)
    for (const size of [22, 38, 53, 70])
      for (const labels of [true, false])
        for (const margin of [4, 10, 25]) {
          const s = { ...initial, paper, size, margin, labels, offset: 3, copies: 2 };
          const grid = layout(s, 28);
          let n = 0;
          for (let p = 0; p < grid.pages; p++) {
            const cells = cellsAt(grid, p);
            assert.ok(cells.length > 0);
            assert.ok(marksAt(grid, p).length > 0);
            for (const c of cells) {
              assert.equal(c.number, Math.floor(n++ / 2));
              assert.ok(c.qx >= margin + 3.99 && c.qy >= margin + 3.99);
              assert.ok(
                c.x + grid.cellW <= grid.width - margin + 0.001 &&
                  c.y + grid.cellH <= grid.height - margin + 0.001,
              );
            }
          }
          assert.equal(n, 56);
        }
  assert.equal(layout(initial, 28).capacity, 20);
  assert.equal(layout({ ...initial, paper: 'Letter' }, 28).capacity, 16);
  assert.equal(marksAt(layout({ ...initial, marks: false }, 4), 0).length, 0);
});
test('dense symbols trigger size guidance. Exports omit raw payload text', () => {
  const payload = set('text', { text: 'sample-private '.repeat(65) }).payload;
  const m = symbols([{ ...seedCodes()[0], payload }]);
  assert.ok(suggested(m) > 38 && suggested(m) <= 70);
  assert.ok(!svgFor(payload).includes('sample-private'));
});

test('PDF placement preserves symbol size with a consistent print grid at 300 dpi', () => {
  for (const paper of ['A4', 'Letter'] as const) {
    const grid = layout({ ...initial, paper }, 250);
    for (const c of cellsAt(grid, 0)) {
      for (const mm of [c.qx, c.qy]) {
        const origin = printOrigin(mm);
        const dot = origin * dotsPerMM;
        assert.ok(Math.abs(dot - Math.round(dot)) < 1e-10);
        assert.ok(Math.abs(origin - mm) <= 0.5 / dotsPerMM + 1e-10);
      }
      assert.ok(printOrigin(c.qx) + grid.settings.size < c.x + grid.cellW);
      assert.ok(printOrigin(c.qy) + grid.settings.size < c.base);
    }
  }
});

import QR from 'qrcode';
import { randomHex } from '../lib/random';
export const kinds = ['event', 'contact', 'location', 'url', 'wifi', 'email', 'text'] as const;
export type Kind = (typeof kinds)[number];
// Campaign keys cannot collide with the selection and batch views.
export type Campaign = `c:${string}`;
export const group = (s = ''): Campaign => `c:${s}`;
export const campaignName = (s: Campaign) => s.slice(2);
export function themeFor(c: Campaign) {
  const name = campaignName(c).toLowerCase();
  let n = 0;
  for (const char of name) n = (Math.imul(n, 31) + char.codePointAt(0)!) >>> 0;
  return (['prisma', 'nube', 'oliva', 'lumo'] as const)[n % 4];
}
export const fields = [
  'title',
  'place',
  'start',
  'end',
  'zone',
  'note',
  'name',
  'surname',
  'org',
  'phone',
  'email',
  'address',
  'lat',
  'lon',
  'url',
  'ssid',
  'security',
  'pass',
  'subject',
  'body',
  'text',
] as const;
export type Field = (typeof fields)[number];
export type Values = Partial<Record<Field, string>>;
export interface Draft {
  kind: Kind;
  values: Values;
  uid: string;
  created: string;
}
export type Code = {
  alias: string;
  id: number;
  key: string;
  revision: string;
  campaign: Campaign;
  payload: string;
  kind: Kind | 'dynamic';
  inactive?: boolean;
  source?: number;
  batch?: number;
};
export type Problem =
  | 'required'
  | 'badDate'
  | 'badTime'
  | 'ambiguous'
  | 'order'
  | 'badMail'
  | 'badPhone'
  | 'badUrl'
  | 'badZone'
  | 'badLat'
  | 'badLon'
  | 'badSecurity'
  | 'tooLong'
  | 'badPassword'
  | 'badSSID'
  | 'badChar';
export type Issue = Partial<Record<Field, Problem>>;
export const zones = [
  'Europe/Madrid',
  'Atlantic/Canary',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Mexico_City',
  'America/Bogota',
  'America/Argentina/Buenos_Aires',
  'America/Los_Angeles',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
];
export const locations = [
  { place: 'València · Plaça de la Reina', lat: '39.4749', lon: '-0.3755' },
  { place: 'Madrid · Puerta del Sol', lat: '40.4169', lon: '-3.7035' },
  { place: 'Paris · Tour Eiffel', lat: '48.8584', lon: '2.2945' },
  { place: 'Berlin · Brandenburger Tor', lat: '52.5163', lon: '13.3777' },
  { place: 'London · Tower Bridge', lat: '51.5055', lon: '-0.0754' },
];
export function isKind(input?: string | null): input is Kind {
  return kinds.includes(input as Kind);
}
export function makeDraft(kind: Kind, values: Values): Draft {
  return {
    kind,
    values,
    uid: randomHex(10),
    created: utcStamp(Date.now()),
  };
}
export const defaults: Record<Kind, Values> = {
  event: {
    title: 'Prisma Live 2027',
    place: 'La Marina, València',
    start: '2027-06-19T18:30',
    end: '2027-06-19T23:00',
    zone: 'Europe/Madrid',
  },
  contact: {
    name: 'Inés',
    surname: 'Núñez',
    org: 'Atlas Studio',
    email: 'ines@example.org',
    phone: '+1 202 555 0148',
    address: 'Carrer de la Música, 28, 2º A, València',
  },
  location: { ...locations[0] },
  url: { url: 'https://example.org/prisma' },
  wifi: { ssid: 'Prisma · Demo', security: 'nopass', pass: '' },
  email: { email: 'prisma@example.org', subject: 'Prisma Live 2027' },
  text: { text: 'Prisma Live 2027 · La Marina, València\n19.06.2027 · 18:30' },
};
export function emptyValues(kind: Kind): Values {
  if (kind === 'wifi') return { security: 'WPA' };
  if (kind === 'event') return { zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
  return {};
}
export function initialDrafts(example = false) {
  return Object.fromEntries(
    kinds.map((k) => [k, makeDraft(k, example ? { ...defaults[k] } : emptyValues(k))]),
  ) as Record<Kind, Draft>;
}
export const keyOf: Record<Kind, Field> = {
  event: 'title',
  contact: 'name',
  location: 'lat',
  url: 'url',
  wifi: 'ssid',
  email: 'email',
  text: 'text',
};
export const byKind: Record<Kind, Field[]> = {
  event: ['title', 'place', 'start', 'end', 'zone', 'note'],
  contact: ['name', 'surname', 'org', 'phone', 'email', 'address'],
  location: ['place', 'lat', 'lon'],
  url: ['url'],
  wifi: ['ssid', 'security', 'pass'],
  email: ['email', 'subject', 'body'],
  text: ['text'],
};
const encoder = new TextEncoder();
const bytes = (s: string) => encoder.encode(s).length;
function utcStamp(ts: number) {
  return new Date(ts).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}
const zoneCache = new Map<string, Intl.DateTimeFormat>();
function clock(zone: string) {
  let fmt = zoneCache.get(zone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    if (zoneCache.size > 40) zoneCache.clear();
    zoneCache.set(zone, fmt);
  }
  return fmt;
}
function wallAt(ts: number, zone: string) {
  const parts = Object.fromEntries(
    clock(zone)
      .formatToParts(ts)
      .map((p) => [p.type, p.value]),
  );
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
}
// Map a local wall time to precisely one instant. A spring gap has none, a fall fold has two.
export function instant(raw: string, zone: string): number | Problem {
  if (!/^(?:19|20|21)\d\d-\d\d-\d\dT\d\d:\d\d$/.test(raw)) return 'badDate';
  const wall = Date.parse(raw + ':00Z');
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 16) !== raw) return 'badDate';
  try {
    const offsets = new Set(
      [-1, 0, 1].map((n) => {
        const moment = wall + n * 86400000;
        return wallAt(moment, zone) - moment;
      }),
    );
    const hits = Array.from(offsets)
      .map((off) => wall - off)
      .filter((t) => wallAt(t, zone) === wall);
    return hits.length === 1 ? hits[0] : hits.length ? 'ambiguous' : 'badTime';
  } catch {
    return 'badZone';
  }
}
export function tzOffset(ts: number, zone: string) {
  const mins = Math.round((wallAt(ts, zone) - ts) / 60000);
  return (
    'UTC' +
    (mins < 0 ? '−' : '+') +
    String(Math.floor(Math.abs(mins) / 60)).padStart(2, '0') +
    ':' +
    String(Math.abs(mins) % 60).padStart(2, '0')
  );
}
export function fold(line: string) {
  let count = 0,
    output = '';
  for (const c of line) {
    const n = bytes(c);
    if (count + n > 75) {
      output += '\r\n ';
      count = 1;
    }
    output += c;
    count += n;
  }
  return output;
}
const records = (lines: string[]) => lines.filter(Boolean).map(fold).join('\r\n') + '\r\n';
const esc = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\r\n?|\n/g, '\\n');
const wifi = (s: string) => s.replace(/[\\;,":]/g, '\\$&');
const emailValid = (s: string) => /^[a-z0-9.!$'+_~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(s);
export const coordinate = (raw: string) => raw.trim().replace(',', '.');
function coordOK(s: string, limit: number) {
  return /^[+-]?\d{1,3}(?:\.\d{1,9})?$/.test(coordinate(s)) && Math.abs(+coordinate(s)) <= limit;
}
function geoNumber(s: string) {
  return Number(coordinate(s)).toFixed(9).replace(/0+$/, '').replace(/\.$/, '');
}
export function encodeDraft({ kind, values: v, uid, created }: Draft) {
  const errors: Issue = {};
  const get = (f: Field) => (v[f] ?? '').trim();
  const need = (f: Field) => {
    if (!get(f)) errors[f] = 'required';
  };
  const opt = (prefix: string, f: Field) => (get(f) ? prefix + esc(get(f)) : '');
  const primary = keyOf[kind];
  need(primary);
  let payload = '',
    start: number | undefined,
    end: number | undefined;
  for (const f of byKind[kind]) {
    if (kind === 'wifi' && f === 'pass' && get('security') === 'nopass') continue;
    const value = v[f] || '';
    if (/[\uD800-\uDFFF]/u.test(value)) errors[f] = 'badChar';
    if (
      /\p{Cc}/u.test(value.replace(/[\r\n\t]/g, '')) ||
      (!['note', 'text', 'address', 'body'].includes(f) && /[\r\n\t]/.test(value))
    )
      errors[f] = 'badChar';
    if (bytes(value) > 1200) errors[f] = 'tooLong';
  }
  if ((kind === 'contact' || kind === 'email') && get('email') && !emailValid(get('email')))
    errors.email = 'badMail';
  switch (kind) {
    case 'event': {
      need('start');
      need('end');
      need('zone');
      if (get('zone'))
        try {
          clock(get('zone'));
        } catch {
          errors.zone = 'badZone';
        }
      if (!errors.zone) {
        const a = instant(get('start'), get('zone')),
          b = instant(get('end'), get('zone'));
        if (typeof a === 'string') errors.start ??= a;
        else start = a;
        if (typeof b === 'string') errors.end ??= b;
        else end = b;
        if (start !== undefined && end !== undefined) {
          if (end <= start) errors.end = 'order';
          payload = records([
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//QR-Forge//Studio//EN',
            'BEGIN:VEVENT',
            'UID:' + uid + '@qr.invalid',
            'DTSTAMP:' + created,
            'DTSTART:' + utcStamp(start),
            'DTEND:' + utcStamp(end),
            'SUMMARY:' + esc(get('title')),
            opt('LOCATION:', 'place'),
            opt('DESCRIPTION:', 'note'),
            'END:VEVENT',
            'END:VCALENDAR',
          ]);
        }
      }
      break;
    }
    case 'contact': {
      const phone = get('phone');
      if (phone && (!/^\+?[\d .()/-]+$/.test(phone) || !/^\d{5,18}$/.test(phone.replace(/\D/g, ''))))
        errors.phone = 'badPhone';
      payload = records([
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:' + esc(get('surname')) + ';' + esc(get('name')) + ';;;',
        'FN:' + esc([get('name'), get('surname')].filter(Boolean).join(' ')),
        opt('ORG:', 'org'),
        opt('TEL;TYPE=CELL:', 'phone'),
        opt('EMAIL:', 'email'),
        get('address') ? 'ADR;TYPE=WORK:;;' + esc(get('address')) + ';;;;' : '',
        'END:VCARD',
      ]);
      break;
    }
    case 'location': {
      need('lon');
      if (get('lat') && !coordOK(get('lat'), 90)) errors.lat = 'badLat';
      if (get('lon') && !coordOK(get('lon'), 180)) errors.lon = 'badLon';
      payload = 'geo:' + geoNumber(get('lat')) + ',' + geoNumber(get('lon'));
      break;
    }
    case 'url': {
      if (get('url'))
        try {
          const raw = get('url'),
            url = new URL(raw);
          if (!/^https?:\/\/[^/\\\s]/i.test(raw) || /[\s\\]/.test(raw) || url.username || url.password)
            errors.url = 'badUrl';
          payload = raw;
        } catch {
          errors.url = 'badUrl';
        }
      break;
    }
    case 'wifi': {
      const security = get('security'),
        pass = v.pass ?? '',
        ssid = v.ssid ?? '';
      if (!['WPA', 'nopass'].includes(security)) errors.security = 'badSecurity';
      if (bytes(ssid) > 32) errors.ssid = 'badSSID';
      if (security === 'WPA' && (bytes(pass) < 8 || bytes(pass) > 63)) errors.pass = 'badPassword';
      payload =
        'WIFI:T:' +
        security +
        ';S:' +
        wifi(ssid) +
        ';' +
        (security === 'WPA' ? 'P:' + wifi(pass) + ';' : '') +
        ';';
      break;
    }
    case 'email': {
      if (errors.subject || errors.body) break;
      const params = [
        ['subject', get('subject')],
        ['body', get('body').replace(/\r?\n/g, '\r\n')],
      ]
        .filter(([, s]) => s)
        .map(([prop, s]) => prop + '=' + encodeURIComponent(s))
        .join('&');
      payload = 'mailto:' + get('email') + (params ? '?' + params : '');
      break;
    }
    case 'text':
      payload = v.text ?? '';
  }
  if (bytes(payload) > 1200) errors[primary] = 'tooLong';
  return { payload: Object.keys(errors).length ? '' : payload, errors, start, end };
}
export type Graphic = { size: number; path: string; svgInset?: number };
export function matrix(payload: string): Graphic {
  return paths(QR.create(payload, { errorCorrectionLevel: 'M' }).modules);
}
export function paths(modules: QR.BitMatrix): Graphic {
  const { size } = modules;
  let path = '';
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size;) {
      if (!modules.get(y, x)) {
        x++;
        continue;
      }
      const a = x;
      while (x < size && modules.get(y, x)) x++;
      path += `M${a + 4} ${y + 4}h${x - a}v1h-${x - a}z`;
    }
  return { size: size + 8, path };
}
export const ref = (id: number) => 'QR-' + id.toString(36).toUpperCase().padStart(6, '0');
export const batchRef = (i: number) => 'CSV-' + i.toString(36).toUpperCase().padStart(6, '0');

// A new static ID carries a random batch reference and its 1-based source
// row. This lets a fresh library reconstruct index.csv without storing a
// filename or uploading unmapped CSV fields. Row 0 denotes a single code.
export function batchID() {
  return crypto.getRandomValues(new Uint32Array(1))[0] || 1;
}
export function importKey(batch = 0, row = 0) {
  const prefix = batch.toString(16).padStart(8, '0') + row.toString(16).padStart(2, '0');
  const random = randomHex(11);
  return 'b-' + prefix + random;
}
export function originOf(key: string) {
  if (!/^b-[0-9a-f]{32}$/.test(key)) return {};
  const batch = parseInt(key.slice(2, 10), 16);
  const source = parseInt(key.slice(10, 12), 16);
  return batch && source && source <= 250 ? { batch, source } : {};
}
export function referenceID(key: string) {
  let n = 2166136261;
  for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0 || 1;
}

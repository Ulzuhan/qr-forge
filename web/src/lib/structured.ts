import { randomHex } from './random';
import type { Values, Draft } from '../workshop/model';

export type StructuredKind = 'contact' | 'event' | 'location';
export function structured(kind?: string | null): kind is StructuredKind {
  return kind === 'contact' || kind === 'event' || kind === 'location';
}

function parts(raw: string) {
  const map = new Map<string, string>();
  for (const line of raw.replace(/\r\n /g, '').split('\r\n')) {
    const i = line.indexOf(':');
    if (i > 0) map.set(line.substring(0, i), line.substring(i + 1));
  }
  return map;
}
function decode(text = '') {
  return text.replace(/\\([n\\;,])/g, (_, v) => (v === 'n' ? '\n' : v));
}
export function structuredLabel(kind: StructuredKind, raw: string) {
  if (kind === 'location') return raw.startsWith('geo:') ? raw.slice(4).replace(',', ', ') : '';
  return decode(parts(raw).get(kind === 'event' ? 'SUMMARY' : 'FN'));
}
const asInput = (s: string) => s.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)00Z$/, '$1-$2-$3T$4:$5');

// The QR stores UTC instants, not a guess about the original time zone.
// A metadata-only save never goes through this conversion.
export function readStructured(kind: StructuredKind, raw: string): Partial<Draft> & { values: Values } {
  if (kind === 'location') {
    const [lat, lon] = raw.slice(4).split(',');
    return { values: { lat, lon } };
  }
  const data = parts(raw);
  const get = (key: string) => decode(data.get(key));
  if (kind === 'event')
    return {
      uid: get('UID').split('@')[0],
      created: get('DTSTAMP'),
      values: {
        title: get('SUMMARY'),
        place: get('LOCATION'),
        note: get('DESCRIPTION'),
        zone: 'UTC',
        start: asInput(get('DTSTART')),
        end: asInput(get('DTEND')),
      },
    };
  const name = /^((?:[^;\\]|\\.)*);((?:[^;\\]|\\.)+);;;$/.exec(data.get('N') ?? '');
  return {
    values: {
      name: decode(name?.[2]),
      surname: decode(name?.[1]),
      org: get('ORG'),
      phone: get('TEL;TYPE=CELL'),
      email: get('EMAIL'),
      address: decode(data.get('ADR;TYPE=WORK')?.slice(2, -4)),
    },
  };
}

export function copyEvent(raw: string) {
  const uid = randomHex(10);
  const created = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  return raw
    .replace(/\r\nUID:[^\r]+/, '\r\nUID:' + uid + '@qr.invalid')
    .replace(/\r\nDTSTAMP:[^\r]+/, '\r\nDTSTAMP:' + created);
}

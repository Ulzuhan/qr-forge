import {
  batchID,
  importKey,
  makeDraft,
  encodeDraft,
  keyOf,
  byKind,
  type Field,
  type Kind,
  type Code,
  type Values,
  type Draft,
  type Problem,
  kinds,
} from './model';
export const columns = [
  'alias',
  'type',
  'value',
  'surname',
  'org',
  'phone',
  'email',
  'address',
  'place',
  'start',
  'end',
  'zone',
  'note',
  'lon',
  'subject',
  'body',
  'security',
  'pass',
] as const;
export type Column = (typeof columns)[number];
export type Mapping = Partial<Record<Column, number>>;
export type CSV = { headers: string[]; data: string[][]; delimiter: string };
export type ParseError =
  'emptyFile' | 'sizeFile' | 'syntaxFile' | 'headerFile' | 'shapeFile' | 'encodingFile';
export const maxBytes = 512 * 1024;
export const maxRows = 250;
const clean = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[ _.-]/g, '');
export function parse(source: string): CSV | ParseError {
  const raw = source.replace(/^\uFEFF/, '');
  if (raw.length > maxBytes) return 'sizeFile';
  if (!raw.trim()) return 'emptyFile';
  if (raw.includes('\0') || raw.includes('\uFFFD')) return 'encodingFile';
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const c of raw) {
    if (c === '"') quoted = !quoted;
    if (!quoted && /[\n\r]/.test(c)) break;
    if (!quoted && Object.hasOwn(counts, c)) counts[c]++;
  }
  const delimiter = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const rows: string[][] = [];
  let row: string[] = [],
    value = '',
    after = false;
  quoted = false;
  for (let i = 0; i <= raw.length; i++) {
    const c = i === raw.length ? '\n' : raw[i];
    if (quoted) {
      if (c === '"') {
        if (raw[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          after = true;
        }
      } else value += c;
    } else if (c === delimiter || c === '\r' || c === '\n') {
      row.push(value);
      value = '';
      after = false;
      if (row.length > 40) return 'sizeFile';
      if (c !== delimiter) {
        if (row.some((s) => s.trim())) rows.push(row);
        if (rows.length > maxRows + 1) return 'sizeFile';
        row = [];
        if (c === '\r' && raw[i + 1] === '\n') i++;
      }
    } else if (c === '"') {
      if (value || after) return 'syntaxFile';
      quoted = true;
    } else if (after) return 'syntaxFile';
    else value += c;
  }
  if (quoted) return 'syntaxFile';
  if (rows.length < 2) return 'emptyFile';
  const headers = rows[0].map((h) => h.trim());
  if (
    headers.length < 2 ||
    headers.some((h) => !h || h.length > 72) ||
    new Set(headers.map(clean)).size !== headers.length
  )
    return 'headerFile';
  const data = rows.slice(1);
  for (const r of data) {
    if (r.length > headers.length) return 'shapeFile';
    while (r.length < headers.length) r.push('');
  }
  return { headers, data, delimiter };
}
const synonyms: Record<Column, string[]> = {
  alias: ['slug', 'id', 'code', 'etiqueta', 'kürzel', 'referencia', 'référence'],
  type: ['tipo', 'kind', 'typ', 'format', 'formato'],
  value: [
    'valor',
    'contenido',
    'destination',
    'destino',
    'valeur',
    'contenu',
    'inhalt',
    'wert',
    'url',
    'link',
    'enlace',
    'lien',
    'web',
    'title',
    'título',
    'name',
    'nombre',
    'text',
    'ssid',
    'lat',
    'latitude',
    'latitud',
    'email',
  ],
  surname: ['lastname', 'apellido', 'apellidos', 'nom', 'nachname'],
  org: ['empresa', 'company', 'organisation', 'organization', 'firma'],
  phone: ['tel', 'teléfono', 'telefon', 'téléphone'],
  email: ['correo', 'mail'],
  address: ['direccion', 'adresse'],
  place: ['lugar', 'lieu', 'location', 'ort'],
  start: ['inicio', 'debut', 'beginn', 'starts'],
  end: ['fin', 'ende', 'ends'],
  zone: ['timezone', 'zona', 'zonahoraria', 'fuseau', 'zeitzone'],
  note: ['notes', 'nota', 'description', 'beschreibung'],
  lon: ['lng', 'longitude', 'longitud', 'längengrad'],
  subject: ['asunto', 'objet', 'betreff'],
  body: ['message', 'mensaje', 'nachricht'],
  security: ['seguridad', 'sécurité', 'sicherheit'],
  pass: ['password', 'clave', 'motdepasse', 'passwort'],
};
export function autoMap(headers: string[]): Mapping {
  const keys = headers.map(clean),
    map: Mapping = {};
  for (const k of columns) {
    const idx = keys.indexOf(k);
    if (idx !== -1) map[k] = idx;
  }
  for (const k of columns)
    if (map[k] === undefined) {
      for (const s of synonyms[k]) {
        const idx = keys.indexOf(clean(s));
        if (idx !== -1 && !Object.values(map).includes(idx)) {
          map[k] = idx;
          break;
        }
      }
    }
  if (map.value === undefined && map.email !== undefined && headers.length <= 3) {
    map.value = map.email;
    delete map.email;
  }
  return map;
}
export function mapOK(map: Mapping) {
  const values = Object.values(map).filter((n) => n !== undefined);
  return map.alias !== undefined && map.value !== undefined && values.length === new Set(values).size;
}
const typeAliases: Record<Kind, string[]> = {
  event: ['evento', 'calendar', 'ical', 'événement', 'termin', 'veranstaltung'],
  url: ['web', 'link', 'lien', 'enlace'],
  contact: ['contacto', 'vcard', 'kontakt'],
  location: ['ubicacion', 'geo', 'map', 'mapa', 'ort', 'standort', 'lieu', 'position'],
  text: ['texto', 'texte'],
  wifi: ['wlan'],
  email: ['mail', 'correo', 'courriel', 'mailto'],
};
export function kindFor(s: string) {
  return kinds.find((k) => k === clean(s) || typeAliases[k].some((name) => clean(name) === clean(s)));
}
export type RecordRow = {
  idx: number;
  key: string;
  rejected?: 'exists' | 'invalidRow' | 'conflictRow';
  alias: string;
  draft: Draft;
  unknown?: string;
  skip?: boolean;
  saved?: number;
};
export function mapRows(csv: CSV, map: Mapping, fallback: Kind = 'url'): RecordRow[] {
  const batch = batchID();
  return csv.data.map((r, i) => {
    const get = (f: Column) => r[map[f] ?? -1] ?? '';
    const raw = get('type').trim(),
      k = map.type === undefined ? fallback : kindFor(raw);
    const kind = k ?? fallback,
      primary = keyOf[kind],
      values: Values = {};
    for (const f of byKind[kind])
      if (f !== primary && columns.includes(f as Column)) {
        const s = get(f as Column);
        if (s) values[f] = s;
      }
    values[primary] = get('value');
    if (kind === 'event')
      for (const p of ['start', 'end'] as const)
        if (values[p]) values[p] = values[p]?.trim().replace(' ', 'T');
    if (kind === 'location' && !values.lon) {
      const [a, b, ...rest] = get('value')
        .trim()
        .replace(/^geo:/i, '')
        .split(/\s*[,;]\s*/);
      if (!rest.length && b) {
        values.lat = a;
        values.lon = b;
      }
    }
    if (kind === 'wifi' && !values.security) values.security = values.pass ? 'WPA' : 'nopass';
    return {
      idx: i + 1,
      key: importKey(batch, i + 1),
      alias: get('alias').trim(),
      draft: makeDraft(kind, values),
      unknown: k ? undefined : raw,
    };
  });
}
export type RowError =
  'invalidRow' | 'conflictRow' | Problem | 'badAlias' | 'duplicate' | 'exists' | 'unknownType';
export type RowResult = RecordRow & {
  issue?: RowError;
  field?: Field;
  payload: string;
  duplicateOf?: number;
  status: 'skip' | 'ready' | 'problem' | 'saved';
};
export const aliasKey = (s: string) => s.trim().normalize('NFKC').toLowerCase();
export function validateRows(rows: RecordRow[], codes: Code[]): RowResult[] {
  const existing = new Set(codes.map((c) => aliasKey(c.alias))),
    seen = new Map<string, number>();
  for (const row of rows) if (row.saved) seen.set(aliasKey(row.alias), row.idx);
  return rows.map((row) => {
    const { payload, errors } = encodeDraft(row.draft),
      key = aliasKey(row.alias);
    const field = Object.keys(errors)[0] as Field | undefined;
    let issue: RowError | undefined;
    const duplicateOf = seen.get(key);
    if (!row.skip && !row.saved) {
      if (row.rejected) issue = row.rejected;
      else if (!/^[\p{L}\d][\p{L}\p{M}\d_-]{0,59}$/u.test(key)) issue = 'badAlias';
      else if (duplicateOf !== undefined) issue = 'duplicate';
      else if (existing.has(key)) issue = 'exists';
      else if (row.unknown !== undefined) issue = 'unknownType';
      else if (field) issue = errors[field];
      if (!issue) seen.set(key, row.idx);
    }
    return {
      ...row,
      payload,
      issue,
      duplicateOf,
      field,
      status: row.saved ? 'saved' : row.skip ? 'skip' : issue ? 'problem' : 'ready',
    };
  });
}
export function csvText(rows: (string | number)[][]) {
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((v) => (/[",\r\n;]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v)))
          .join(','),
      )
      .join('\r\n') +
    '\r\n'
  );
}
const hdr = ['alias', 'type', 'value', 'surname', 'org', 'email', 'place', 'start', 'end', 'zone', 'lon'];
export function example(mixed = true) {
  const data = [
    [
      'prisma-live',
      'event',
      'Prisma Live 2027',
      '',
      '',
      '',
      'La Marina, València',
      '2027-06-19T18:30',
      '2027-06-19T23:00',
      'Europe/Madrid',
    ],
    ['atlas-ines', 'contact', 'Inés', 'Núñez', 'Atlas Studio', 'ines@example.org'],
    ['puerta-sur', 'location', '39.4749', '', '', '', 'València', '', '', '', '-0.3755'],
    ['prisma-map', 'url', mixed ? 'htps://example.org/map' : 'https://example.org/map'],
    [mixed ? 'Prisma-Live' : 'prisma-web', 'url', 'https://example.org/live'],
    ['atlas-studio', 'email', 'atlas@example.org'],
    ['pase-01', 'text', 'Prisma Live · A-01\nValència'],
    [mixed ? 'atlas-ines' : 'oliva-02-web', 'url', 'https://example.org/oliva'],
    ['prisma-play', 'url', 'https://example.org/play'],
    ['prisma-wifi', 'wifi', 'Prisma Demo'],
  ];
  return csvText([hdr, ...data.map((r) => hdr.map((_, i) => r[i] ?? ''))]);
}

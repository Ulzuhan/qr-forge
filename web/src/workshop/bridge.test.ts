import { test, afterEach, vi, expect } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { copyEvent, structuredLabel, readStructured } from '../lib/structured';
import {
  group,
  campaignName,
  makeDraft,
  defaults,
  encodeDraft,
  originOf,
  importKey,
  referenceID,
  ref,
  type Code,
} from './model';
import { freeID, current, saveChunk } from './api';
import { archive, symbols } from './print';

afterEach(() => vi.unstubAllGlobals());

function entry(): Code {
  const key = importKey(0x4a5f6c8d, 250);
  return {
    key,
    id: referenceID(key),
    revision: 'a'.repeat(64),
    alias: 'Confidencial',
    kind: 'text',
    campaign: group('batch'),
    payload: 'Sample only',
    ...originOf(key),
  };
}
test('structured labels do not disclose extra fields and values survive a clone', () => {
  for (const kind of ['contact', 'event', 'location'] as const) {
    const draft = makeDraft(kind, { ...defaults[kind] });
    if (kind === 'contact') {
      draft.values.name = 'Paz; Águeda';
      draft.values.surname = 'López, Fabra';
      draft.values.address = 'Línea 1\nNº 2, ' + 'ñoño; '.repeat(14) + 'piso 2';
      draft.values.phone = '+1 202 555 0132';
    }
    if (kind === 'event') {
      draft.values.title = String.raw`Clase; música, arte \n`;
      draft.values.note = 'Aula privada.\nLlevar acreditación.';
    }
    const { payload } = encodeDraft(draft);
    expect(payload).toBeTruthy();
    const value = readStructured(kind, payload);
    expect(encodeDraft({ ...draft, ...value }).payload).toBe(payload);
    const label = structuredLabel(kind, payload);
    if (kind === 'contact') expect(label).toBe('Paz; Águeda López, Fabra');
    if (kind === 'event') {
      expect(label).toBe(draft.values.title);
      const other = readStructured(kind, copyEvent(payload));
      expect(other.uid).not.toBe(draft.uid);
      expect(other.values).toEqual(value.values);
    }
  }
});
test('import references keep original order metadata without encoding a filename or a title', () => {
  const row = entry();
  expect(row.key).toMatch(/^b-[a-f0-9]{32}$/);
  expect(originOf(row.key)).toEqual({ source: 250, batch: 0x4a5f6c8d });
  expect(originOf(importKey())).toEqual({});
  expect(originOf('old-short-link')).toEqual({});
  expect(originOf(importKey(2, 251))).toEqual({});
  expect(importKey(2, 1)).not.toBe(importKey(2, 1));
  expect(campaignName(group('selection'))).toEqual('selection');
  expect(group('batch')).not.toEqual('batch');
  const used = new Set([row.id]);
  expect(freeID(row.key, used)).not.toEqual(row.id);
  expect(used.size).toBe(2);
});
test('ZIP contains a neutral index and one decodable vector per unique reference', async () => {
  const rows = [entry(), entry()];
  const files = unzipSync(await archive(rows, symbols(rows)));
  expect(Object.keys(files).sort()).toEqual(['index.csv', ...rows.map((c) => ref(c.id) + '.svg')].sort());
  const index = strFromU8(files['index.csv']);
  for (const q of rows) {
    expect(index).toContain(ref(q.id) + '.svg');
    expect(index).toContain(',250,');
    expect(strFromU8(files[ref(q.id) + '.svg'])).toContain('<path');
    for (const privateValue of [q.key, q.alias, q.payload, q.revision])
      expect(index).not.toContain(privateValue);
  }
});
test('the browser sends just the selected data, checks the owner and refuses partial receipts', async () => {
  const q = entry();
  const api = vi.fn().mockResolvedValueOnce(Response.json({ results: [], retryAfter: 0 }));
  vi.stubGlobal('fetch', api);
  await expect(saveChunk('atlas', group('batch'), [q])).rejects.toThrow('Incomplete response');
  const [route, options] = api.mock.calls[0];
  expect(route).toEqual('/api/library/import');
  expect(options.headers['X-QR-Owner']).toBe('atlas');
  expect(JSON.parse(options.body)).toEqual({
    campaign: 'batch',
    single: false,
    items: [{ id: q.key, title: q.alias, kind: q.kind, payload: q.payload }],
  });
});
test('a stale print selection never authorizes an export', async () => {
  const q = entry();
  const api = vi.fn().mockResolvedValueOnce(Response.json({ results: [{ id: q.key, result: 'changed' }] }));
  vi.stubGlobal('fetch', api);
  await expect(current('atlas', [q])).rejects.toMatchObject({ status: 412 });
  const [route, options] = api.mock.calls[0];
  expect(route).toBe('/api/library/batch');
  expect(JSON.parse(options.body)).toEqual({
    op: 'download',
    apply: false,
    items: [{ id: q.key, revision: q.revision }],
  });
  await expect(current('atlas', [])).rejects.toMatchObject({ status: 412 });
});

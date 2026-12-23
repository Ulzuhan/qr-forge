import { ApiError, pedir } from '../lib/api';
import { batch, readLibrary } from '../library/api';
import { campaignName, group, originOf, referenceID, type Campaign, type Code } from './model';
import type { Key } from './i18n';

export async function loadCodes(base: string, owner: string, signal: AbortSignal) {
  const library = await readLibrary(base, signal);
  if (!owner || library.account !== owner) throw new ApiError('Account changed', 403);
  const allocated = new Set<number>();
  return library.items.map((q): Code => {
    const id = freeID(q.id, allocated);
    return {
      id,
      key: q.id,
      revision: q.v,
      alias: q.title,
      kind: q.kind,
      campaign: group(q.campaign),
      payload: q.printed,
      inactive: q.kind === 'dynamic' && (q.paused || (!!q.expires && q.expires <= Date.now())),
      ...(q.kind === 'dynamic' ? {} : originOf(q.id)),
    };
  });
}

// IDs on the sheet are opaque references, never database identifiers. Resolve
// even a hash collision before preparing the archive to avoid overwriting a file.
export function freeID(key: string, allocated: Set<number>) {
  let id = referenceID(key);
  while (allocated.has(id)) id = (id + 1) >>> 0 || 1;
  allocated.add(id);
  return id;
}
export function problem(error: unknown): Key {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) return 'accountChanged';
    if (error.status === 412) return 'outdated';
    if (error.status === 400 || error.status === 413) return 'invalidRow';
  }
  return 'connection';
}

type Outcome = 'saved' | 'invalid' | 'exists' | 'conflict' | 'rate' | 'quota';
type Reply = { results: { id: string; result: Outcome; revision?: string }[]; retryAfter: number };
export async function saveChunk(owner: string, campaign: Campaign, codes: Code[], single = false) {
  const reply = await pedir<Reply>('/api/library/import', {
    method: 'POST',
    headers: { 'X-QR-Owner': owner },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      campaign: campaignName(campaign),
      single,
      items: codes.map((c) => ({
        id: c.key,
        kind: c.kind,
        payload: c.payload,
        title: c.alias,
      })),
    }),
  });
  if (
    reply.results.length !== codes.length ||
    reply.results.some(
      (x, i) =>
        x.id !== codes[i].key ||
        !['saved', 'invalid', 'exists', 'conflict', 'rate', 'quota'].includes(x.result) ||
        (x.result === 'saved' && !/^[a-f0-9]{64}$/.test(x.revision ?? '')),
    )
  )
    throw new Error('Incomplete response');
  if (reply.results.some((r) => r.result === 'saved') && typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel('qrforge.library');
    channel.postMessage('refresh');
    channel.close();
  }
  return reply;
}

export async function current(owner: string, codes: Code[]) {
  const status = await batch(
    {
      account: owner,
      refs: codes.map((c) => ({ id: c.key, v: c.revision })),
    },
    { op: 'download' },
    false,
    AbortSignal.timeout(20000),
  );
  if (!codes.length || status.some((x) => x.result !== 'ok')) throw new ApiError('Selection changed', 412);
}
export function saveProblem(result: Outcome): Key {
  switch (result) {
    case 'exists':
      return 'exists';
    case 'quota':
      return 'quota';
    case 'rate':
      return 'rate';
    case 'conflict':
      return 'conflictRow';
    default:
      return 'invalidRow';
  }
}

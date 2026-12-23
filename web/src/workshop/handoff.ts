import { randomHex } from '../lib/random';
import type { Target } from '../library/model';

// Only owner-bound revision handles cross the full-page navigation. Do not
// put private slugs, campaign names, titles or QR contents in the query.
export function printSelection(target: Target) {
  const key = randomHex(16);
  try {
    sessionStorage.setItem('qr:print:' + key, JSON.stringify({ ...target, until: Date.now() + 5 * 60000 }));
  } catch {
    /* A missing handoff must yield an empty selection, never the entire library. */
  }
  location.assign('/studio/codes?tab=print#pick=' + key);
}
export function readSelection(owner: string): Target['refs'] | undefined {
  const key = new URLSearchParams(location.hash.slice(1)).get('pick');
  if (!key) return;
  try {
    const previous = history.state?.selection;
    const target = previous ?? JSON.parse(sessionStorage.getItem('qr:print:' + key) ?? 'null');
    sessionStorage.removeItem('qr:print:' + key);
    if (target?.account === owner && target.until > Date.now() && Array.isArray(target.refs)) {
      history.replaceState({ ...history.state, selection: target }, '', location.href);
      return target.refs;
    }
  } catch {
    /* private storage unavailable */
  }
  return [];
}

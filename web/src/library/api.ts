import { ApiError, pedir, type QrConCuenta } from "../lib/api";
import { printedValue, targetOf } from "../lib/payload";
import type { Style } from "../studio/art";
import { sceneFor } from "./colors";
import {
  type Change,
  type Folder,
  type Item,
  type Library,
  type Ref,
  type Report,
  type Target,
  words,
} from "./model";

type Entry = QrConCuenta & {
  library: {
    folderId: string;
    tags: string[];
    favorite: boolean;
    revision: string;
  };
};
type Snapshot = { owner: string; folders: Folder[]; qrs: Entry[] };

export async function readLibrary(
  base: string,
  signal?: AbortSignal,
  expectedOwner?: string,
): Promise<Library> {
  const { owner, folders, qrs } = await pedir<Snapshot>("/api/library", {
    signal,
    headers: expectedOwner ? { "X-QR-Owner": expectedOwner } : {},
    cache: "no-store",
  });
  return {
    account: owner,
    folders,
    items: qrs.map((q): Item => ({
      id: q.id,
      revision: q.revision!,
      v: q.library.revision,
      hasDesign: !!q.hasDesign,
      title: q.title,
      description: q.description,
      campaign: q.campaign ?? "",
      kind: q.type === "dynamic" ? "dynamic" : (q.staticKind ?? "text"),
      printed: printedValue(q, base),
      url: targetOf(q),
      raw: q.staticPayload ?? "",
      folder: q.library.folderId,
      star: q.library.favorite,
      tags: q.library.tags,
      scans: q.scanCount,
      created: Date.parse(q.createdAt),
      expires: q.expiresAt ? Date.parse(q.expiresAt) : 0,
      paused: !q.isActive,
      scene: sceneFor(q.campaign || q.id),
    })),
  };
}

export function issue(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403) return "session";
    if (e.status === 412) return "changed";
    if (e.status === 404) return "notFound";
    if (e.status === 409) return "folderDup";
    if (e.message === "QR quota reached") return "quota";
    if (e.status === 507) return "folderLimit";
    if (e.status === 429) return "rate";
    if (e.status === 400 || e.status === 413)
      return /URL/i.test(e.message) ? "invalidUrl" : "invalid";
  }
  return "storageError";
}

const headers = (owner: string, revision?: string) => ({
  "X-QR-Owner": owner,
  ...(revision ? { "If-Match": JSON.stringify(revision) } : {}),
});

export async function saveFolder(
  owner: string,
  f: Folder | undefined,
  label: string,
  color: string,
  remove: boolean,
) {
  const saved = await pedir<Folder>(
    "/api/library/folders" + (f ? "/" + encodeURIComponent(f.id) : ""),
    {
      method: remove ? "DELETE" : f ? "PUT" : "POST",
      headers: headers(owner, f?.revision),
      body: remove ? undefined : JSON.stringify({ label, color }),
    },
  );
  return f?.id ?? saved.id;
}

export async function saveCode(
  owner: string,
  q: Item,
  clone: boolean,
  fields: Record<string, unknown>,
) {
  const response = await pedir<{ id?: string }>(
    clone ? "/api/qr" : "/api/qr/" + encodeURIComponent(q.id),
    {
      method: clone ? "POST" : "PATCH",
      headers: headers(owner, clone ? undefined : q.revision),
      body: JSON.stringify(fields),
    },
  );
  return response.id ?? q.id;
}

type Row = Report & { style?: Style };
async function request(
  owner: string,
  refs: Ref[],
  action: Change | { op: "assets" },
  apply: boolean,
  signal?: AbortSignal,
) {
  const { op } = action;
  const { results } = await pedir<{ results: Row[] }>("/api/library/batch", {
    method: "POST",
    signal,
    headers: headers(owner),
    body: JSON.stringify({
      op,
      apply,
      items: refs.map(({ id, v }) => ({ id, revision: v })),
      ...(op === "tag" ? { tags: words(action.val!) } : {}),
      ...(op === "assign" || op === "move" ? { value: action.val! } : {}),
    }),
  });
  if (
    results.length !== refs.length ||
    results.some((r, i) => r.id !== refs[i].id)
  )
    throw Error("Incomplete response");
  return results;
}

export async function assets(owner: string, refs: Ref[], signal?: AbortSignal) {
  return request(owner, refs, { op: "assets" }, false, signal);
}

// Each transaction has an explicit upper bound. Never replay a write after an
// ambiguous response. Mark its IDs separately from the ones we did not send.
export async function batch(
  sel: Target,
  change: Change,
  apply = false,
  signal?: AbortSignal,
) {
  const reports: Report[] = [];
  for (let offset = 0; offset < sel.refs.length; offset += 1000) {
    const chunk = sel.refs.slice(offset, offset + 1000);
    try {
      reports.push(
        ...(await request(sel.account, chunk, change, apply, signal)),
      );
    } catch (error) {
      if (!apply) throw error;
      const ambiguous = !(error instanceof ApiError) || error.status >= 500;
      if (!ambiguous && !offset) throw error;
      for (const { id } of chunk)
        reports.push({ id, result: ambiguous ? "unknown" : "pending" });
      for (const { id } of sel.refs.slice(offset + chunk.length))
        reports.push({ id, result: "pending" });
      break;
    }
  }
  return reports;
}

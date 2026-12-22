import { sorts, statuses, start, type View } from "./model";

type Context = { view: View; y: number; account: string; savedAt: number };
const key = "qrforge.library.return";

function valid(data: Context | null, account: string) {
  if (
    !data ||
    !data.view ||
    data.account !== account ||
    !Number.isFinite(data.y) ||
    !(Date.now() - data.savedAt < 30 * 60 * 1000)
  )
    return false;
  const v = data.view;
  return (
    Object.entries(start).every(
      ([k, value]) => typeof v[k as keyof View] === typeof value,
    ) &&
    [12, 24, 48].includes(v.size) &&
    v.page >= 1 &&
    Number.isInteger(v.page) &&
    ["list", "grid"].includes(v.layout)
  );
}

export function restore(account: string) {
  const params = new URLSearchParams(location.search);
  const last = history.state?.qrWorkspace;
  if (valid(last, account)) return last as Context;
  // One return trip through Studio or the full details page. Keep names and
  // searches out of URLs, the shared language preference and server logs.
  if (
    !["layout", "scope", "campaign", "status", "sort"].some((k) =>
      params.has(k),
    )
  ) {
    try {
      const data = JSON.parse(sessionStorage.getItem(key) || "null");
      if (valid(data, account)) return data as Context;
    } catch {
      /* Storage may be unavailable. Back still works. */
    }
  }
  const view = { ...start };
  if (params.get("layout") === "list") view.layout = "list";
  const sort = params.get("sort");
  if (sort && sorts.some((k) => k === sort)) view.sort = sort;
  const status = params.get("status");
  if (status && statuses.some((k) => k === status)) view.status = status;
  view.campaign = params.get("campaign") || "";
  view.scope = params.get("scope") || "all";
  return { view, y: 0 };
}

export function clearReturn() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* see restore */
  }
}
export function remember(account: string, view: View, travel: boolean) {
  const qrWorkspace = { view, account, y: window.scrollY, savedAt: Date.now() };
  history.replaceState({ ...history.state, qrWorkspace }, "");
  if (travel) {
    try {
      sessionStorage.setItem(key, JSON.stringify(qrWorkspace));
    } catch {
      /* Back still works via history.state. */
    }
  }
}

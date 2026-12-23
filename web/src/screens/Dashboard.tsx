import { useEffect, useState, useCallback, useRef } from "react";
import { issue, readLibrary } from "../library/api";
import { clearReturn } from "../library/context";
import type { Library } from "../library/model";
import { useText } from "../lib/i18n";
import { Button } from "../ui/Button";

type LibraryPage = (typeof import("../library/main"))["default"];

export function Dashboard({ baseUrl, owner }: { baseUrl: string; owner: string }) {
  const { t } = useText();
  const [View, show] = useState<LibraryPage | null>(null);
  const [failed, moduleFailed] = useState(false);

  // Load the private UI and its account-bound data in parallel. Do not put
  // a Suspense timer on the request or keep the response in a module cache.
  useEffect(() => {
    let active = true;
    import("../library/main").then(
      (module) => { if (active) show(() => module.default); },
      () => { if (active) moduleFailed(true); },
    );
    return () => { active = false; };
  }, []);

  const [library, set] = useState<Library | null>(null);
  const [error, fail] = useState("");
  const current = useRef<AbortController | null>(null);
  const account = useRef<string | null>(owner || null);
  const refresh = useCallback(async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    try {
      const snapshot = await readLibrary(baseUrl, controller.signal, owner);
      if (controller.signal.aborted) return;
      if (account.current && account.current !== snapshot.account) {
        set(null);
        fail("session");
        clearReturn();
        return;
      }
      account.current = snapshot.account;
      set(snapshot);
      fail("");
    } catch (e) {
      if (controller.signal.aborted) return;
      if (issue(e) === "session") {
        set(null);
        clearReturn();
        fail("session");
      } else fail("refreshError");
    }
  }, [baseUrl, owner]);
  useEffect(() => {
    void refresh();
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("qrforge.library");
    let timer: number | undefined;
    const schedule = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(refresh, 75);
    };
    const show = (e: PageTransitionEvent) => {
      if (e.persisted) schedule();
    };
    window.addEventListener("focus", schedule);
    window.addEventListener("pageshow", show);
    document.addEventListener("visibilitychange", schedule);
    channel?.addEventListener("message", schedule);
    return () => {
      clearTimeout(timer);
      current.current?.abort();
      window.removeEventListener("focus", schedule);
      window.removeEventListener("pageshow", show);
      document.removeEventListener("visibilitychange", schedule);
      channel?.close();
    };
  }, [refresh]);
  if (View) return <View library={library} error={error} refresh={refresh} />;
  if (failed) return (
    <section className="container-x workspace" role="alert">
      <h1>{t("listError")}</h1>
      <Button className="mt-4" onClick={() => location.reload()}>{t("retry")}</Button>
    </section>
  );
  return <div aria-busy="true" className="skeleton h-96" />;
}

import { useEffect, useState } from "react";
import { ArrowLeft, ChartNoAxesCombined, RefreshCw } from "lucide-react";
import { useText } from "../lib/i18n";
import { ApiError, pedir } from "../lib/api";
import { buildCatalog, type Catalog, type Snapshot } from "./model";
import { queryFor, reportLocation } from "./navigation";
import { translate } from "./i18n";
import { ReportView } from "./ReportView";
import "./style.css";

type Result = Catalog | "loading" | "expired" | "failed" | "badRange";

export default function Analytics({ owner }: { owner: string }) {
  const { lang } = useText();
  const t = translate(lang);
  // Keep tab focus and touch targets out from under the shared app picker.
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const sync = () =>
      setMenuOpen(
        !!document.querySelector(".kn details[open]") ||
          (CSS.supports("selector(:popover-open)") &&
            !!document.querySelector(".kn :popover-open")),
      );
    sync();
    document.addEventListener("toggle", sync, true);
    return () => document.removeEventListener("toggle", sync, true);
  }, []);
  const [request, setRequest] = useState(() => ({
    query: queryFor(reportLocation()),
    revision: 0,
  }));
  const [state, setState] = useState<Result>("loading");
  const reload = () => {
    setState("loading");
    const query = queryFor(reportLocation());
    setRequest((v) => ({ query, revision: v.revision + 1 }));
  };
  useEffect(() => {
    const { query } = request;
    const controller = new AbortController();
    const { signal } = controller;
    const headers = { "X-QR-Owner": owner };
    async function load() {
      try {
        const data = await pedir<Snapshot>("/api/analytics?" + query, {
          headers,
          signal,
          cache: "no-store",
        });
        if (signal.aborted) return;
        if (!owner || data.owner !== owner) {
          setState("expired");
          return;
        }
        const snapshot = buildCatalog(data);
        setState((current) => (current === "expired" ? current : snapshot));
      } catch (e) {
        if (signal.aborted) return;
        const status = e instanceof ApiError ? e.status : 0;
        setState((current) =>
          current === "expired" || status === 401 || status === 403
            ? "expired"
            : status === 400
              ? "badRange"
              : "failed",
        );
      }
    }
    void load();
    return () => controller.abort();
  }, [request, owner]);

  useEffect(() => {
    const pop = () => reload();
    // Restore the current account after bfcache, and reject stale exports when
    // another tab has signed out. Avoid resetting an open dialog on every focus.
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) reload();
    };
    const controller = new AbortController();
    const { signal } = controller;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/analytics", {
          method: "HEAD",
          headers: { "X-QR-Owner": owner },
          signal,
          cache: "no-store",
        });
        if (!signal.aborted && (res.status === 401 || res.status === 403)) setState("expired");
      } catch {
        /* Local reading is possible offline. Export always requires a fresh session. */
      }
    };
    addEventListener("popstate", pop);
    addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      removeEventListener("popstate", pop);
      removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", check);
    };
  }, [owner]);
  const pending = state === "loading";
  return (
    <div className="qr-analytics" aria-busy={pending} inert={menuOpen}>
      {typeof state === "object" && state.codes.length ? (
        <ReportView
          lang={lang}
          catalog={state}
          reload={reload}
          expire={() => setState("expired")}
        />
      ) : (
        <section className="report-notice surface">
          <ChartNoAxesCombined />
          <h1>{t("analytics")}</h1>
          <p role={pending || typeof state === "object" ? "status" : "alert"}>
            {t(typeof state === "object" ? "firstQr" : state)}
          </p>
          {!pending && (
            <div>
              <a className="report-btn" href="/">
                <ArrowLeft />
                {t("toLibrary")}
              </a>
              {typeof state === "object" ? (
                <a className="report-btn primary" href="/new">
                  {t("newQr")}
                </a>
              ) : state === "expired" ? (
                <a className="report-btn primary" href="/reports/scans">
                  {t("reopen")}
                </a>
              ) : state === "badRange" ? (
                <a className="report-btn primary" href="/reports/scans">
                  {t("returnToday")}
                </a>
              ) : (
                <button className="report-btn primary" onClick={reload}>
                  <RefreshCw />
                  {t("retry")}
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

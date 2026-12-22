import { useState, useEffect, useMemo, useRef, useLayoutEffect } from "react";
import {
  ChartColumn,
  ArrowRightLeft,
  QrCode,
  ChevronDown,
  RefreshCw,
  Download,
  CalendarDays,
  CircleHelp,
  ShieldCheck,
  Layers,
  ArrowLeft,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { fmt } from "./i18n";
import type { Format, Key, Lang } from "./i18n";
import { isCode, isGroup, previous, size, recent, type Scope, type Catalog } from "./model";
import { reportLocation, locationFor, parseFilter, scopeFor } from "./navigation";
import { Brand, ScanPlate } from "./art";
import { Overview } from "./chart";
import type { Nav } from "./chart";
import { CodeDetail, Ranking, CodeFilter, Audience, useRanking, CompareDetail } from "./panels";
import { noFilter } from "./navigation";
import { Overlay } from "./dialogs";
import type { OpenModal, Modal } from "./dialogs";

function Side({
  s,
  f,
  go,
  show,
  open,
}: {
  s: Scope;
  f: Format;
  go: Nav;
  show: OpenModal;
  open: (id: string) => void;
}) {
  const { t } = f;
  const { codes, campaigns, members, code } = f.catalog;
  const focus = s.compared ? null : isCode(s.id) ? code(s.id).group : s.id;
  const pinned = campaigns.slice(0, 6);
  const active = campaigns.find((g) => g.id === focus);
  if (active && !pinned.includes(active)) pinned[pinned.length - 1] = active;
  const overview = () => open("all");
  const list = () => go({ panel: "list", id: "all", compared: null, daily: false }, true);
  const choose = () => show("choose");
  const items = (mobile: boolean) => (
    <>
      <button
        data-nav="summary"
        aria-current={s.panel === "summary" && s.id === "all" ? "page" : undefined}
        onClick={overview}
      >
        <ChartColumn />
        {t("summary")}
      </button>
      <button data-nav="list" aria-current={s.panel === "list" ? "page" : undefined} onClick={list}>
        <QrCode />
        {t(mobile ? "codesShort" : "codesNav")}
        {!mobile && <small>{codes.length}</small>}
      </button>
      <button
        data-nav="compare"
        aria-current={s.panel === "compare" ? "page" : undefined}
        onClick={choose}
      >
        <ArrowRightLeft />
        {t("compare")}
      </button>
      {mobile && (
        <button
          data-nav="campaigns"
          aria-current={s.panel === "summary" && s.id !== "all" ? "page" : undefined}
          onClick={() => show("campaigns")}
        >
          <Layers />
          {t("campaigns")}
        </button>
      )}
    </>
  );
  return (
    <>
      <aside className="side">
        <nav aria-label={t("reports")} className="rail">
          <a className="rail-library" href="/">
            <ArrowLeft />
            {t("library")}
          </a>
          <h2>{t("reports")}</h2>
          {items(false)}
          <div className="separator" />
          <h2>{t("campaigns")}</h2>
          <div className="rail-groups">
            {pinned.map((g) => (
              <button
                key={g.id}
                data-campaign={g.id}
                title={f.title(g.id)}
                className="rail-campaign"
                aria-current={g.id === focus ? "page" : undefined}
                onClick={() => open(g.id)}
              >
                <Brand f={f} group={g.id} size={25} />
                <span>{f.title(g.id)}</span>
                <small>{members(g.id).length}</small>
              </button>
            ))}
          </div>
          {campaigns.length > pinned.length && (
            <button className="rail-more" onClick={() => show("campaigns")} aria-haspopup="dialog">
              <Layers />
              {t("allCampaigns")} ({f.int(campaigns.length)})
            </button>
          )}
        </nav>
        <div className="help-rail">
          <ScanPlate />
          <button onClick={() => show("help")}>
            <CircleHelp />
            {t("how")}
          </button>
        </div>
      </aside>
      <nav aria-label={t("reports")} className="mobile-nav">
        {items(true)}
      </nav>
    </>
  );
}
function RangeBar({ s, f, go, show }: { s: Scope; f: Format; go: Nav; show: OpenModal }) {
  const { t } = f;
  const quick = [7, 30, 90];
  const isCustom = !quick.includes(size(s.range)) || s.range.to !== f.catalog.today - 1;
  return (
    <div className="date-toolbar">
      <div className="seg periods" role="group" aria-label={t("period")}>
        {quick.map((n) => (
          <button
            key={n}
            data-days={n}
            aria-label={n + " " + t("days")}
            onClick={() => go({ range: recent(n, f.catalog.today - 1) })}
            aria-pressed={!isCustom && n === size(s.range)}
          >
            {n}
            <span> {t("days")}</span>
          </button>
        ))}
      </div>
      <button
        className={"report-btn date-toggle " + (isCustom ? "custom" : "")}
        onClick={() => show("dates")}
        title={t("custom")}
        aria-label={t("chooseRange") + " · " + f.span(s.range, true)}
      >
        <CalendarDays />
        <span>{f.span(s.range, isCustom)}</span>
        <ChevronDown />
      </button>
    </div>
  );
}

type ReportProps = { catalog: Catalog; lang: Lang; reload: () => void; expire: () => void };
export function ReportView({ catalog, lang, reload, expire }: ReportProps) {
  const f = useMemo(() => fmt(lang, catalog), [lang, catalog]);
  const { t } = f;
  const { code, pair, today } = catalog;
  const [s, set] = useState(() => scopeFor(reportLocation(), catalog));
  const [filter, setFilter] = useState(() => parseFilter(reportLocation(), catalog));
  const [modal, show] = useState<Modal | null>(null);
  const [toast, message] = useState<Key | null>(() => {
    const params = reportLocation();
    return (params.has("focus") && params.get("focus") !== s.id) ||
      (params.has("vs") && params.get("vs") !== s.compared)
      ? "unavailable"
      : null;
  });
  const title = useRef<HTMLHeadingElement>(null);
  const notify = (k: Key) => (k === "expired" ? expire() : message(k));
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => message(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  useLayoutEffect(() => {
    document.title = t("analytics") + " — QR-Forge";
    const dest = locationFor(s, filter, today);
    if (location.pathname + location.search + location.hash !== dest)
      history.replaceState(history.state, "", dest);
  }, [s, filter, today, t]);
  const ranked = useRanking(s, filter, f);
  const top = useMemo(() => {
    if (s.panel === "list" && ranked.length !== catalog.codes.length) {
      const ids = ranked.map(({ now }) => now.id);
      return [
        { now: catalog.selectionReport(ids, false), past: catalog.selectionReport(ids, true) },
      ];
    }
    return [s.id, ...(s.compared ? [s.compared] : [])].map((id) => pair(id));
  }, [s.panel, s.id, s.compared, pair, catalog, ranked]);
  const selection = { top, ranked, state: s, f };
  const list = s.panel === "list",
    dual = s.panel === "compare",
    single = isCode(s.id);
  const go: Nav = (patch, push = false) => {
    const next = { ...s, ...patch };
    const reset = push || patch.panel !== undefined;
    const updated = reset
      ? noFilter
      : patch.past === false && filter.order === "variation"
        ? { ...filter, order: "scan" as const, asc: false }
        : filter;
    if (push) {
      const dest = locationFor(next, updated, today);
      if (dest !== location.pathname + location.search + location.hash) {
        // Change a pair in place. Native Back then restores the originating
        // search, page, sort and date range even after a report refresh.
        if (next.panel === "compare" && s.panel === "compare") {
          history.replaceState(history.state, "", dest);
        } else {
          const detail =
            next.panel === "compare" || isCode(next.id) || (isGroup(next.id) && s.id === "all");
          history.pushState({ reportBack: detail }, "", dest);
        }
      }
      window.scrollTo(0, 0);
      requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
    }
    if (next.range.from !== s.range.from || next.range.to !== s.range.to) {
      history.replaceState(history.state, "", locationFor(next, updated, today));
      reload();
      return;
    }
    setFilter(updated);
    set(next);
  };
  const open = (id: string) => go({ id, compared: null, panel: "summary", daily: false }, true);
  const back = () => {
    if (history.state?.reportBack) history.back();
    else open(single ? code(s.id).group : "all");
  };
  const choosePair = () => show("choose");
  const help = () => show("help");
  const heading = list
    ? t("codesNav")
    : dual
      ? t("comparing")
      : s.id === "all"
        ? t("analytics")
        : f.label(s.id);
  const group = single ? code(s.id).group : isGroup(s.id) ? s.id : null;
  const staticOnly = top[0].now.status === "untracked";
  return (
    <>
      <button className="skip" onClick={() => title.current?.focus()}>
        {t("toContent")}
      </button>
      <div className="layout">
        <Side s={s} f={f} go={go} show={show} open={open} />
        <div id="report" className={s.panel + " main"}>
          <div className={"headline " + (s.id !== "all" ? "deep" : "")}>
            <div className="heading">
              {s.id !== "all" && (
                <button
                  className="report-btn iconbtn"
                  data-back
                  title={t("back")}
                  aria-label={t("back")}
                  onClick={back}
                >
                  <ArrowLeft />
                </button>
              )}
              {!!group && !dual && <Brand f={f} group={group} size={34} />}
              <h1 ref={title} tabIndex={-1}>
                {heading}
              </h1>
              <button
                className="report-btn iconbtn refresh-report"
                aria-label={t("refresh")}
                title={t("refresh")}
                onClick={reload}
              >
                <RefreshCw />
              </button>
            </div>
            <RangeBar s={s} f={f} go={go} show={show} />
            <button
              className="report-btn primary export-btn"
              aria-label={t("export")}
              onClick={() => show("export")}
              disabled={list && !ranked.length}
            >
              <Download />
              <span>{t("export")}</span>
              <em>CSV</em>
            </button>
          </div>
          {dual && (
            <div className="pair-control">
              <button className="report-btn" onClick={choosePair} data-edit>
                <SlidersHorizontal />
                {t("change")}
              </button>
              <button
                className="report-btn"
                aria-label={t("swap")}
                title={t("swap")}
                data-swap
                onClick={() => go({ id: s.compared!, compared: s.id })}
              >
                <ArrowRightLeft />
              </button>
              <button className="text-link" onClick={() => open("all")} data-stop>
                <X />
                {t("endCompare")}
              </button>
            </div>
          )}
          {list ? (
            <>
              <CodeFilter s={s} go={go} filter={filter} setFilter={setFilter} f={f} />
              {ranked.some((x) => x.now.dynamic) &&
                [top[0].now, ...(s.past ? [top[0].past] : [])].some(
                  (x) => x.status !== "observed",
                ) && (
                  <button className="coverage" onClick={help}>
                    <ShieldCheck />
                    {t("recordedDays")} · {top[0].now.observed}/{top[0].now.count}
                    {s.past
                      ? " · " + t("prev") + " " + top[0].past.observed + "/" + top[0].past.count
                      : ""}
                    <CircleHelp />
                  </button>
                )}
            </>
          ) : (
            <Overview state={s} f={f} top={top} go={go} onHelp={help} onSelect={choosePair} />
          )}
          {dual ? (
            <CompareDetail
              top={top}
              f={f}
              s={s}
              go={go}
              open={open}
              exportData={() => show("export")}
            />
          ) : (
            <div className={list || staticOnly ? "single-panel" : "columns"}>
              {single ? (
                <CodeDetail f={f} r={top[0].now} open={open} choose={choosePair} />
              ) : (
                <Ranking
                  s={s}
                  filter={filter}
                  setFilter={setFilter}
                  ranked={ranked}
                  f={f}
                  open={open}
                  choose={choosePair}
                  help={help}
                />
              )}
              {!list && !staticOnly && (
                <Audience
                  key={s.id + ":" + s.axis}
                  top={top}
                  f={f}
                  s={s}
                  go={go}
                  full={() => show("allParts")}
                />
              )}
            </div>
          )}
          <footer className="bottomline">
            <button onClick={help}>
              <ShieldCheck />
              {t("privacy")} · UTC
            </button>
            <a className="text-link" href="/">
              <ArrowLeft />
              {t("toLibrary")}
            </a>
          </footer>
          {list && s.past && (
            <p className="list-note">
              {t("prev")} · {f.span(previous(s.range), true)} UTC
            </p>
          )}
          {list || dual ? null : (
            <p className="sr" aria-live="polite">
              {f.span(s.range, true)} ·{" "}
              {top[0].now.total === null
                ? t(top[0].now.status)
                : f.int(top[0].now.total) + " " + t("scan")}
            </p>
          )}
        </div>
      </div>
      {modal && (
        <Overlay sel={selection} modal={modal} show={show} go={go} notify={notify} open={open} />
      )}
      {toast && (
        <div className="toast" role="status">
          {t(toast)}
        </div>
      )}
    </>
  );
}

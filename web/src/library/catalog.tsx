import { ReportLink } from "../components/ReportLink";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Star,
  Folder,
  FolderOpen,
  Printer,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  Plus,
  Ellipsis,
  FolderInput,
  ScanLine,
  SlidersHorizontal,
  Grid2X2,
  List,
  Search,
  ArrowDownWideNarrow,
  Check,
  X,
  QrCode,
  Paintbrush,
  Download,
  Pencil,
  Copy,
  Pause,
  Play,
  Tags,
  Megaphone,
} from "lucide-react";
import {
  type Item,
  type Library,
  type View,
  state,
  empty,
  sorts,
  type Op,
  type Folder as Group,
  type Filters,
} from "./model";
import { type Menu, Box, IconButton, Status } from "./common";
import { useUI } from "./strings";
import { Artwork } from "./Scenery";
export type DialogAction =
  | "detail"
  | "edit"
  | "duplicate"
  | "design"
  | "download"
  | "star"
  | "move"
  | "tag"
  | "pause"
  | "resume";
export type Jump = (next: Partial<View>, reset?: boolean) => void;
export type Picked = Map<string, string>;
export function Sidebar({
  campaignColor,
  lib,
  view,
  update,
  folder,
  close,
}: {
  lib: Library;
  campaignColor: (title: string) => string;
  view: View;
  update: Jump;
  folder: (f?: Group) => void;
  close?: () => void;
}) {
  const { t, num } = useUI();
  const [expanded, expand] = useState(false);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const q of lib.items) {
      const key = q.folder || "loose";
      c.set(key, (c.get(key) || 0) + 1);
      if (q.star) c.set("fav", (c.get("fav") || 0) + 1);
    }
    c.set("all", lib.items.length);
    c.set(
      "scans",
      lib.items.reduce((sum, q) => sum + q.scans, 0),
    );
    return c;
  }, [lib]);
  const entries = useMemo(() => {
    const result = new Map<string, number>();
    for (const q of lib.items)
      if (q.campaign) result.set(q.campaign, (result.get(q.campaign) || 0) + 1);
    return Array.from(result, ([title, count]) => ({ title, count }));
  }, [lib]);
  const go = (key: string) => {
    update({ ...empty, scope: key, query: "" });
    close?.();
  };
  const cur = view.campaign;
  const visible = expanded ? entries : entries.slice(0, 5);
  return (
    <div className="side-in">
      <section>
        <h3>{t("library")}</h3>
        {(["all", "fav", "loose"] as const).map((k, i) => {
          const I = [QrCode, Star, FolderOpen][i];
          return (
            <button
              key={k}
              data-scope={k}
              className="nav-item"
              aria-current={view.scope === k && !cur ? "page" : undefined}
              onClick={() => go(k)}
            >
              <I />
              <span>{t(k)}</span>
              <small>{num(counts.get(k) || 0)}</small>
            </button>
          );
        })}
      </section>
      <section>
        <div className="side-title">
          <h3>{t("folders")}</h3>
          <IconButton
            title={t("newFolder")}
            data-action="newFolder"
            onClick={() => folder()}
          >
            <Plus />
          </IconButton>
        </div>
        {lib.folders.map((f) => (
          <div key={f.id} className="folder-row">
            <button
              data-scope={f.id}
              className="nav-item"
              title={f.label}
              aria-current={view.scope === f.id ? "page" : undefined}
              onClick={() => go(f.id)}
            >
              <Folder style={{ color: f.color, fill: f.color + "20" }} />
              <span>{f.label}</span>
              <small>{num(counts.get(f.id) || 0)}</small>
            </button>
            <IconButton
              className="folder-edit"
              title={t("editFolder") + " · " + f.label}
              onClick={() => folder(f)}
            >
              <Ellipsis />
            </IconButton>
          </div>
        ))}
      </section>
      <section>
        <h3>{t("campaigns")}</h3>
        {visible.map(({ title, count }) => (
          <button
            key={title}
            className="nav-item"
            data-campaign={title}
            aria-current={cur === title ? "page" : undefined}
            onClick={() => {
              update({
                ...empty,
                campaign: cur === title ? "" : title,
                scope: "all",
                query: "",
              });
              close?.();
            }}
          >
            <i
              className="campaign-mark"
              style={{ background: campaignColor(title) }}
            />
            <span>{title}</span>
            <small>{num(count)}</small>
          </button>
        ))}
        {entries.length > 5 && (
          <button
            className="quiet browse-all"
            onClick={() => expand(!expanded)}
          >
            {expanded
              ? t("less")
              : t("more") + " (" + num(entries.length - 5) + ")"}
            {expanded ? <ChevronUp /> : <ChevronDown />}
          </button>
        )}
      </section>
      <section className="scan-summary">
        <ScanLine aria-hidden="true" />
        <span>{t("scans")}</span>
        <strong>{num(counts.get("scans") || 0)}</strong>
      </section>
    </div>
  );
}
export function Toolbar({
  view,
  update,
  menu,
  filters,
  title,
  openNav,
  add,
  count,
}: {
  view: View;
  update: Jump;
  menu: Menu;
  filters: () => void;
  title: string;
  openNav: () => void;
  add: () => void;
  count: number;
}) {
  const { t, num } = useUI();
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width:700px)").matches,
  );
  useEffect(() => {
    const mq = matchMedia("(max-width:700px)");
    const change = () => setCompact(mq.matches);
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, []);
  const n = Object.keys(empty).filter((v) => view[v as keyof Filters]).length;
  const opt = sorts.map((k) => (
    <button key={k} data-sort={k} onClick={() => update({ sort: k })}>
      {t(k)}
      {view.sort === k && <Check className="end" />}
    </button>
  ));
  return (
    <>
      <div className="headline">
        <div className="page-title">
          <h1 className="only-desk" title={title}>
            {title}
          </h1>
          <button
            className="only-narrow open-library"
            aria-label={t("library")}
            onClick={openNav}
          >
            <span>{compact && title === t("mine") ? t("shortMine") : title}</span>
            <ChevronDown />
          </button>
          <span className="total" aria-live="polite">
            {num(count)}
          </span>
        </div>
        <ReportLink className="control overview-link" />
        <button
          className="control workshop-link"
          data-workshop
          aria-haspopup="true"
          aria-label={t("qrStudio")}
          title={t("qrStudio")}
          onClick={(e) => menu(
            e.currentTarget,
            ([
              ["create", "studioCreate", QrCode],
              ["import", "studioImport", FileSpreadsheet],
              ["print", "studioPrint", Printer],
            ] as const).map(([tab, label, Icon]) => (
              <button key={tab} data-studio={tab} onClick={() => location.assign("/studio/codes?tab=" + tab)}>
                <Icon />
                {t(label)}
              </button>
            )),
          )}
        >
          <QrCode />
          <span>{t("qrStudio")}</span>
        </button>
        <button className="primary new" onClick={add} data-new>
          <Plus />
          {t("new")}
        </button>
      </div>
      <div className="toolbar">
        <label className="search">
          <Search />
          <input
            id="filter-query"
            autoComplete="off"
            aria-label={t("search")}
            placeholder={t(compact ? "shortSearch" : "find")}
            title={t("find")}
            type="search"
            value={view.query}
            onChange={(e) => update({ query: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Escape") update({ query: "" });
            }}
          />
          {view.query ? (
            <IconButton
              title={t("clear")}
              onClick={() => update({ query: "" })}
            >
              <X />
            </IconButton>
          ) : (
            <kbd>/</kbd>
          )}
        </label>
        <button
          className={"control filter-trigger" + (n ? " on" : "")}
          aria-label={t("filters")}
          onClick={filters}
          data-filters
        >
          <SlidersHorizontal />
          <span>{t("filters")}</span>
          {n > 0 && <b>{n}</b>}
        </button>
        <button
          className="control sort"
          aria-label={t("sort") + " · " + t(view.sort)}
          title={t("sort")}
          onClick={(e) => menu(e.currentTarget, opt)}
          data-sort-trigger
        >
          <ArrowDownWideNarrow />
          <span>{t(view.sort)}</span>
          <ChevronDown />
        </button>
        <div className="views" role="group" aria-label={t("library")}>
          {(["grid", "list"] as const).map((k, i) => {
            const I = i === 0 ? Grid2X2 : List;
            return (
              <IconButton
                key={k}
                data-view={k}
                aria-pressed={view.layout === k}
                title={t(k)}
                onClick={() => update({ layout: k }, false)}
              >
                <I />
              </IconButton>
            );
          })}
        </div>
      </div>
      {n > 0 && (
        <div className="chips">
          {(Object.keys(empty) as (keyof Filters)[]).map((key) => {
            const val = view[key];
            if (!val) return null;
            const show =
              key === "status"
                ? t("stat-" + val)
                : key === "kind"
                  ? t(val)
                  : key === "campaign"
                    ? val
                    : key === "tag"
                      ? "#" + val
                      : t(key) + " " + val;
            return (
              <button key={key} onClick={() => update({ [key]: "" })}>
                {show}
                <X />
              </button>
            );
          })}
          <button className="quiet" onClick={() => update({ ...empty })}>
            {t("clear")}
          </button>
        </div>
      )}
    </>
  );
}
export const actionIcons = {
  move: FolderInput,
  download: Download,
  tag: Tags,
  assign: Megaphone,
  pause: Pause,
  resume: Play,
  star: Star,
  unstar: Star,
};
export const operations: Op[] = [
  "move",
  "tag",
  "download",
  "assign",
  "pause",
  "resume",
  "star",
  "unstar",
];
export function Selection({
  page,
  all,
  selected,
  toggle,
  on,
  print,
  reset,
  menu,
  view,
  update,
}: {
  page: Item[];
  all: Item[];
  selected: Picked;
  toggle: (q: Item[], yes: boolean) => void;
  on: (op: Op) => void;
  print: () => void;
  reset: () => void;
  menu: Menu;
  view: View;
  update: Jump;
}) {
  const { t, num } = useUI();
  const some = page.some((q) => selected.has(q.id)),
    full = page.length > 0 && page.every((q) => selected.has(q.id));
  const count = selected.size;
  const complete = !!count && all.every((q) => selected.has(q.id));
  const actions = operations.map((k) => {
    const I = actionIcons[k];
    return (
      <button data-batch={k} key={k} onClick={() => on(k)} title={t(k)}>
        <I />
        {t(k)}
      </button>
    );
  });
  const tabs = useRef<HTMLDivElement>(null);
  const selectionOpen = !!count;
  useEffect(() => {
    const el = tabs.current;
    const active = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!el || !active) return;
    const reveal = () => {
      const area = el.getBoundingClientRect(),
        button = active.getBoundingClientRect();
      if (button.left < area.left || button.right > area.right - 12)
        el.scrollLeft +=
          button.left - area.left - (area.width - button.width) / 2;
    };
    reveal();
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, [view.status, selectionOpen, t]);
  const states = ["active", "static", "soon", "paused", "expired"] as const;
  return (
    <div className={"selection" + (count ? " selecting" : "")}>
      {page.length > 0 && (
        <div className="sel-info">
          <Box
            all={full}
            some={some}
            label={t("pageSelect")}
            onChange={() => toggle(page, !full)}
          />
          {count ? (
            <>
              <span className="selection-count">
                <b>{num(count)}</b>{" "}
                <span>{t("selected").toLocaleLowerCase()}</span>
              </span>
              {!complete && (
                <button
                  className="select-all"
                  data-select-all
                  onClick={() => toggle(all, true)}
                >
                  {t("allSelect").replace("{n}", num(all.length))}
                </button>
              )}
            </>
          ) : (
            <button className="select-label" onClick={() => toggle(page, true)}>
              {t("pageSelect")}
            </button>
          )}
        </div>
      )}
      {count ? (
        <div className="batch">
          {actions.slice(0, 3)}
          <IconButton
            data-batch-menu
            title={t("options")}
            onClick={(e) =>
              menu(
                e.currentTarget,
                [
                  <button data-print-selection key="labels" onClick={print}>
                    <Printer />{t("studioPrint")}
                  </button>,
                  ...actions.slice(matchMedia("(max-width:700px)").matches ? 0 : 3),
                ],
              )
            }
          >
            <Ellipsis />
          </IconButton>
          <IconButton
            title={t("deselect")}
            onClick={reset}
            data-clear-selection
          >
            <X />
          </IconButton>
        </div>
      ) : (
        <div className="tabs" ref={tabs}>
          {["", ...states].map((k) => (
            <button
              key={k}
              title={k === "soon" ? t("soonHint") : undefined}
              aria-pressed={view.status === k}
              data-status={k}
              onClick={() => update({ status: view.status === k ? "" : k })}
            >
              {k && <i className={"dot " + k} />}
              {k ? t("stat-" + k) : t("allStates")}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Collection({
  campaignColor,
  lib,
  page,
  selected,
  toggle,
  action,
  menu,
  layout,
}: {
  lib: Library;
  campaignColor: (title: string) => string;
  page: Item[];
  selected: Picked;
  toggle: (rows: Item[], yes: boolean) => void;
  action: (cmd: DialogAction, q: Item) => void;
  menu: Menu;
  layout: View["layout"];
}) {
  const { t, num, date } = useUI();
  const entries = (q: Item) => {
    const cmds: DialogAction[] = [
      "detail",
      "edit",
      "design",
      "duplicate",
      "download",
      "move",
      "tag",
    ];
    if (layout === "list" && matchMedia("(max-width:540px)").matches)
      cmds.splice(2, 0, "star");
    if (q.kind === "dynamic" && state(q) !== "expired")
      cmds.push(q.paused ? "resume" : "pause");
    return cmds.map((k) => {
      const I = {
        detail: QrCode,
        edit: Pencil,
        design: Paintbrush,
        duplicate: Copy,
        ...actionIcons,
      }[k];
      return (
        <button key={k} data-cmd={k} onClick={() => action(k, q)}>
          <I />
          {t(
            k === "star"
              ? q.star
                ? "delFav"
                : "addFav"
              : k === "detail"
                ? "details"
                : k === "design"
                  ? "editDesign"
                  : k,
          )}
        </button>
      );
    });
  };
  const grid = layout === "grid";
  return (
    <div className={"collection " + layout}>
      {!grid && (
        <div className="list-head">
          <span />
          {["code", "campaign", "status", "scans", "date"].map((k) => (
            <span key={k}>{t(k)}</span>
          ))}
          <span />
        </div>
      )}
      {page.map((q) => {
        const title = q.title;
        const mark = selected.has(q.id);
        const go = () => action("detail", q);
        return (
          <article
            key={q.id}
            data-row={q.id}
            className={"tile" + (mark ? " marked" : "")}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest("button,label,input,a"))
                go();
            }}
          >
            <div className="mark">
              <Box
                all={mark}
                label={t("select") + " · " + title}
                onChange={() => toggle([q], !mark)}
              />
            </div>
            <div className="poster">
              <Artwork q={q} owner={lib.account} bare={!grid} />
            </div>
            <button
              className={"name" + (q.star ? " fav" : "")}
              onClick={go}
              title={title}
            >
              {title}
            </button>
            <div
              className="campaign-label"
              title={q.campaign || t("noCampaign")}
            >
              <i style={{ background: campaignColor(q.campaign) }} />
              {q.campaign || t("noCampaign")}
            </div>
            <IconButton
              className={"star" + (q.star ? " starred" : "")}
              title={(q.star ? t("delFav") : t("addFav")) + " · " + title}
              aria-pressed={q.star}
              onClick={() => action("star", q)}
            >
              <Star />
            </IconButton>
            <IconButton
              className="dots"
              aria-haspopup="true"
              title={t("options") + " · " + title}
              onClick={(e) => menu(e.currentTarget, entries(q))}
            >
              <Ellipsis />
            </IconButton>
            <div className="state">
              <Status item={q} />
            </div>
            <span
              aria-label={
                q.kind === "dynamic"
                  ? num(q.scans) + " · " + t("scans")
                  : t("noStats")
              }
              className={"metric" + (q.kind !== "dynamic" ? " untracked" : "")}
              title={q.kind === "dynamic" ? t("scans") : t("noStats")}
            >
              {q.kind === "dynamic" ? (
                <>
                  <ScanLine />
                  {num(q.scans)}
                </>
              ) : (
                t("noStats")
              )}
            </span>
            {!grid && (
              <span className={"date " + state(q)}>
                {q.kind === "dynamic" ? date(q.expires) : "—"}
              </span>
            )}
            <IconButton
              className="dl"
              title={t("download") + " · " + title}
              onClick={() => action("download", q)}
            >
              <Download />
            </IconButton>
          </article>
        );
      })}
    </div>
  );
}

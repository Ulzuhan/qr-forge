import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { FolderSearch, LoaderCircle, X } from "lucide-react";
import { useUI } from "./strings";
import { batch, readLibrary, issue } from "./api";
import { remember, restore, clearReturn } from "./context";
import { useStyles } from "./styles";
import {
  pick,
  start,
  empty,
  subset,
  type Library,
  type Item,
  type View,
  type Folder,
  type Op,
  type Target,
} from "./model";
import {
  Sidebar,
  Toolbar,
  Collection,
  Selection,
  type Picked,
  type DialogAction,
  type Jump,
} from "./catalog";
import { Symbols } from "./Scenery";
import { FiltersPanel, GroupAction, FolderForm } from "./Controls";
import { printSelection } from "../workshop/handoff";
import { Popup, Modal, Pager, IconButton, type Menu } from "./common";
import { Editor, Detail } from "./Details";
import "./library.css";
type Layer =
  | { kind: "filters" | "nav" }
  | { kind: "folder"; f?: Folder }
  | { kind: "batch"; sel: Target; op: Op }
  | { kind: "detail"; id: string }
  | { kind: "edit" | "duplicate"; q: Item };
type Pop = { anchor: HTMLElement; body: ReactNode };
function Loading({ error }: { error: string }) {
  const { t } = useUI();
  return (
    <div className="loading" role="status">
      {!error && <LoaderCircle />}
      {t(error || "loading")}
      {error && (
        <button className="control" onClick={() => location.reload()}>
          {t("refresh")}
        </button>
      )}
    </div>
  );
}
function Shell({
  lib,
  refresh,
  error,
}: {
  lib: Library;
  refresh: () => Promise<void>;
  error: string;
}) {
  const { t, lang } = useUI();
  const [restored] = useState(() => restore(lib.account));
  const [view, setView] = useState<View>(restored.view);
  const [selected, select] = useState<Picked>(new Map());
  const [pop, show] = useState<Pop | null>(null);
  const [toast, notify] = useState("");
  const [layer, open] = useState<Layer | null>(() => {
    const params = new URLSearchParams(location.search);
    const id = params.get("detail");
    const q = lib.items.find((q) => q.id === id);
    if (!q) return null;
    if (params.has("duplicate")) return { kind: "duplicate", q };
    return params.has("edit")
      ? { kind: "edit", q }
      : { kind: "detail", id: q.id };
  });
  const [time, tick] = useState(Date.now);
  const mounted = useRef(false);
  const lastPosition = useRef<number | null>(null);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => notify(""), 3400);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    show(null);
  }, [t]);
  const all = useMemo(
    () => subset(lib, view, lang, time),
    [lib, view, lang, time],
  );
  const cur = Math.min(view.page, Math.ceil(all.length / view.size) || 1);
  const page = all.slice((cur - 1) * view.size, cur * view.size);
  const selectedItem =
    layer?.kind === "detail"
      ? lib.items.find((q) => q.id === layer.id)
      : undefined;
  const styles = useStyles(lib, selectedItem ? [...page, selectedItem] : page);
  function travel(path: string) {
    remember(lib.account, view, true);
    location.assign(path);
  }
  useLayoutEffect(() => {
    history.scrollRestoration = "manual";
    clearReturn();
    const hide = () => remember(lib.account, view, false);
    const save = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("a[data-full]"))
        remember(lib.account, view, true);
    };
    window.addEventListener("pagehide", hide);
    document.addEventListener("click", save);
    return () => {
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("click", save);
    };
  }, [lib.account, view]);
  const folder = lib.folders.find((f) => f.id === view.scope);
  const title = folder
    ? folder.label
    : view.scope === "all"
      ? t("mine")
      : t(view.scope);
  const clear = () => select(new Map());
  const close = () => {
    open(null);
    if (new URL(location.href).searchParams.has("detail")) {
      const u = new URL(location.href);
      u.searchParams.delete("detail");
      u.searchParams.delete("edit");
      u.searchParams.delete("duplicate");
      if (history.state?.qrDetail) history.back();
      else history.replaceState(history.state, "", u);
    }
  };
  const update: Jump = (change, top = true) => {
    if (
      !Object.keys(change).every((k) =>
        ["page", "size", "sort", "layout"].includes(k),
      )
    )
      clear();
    setView((v) => ({ ...v, page: change.layout ? cur : 1, ...change }));
    show(null);
    if (top) lastPosition.current = null;
    if (top) window.scrollTo({ top: 0, behavior: "instant" });
  };
  const resetView = () =>
    update({ ...start, layout: view.layout, size: view.size });
  const menu: Menu = (anchor, body) =>
    show((old) => (old?.anchor === anchor ? null : { anchor, body }));
  const setFolder = (f?: Folder) => open({ kind: "folder", f });
  const missing = !folder && !["all", "fav", "loose"].includes(view.scope);
  useEffect(() => {
    if (missing) {
      setView((v) => ({ ...v, scope: "all", page: 1 }));
      clear();
    } else if (cur !== view.page) setView((v) => ({ ...v, page: cur }));
  }, [missing, cur, view.page]);
  useLayoutEffect(() => {
    if (!mounted.current && restored.y) {
      const restore = () => window.scrollTo(0, restored.y);
      restore();
      void document.fonts.ready.then(restore);
    }
    mounted.current = true;
  }, [restored]);
  useEffect(() => {
    function popstate() {
      const y = lastPosition.current;
      if (y !== null) requestAnimationFrame(() => window.scrollTo(0, y));
      const id = new URL(location.href).searchParams.get("detail");
      show(null);
      open(
        id && lib.items.some((q) => q.id === id)
          ? { kind: "detail", id }
          : null,
      );
    }
    window.addEventListener("popstate", popstate);
    return () => window.removeEventListener("popstate", popstate);
  }, [lib]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        pop ||
        layer ||
        e.defaultPrevented ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.target instanceof HTMLInputElement ||
        document.querySelector("details[open]")
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("filter-query")?.focus();
      }
      if (e.key === "Escape" && selected.size) clear();
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [pop, layer, selected]);
  async function write<R>(fn: () => Promise<R>) {
    try {
      return await fn();
    } finally {
      await refresh();
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("qrforge.library");
        channel.postMessage("refresh");
        channel.close();
      }
    }
  }
  function detail(id: string) {
    const u = new URL(location.href);
    const replace = u.searchParams.has("detail");
    u.searchParams.set("detail", id);
    u.searchParams.delete("edit");
    u.searchParams.delete("duplicate");
    remember(lib.account, view, false);
    if (replace) history.replaceState(history.state, "", u);
    else {
      lastPosition.current = window.scrollY;
      history.pushState({ ...history.state, qrDetail: true }, "", u);
    }
    open({ kind: "detail", id });
  }
  function toggle(items: Item[], on: boolean) {
    select((prev) => {
      const next = new Map(prev);
      for (const q of items) {
        if (on) {
          if (!next.has(q.id)) next.set(q.id, q.v);
        } else next.delete(q.id);
      }
      return next;
    });
  }
  function group(op: Op, q?: Item) {
    const refs = q ? [q] : Array.from(selected, ([id, v]) => ({ id, v }));
    open({ kind: "batch", op, sel: pick(lib, refs) });
  }
  function action(cmd: DialogAction, q: Item) {
    if (cmd === "detail") detail(q.id);
    else if (cmd === "design" || cmd === "download")
      travel(
        "/" +
          encodeURIComponent(q.id) +
          "/design?library" +
          (cmd === "download" ? "#download" : ""),
      );
    else if (cmd === "edit" || cmd === "duplicate") open({ kind: cmd, q });
    else if (cmd === "star") {
      const one = pick(lib, [q]);
      void write(() => batch(one, { op: q.star ? "unstar" : "star" }, true))
        .then(([r]) => {
          if (r.result !== "ok") notify(t(r.result));
        })
        .catch((err) => notify(t(issue(err))));
    } else group(cmd, q);
  }
  function overlay() {
    if (!layer) return null;
    switch (layer.kind) {
      case "filters":
        return (
          <FiltersPanel lib={lib} view={view} update={update} close={close} />
        );
      case "nav":
        return (
          <Modal kind="nav-modal" title={t("library")} close={close}>
            <Sidebar
              campaignColor={styles.campaignColor}
              lib={lib}
              view={view}
              update={update}
              folder={setFolder}
              close={close}
            />
          </Modal>
        );
      case "folder":
        return (
          <FolderForm
            lib={lib}
            write={write}
            folder={layer.f}
            close={close}
            finish={(id, removed) => {
              close();
              if (!layer.f) update({ ...empty, query: "", scope: id });
              else if (removed && view.scope === id) resetView();
              notify(t("saved"));
            }}
          />
        );
      case "batch":
        return (
          <GroupAction
            sel={layer.sel}
            op={layer.op}
            lib={lib}
            write={write}
            close={close}
            finish={() => {
              clear();
              close();
            }}
          />
        );
      case "edit":
      case "duplicate":
        return (
          <Editor
            lib={lib}
            source={layer.q}
            clone={layer.kind === "duplicate"}
            write={write}
            close={close}
            finish={detail}
          />
        );
      case "detail": {
        const item = selectedItem ? styles.attach(selectedItem) : undefined;
        return item ? (
          <Detail
            lib={lib}
            q={item}
            close={close}
            action={action}
            tag={(k) => {
              close();
              update({ ...empty, query: "", tag: k, scope: "all" });
            }}
          />
        ) : (
          <Modal title={t("notFound")} close={close}>
            <p>{t("changed")}</p>
          </Modal>
        );
      }
    }
  }
  const filtered =
    view.query || Object.keys(empty).some((k) => view[k as keyof View]);
  return (
    <>
      <Symbols />
      <div className="lib-workspace">
        <aside aria-label={t("library")}>
          <Sidebar
            campaignColor={styles.campaignColor}
            lib={lib}
            view={view}
            update={update}
            folder={setFolder}
          />
        </aside>
        <section className="library">
          {(error || styles.failed) && (
            <div role="alert" className="lib-error">
              {t(error || "previewError")}
              <button
                className="control"
                onClick={() => {
                  styles.retry();
                  void refresh();
                }}
              >
                {t("refresh")}
              </button>
            </div>
          )}
          <Toolbar
            view={view}
            title={title}
            update={update}
            menu={menu}
            filters={() => open({ kind: "filters" })}
            openNav={() => open({ kind: "nav" })}
            add={() =>
              travel(
                folder || view.campaign || view.tag ? "/new?library" : "/new",
              )
            }
            count={all.length}
          />
          <Selection
            page={page}
            all={all}
            selected={selected}
            toggle={toggle}
            on={group}
            print={() => printSelection(pick(lib, Array.from(selected, ([id, v]) => ({ id, v }))))}
            menu={menu}
            reset={clear}
            view={view}
            update={update}
          />
          {all.length ? (
            <>
              <Collection
                campaignColor={styles.campaignColor}
                lib={lib}
                page={page.map(styles.attach)}
                action={action}
                selected={selected}
                toggle={toggle}
                menu={menu}
                layout={view.layout}
              />
              <Pager
                page={cur}
                total={all.length}
                size={view.size}
                set={(page) => update({ page })}
                limit={(size) => update({ size })}
              />
            </>
          ) : (
            <div className="blank">
              <FolderSearch />
              <h2>{t(filtered ? "nothing" : "noCodes")}</h2>
              <p>
                {t(
                  filtered
                    ? "retry"
                    : view.scope === "fav"
                      ? "emptyFav"
                      : "emptyHint",
                )}
              </p>
              <button
                className="control"
                onClick={
                  filtered ? () => update({ ...empty, query: "" }) : resetView
                }
              >
                {t(filtered ? "clear" : "showAll")}
              </button>
            </div>
          )}
        </section>
      </div>
      {layer && <div key={layer.kind}>{overlay()}</div>}
      {pop && (
        <Popup {...pop} hide={() => show(null)}>
          {pop.body}
        </Popup>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <IconButton title={t("close")} onClick={() => notify("")}>
            <X />
          </IconButton>
        </div>
      )}
    </>
  );
}

export default function Dashboard({ baseUrl }: { baseUrl: string }) {
  const [library, set] = useState<Library | null>(null);
  const [error, fail] = useState("");
  const current = useRef<AbortController | null>(null);
  const account = useRef<string | null>(null);
  const refresh = useCallback(async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    try {
      const snapshot = await readLibrary(baseUrl, controller.signal);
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
  }, [baseUrl]);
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
  return (
    <div className="qrf-library">
      {library ? (
        <Shell
          key={library.account}
          lib={library}
          refresh={refresh}
          error={error}
        />
      ) : (
        <Loading error={error === "refreshError" ? "storageError" : error} />
      )}
    </div>
  );
}

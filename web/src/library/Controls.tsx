import { useEffect, useRef, useState } from "react";
import { batch, issue, saveFolder } from "./api";
import { Check, Trash2, FolderOpen, Info } from "lucide-react";
import {
  Modal,
  Select,
  IconButton,
  tags,
  campaigns,
  CampaignField,
  Pager,
} from "./common";
import {
  words,
  tagSuggestions,
  empty,
  kinds,
  statuses,
  palette,
  subset,
  type Library,
  type View,
  type Filters,
  type Folder,
  type Report,
  type Item,
  type Target,
  type Op,
} from "./model";
import { useUI } from "./strings";
import { actionIcons, type Jump } from "./catalog";
export type Write = <R>(fn: () => Promise<R>) => Promise<R>;
type Base = { lib: Library; write: Write; close: () => void };
export function FiltersPanel({
  lib,
  view,
  update,
  close,
}: {
  lib: Library;
  view: View;
  update: Jump;
  close: () => void;
}) {
  const { t, num, lang } = useUI();
  const [f, set] = useState<Filters>(
    Object.fromEntries(
      Object.keys(empty).map((k) => [k, view[k as keyof Filters]]),
    ) as Filters,
  );
  const change = (k: keyof Filters) => (v: string) =>
    set((p) => ({ ...p, [k]: v }));
  const invalid = !!(f.from && f.until && f.from > f.until);
  const n = subset(lib, { ...view, ...f }, lang).length;
  return (
    <Modal
      title={t("filters")}
      close={close}
      kind="small"
      footer={
        <>
          <button className="quiet" onClick={() => set({ ...empty })}>
            {t("clear")}
          </button>
          <button
            data-apply
            disabled={invalid}
            className="primary"
            onClick={() => {
              update(f);
              close();
            }}
          >
            {t("see")} · {num(n)}
          </button>
        </>
      }
    >
      <div className="form">
        <div className="two">
          <Select
            title={t("type")}
            value={f.kind}
            entries={kinds.map((k) => [k, t(k)])}
            blank={t("allTypes")}
            on={change("kind")}
          />
          <Select
            title={t("status")}
            value={f.status}
            entries={statuses.map((k) => [k, t("stat-" + k)])}
            blank={t("allStates")}
            on={change("status")}
          />
        </div>
        {f.status === "soon" && <p className="hint">{t("soonHint")}</p>}
        <Select
          title={t("campaign")}
          value={f.campaign}
          blank={t("allCampaigns")}
          entries={campaigns(lib).map((k) => [k, k])}
          on={change("campaign")}
        />
        <Select
          title={t("tagLabel")}
          value={f.tag}
          blank={t("allTags")}
          entries={tags(lib).map((k) => [k, "#" + k])}
          on={change("tag")}
        />
        <fieldset>
          <legend>{t("created")}</legend>
          <div className="two dates">
            {(["from", "until"] as const).map((k) => (
              <label key={k} className="field">
                <span>{t(k)}</span>
                <input
                  type="date"
                  value={f[k]}
                  onChange={(e) => change(k)(e.target.value)}
                />
              </label>
            ))}
          </div>
          {invalid && (
            <p className="error" role="alert">
              {t("invalidDates")}
            </p>
          )}
        </fieldset>
      </div>
    </Modal>
  );
}
export function FolderForm({
  lib,
  write,
  folder,
  close,
  finish,
}: Base & { folder?: Folder; finish: (id: string, remove: boolean) => void }) {
  const { t } = useUI();
  const init = folder ? folder.label : "";
  const [name, set] = useState(init),
    [color, pick] = useState(folder?.color ?? palette[2]),
    [remove, ask] = useState(false),
    [busy, run] = useState(false),
    [err, fail] = useState("");
  const duplicate = (d: Library) =>
    d.folders.some(
      (f) =>
        f.id !== folder?.id &&
        f.label.toLowerCase() === name.trim().toLowerCase(),
    );
  const bad = duplicate(lib);
  async function apply() {
    if (busy) return;
    run(true);
    try {
      const id = await write(() =>
        saveFolder(lib.account, folder, name.trim(), color, remove),
      );
      finish(id, remove);
    } catch (e) {
      fail(issue(e));
    } finally {
      run(false);
    }
  }
  return (
    <Modal
      title={t(remove ? "removeFolder" : folder ? "editFolder" : "newFolder")}
      kind="small"
      blocked={busy}
      close={close}
      footer={
        <>
          {folder && !remove && (
            <IconButton
              disabled={busy}
              className="red"
              title={t("removeFolder")}
              onClick={() => ask(true)}
            >
              <Trash2 />
            </IconButton>
          )}
          <button
            className="control push"
            disabled={busy}
            onClick={() => (remove ? ask(false) : close())}
          >
            {t("cancel")}
          </button>
          <button
            className={"primary" + (remove ? " danger" : "")}
            disabled={busy || (!remove && (!name.trim() || bad))}
            form="folder-form"
          >
            {t(remove ? "removeFolder" : "save")}
          </button>
        </>
      }
    >
      <form
        id="folder-form"
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void apply();
        }}
      >
        {remove ? (
          <>
            <b>{init}</b>
            <p>{t("emptyFolder")}</p>
          </>
        ) : (
          <>
            <label className="field">
              <span>{t("folderName")}</span>
              <input
                required
                maxLength={40}
                data-focus
                value={name}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <fieldset>
              <legend>{t("color")}</legend>
              <div className="swatches">
                {palette.map((k, i) => (
                  <button
                    aria-label={t("color") + " " + (i + 1)}
                    aria-pressed={color === k}
                    type="button"
                    key={k}
                    style={{ background: k }}
                    onClick={() => pick(k)}
                  >
                    {color === k && <Check />}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
        {(err || bad) && (
          <p className="error" role="alert">
            {t(bad ? "folderDup" : err)}
          </p>
        )}
      </form>
    </Modal>
  );
}
function needsReview(rows: Report[]) {
  return rows.some((r) => r.result === "unknown" || r.result === "pending");
}
function Results({ items, rows }: { items: Item[]; rows: Report[] }) {
  const { t, num } = useUI();
  const [skip, filter] = useState(false),
    [p, page] = useState(1);
  const map = new Map(items.map((q) => [q.id, q]));
  const missed = rows.filter((r) => r.result !== "ok");
  const all = skip ? missed : rows,
    cur = Math.min(p, Math.ceil(all.length / 10) || 1);
  return (
    <div className="results">
      <div className="outcomes">
        <button
          type="button"
          aria-pressed={!skip}
          onClick={() => {
            filter(false);
            page(1);
          }}
        >
          {t("allStates")} · {num(rows.length)}
        </button>
        <button
          type="button"
          disabled={!missed.length}
          aria-pressed={skip}
          onClick={() => {
            filter(true);
            page(1);
          }}
        >
          {t(needsReview(rows) ? "toReview" : "skipped")} · {num(missed.length)}
        </button>
      </div>
      {all.slice((cur - 1) * 10, cur * 10).map((row) => {
        const q = map.get(row.id);
        return (
          <div className="result-row" key={row.id}>
            <span>
              {q ? q.title : row.id}
              <small>{row.id}</small>
            </span>
            <span className={row.result === "ok" ? "green" : "muted"}>
              {row.result === "ok" ? <Check /> : <Info />}
              {t(row.result)}
            </span>
          </div>
        );
      })}
      <Pager
        page={cur}
        total={all.length}
        set={(n) => {
          page(n);
          document.querySelector(".modal-body")?.scrollTo(0, 0);
        }}
        size={10}
      />
    </div>
  );
}
export function GroupAction({
  lib,
  write,
  sel,
  op,
  close,
  finish,
}: Base & { sel: Target; op: Op; finish: () => void }) {
  const { t, num } = useUI();
  const [value, set] = useState(""),
    [busy, run] = useState(false),
    [error, fail] = useState(""),
    [progress, mark] = useState(0);
  const cancel = useRef<AbortController | null>(null);
  useEffect(() => () => cancel.current?.abort(), []);
  const [report, done] = useState<Report[] | null>(null);
  const [folderChosen, choose] = useState(false);
  const [newCampaignEnabled, newCampaign] = useState(false);
  const val = value.trim();
  const tooMany =
    words(val).length > 12 || words(val).some((k) => Array.from(k).length > 24);
  const invalid =
    (op === "tag" && (!words(value).length || tooMany)) ||
    (["move", "assign"].includes(op) && !folderChosen) ||
    (op === "assign" && newCampaignEnabled && !value.trim());
  const I = actionIcons[op];
  const [preview, updatePreview] = useState<{
    val: string;
    rows?: Report[];
    error?: string;
  }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (invalid || report) return;
    const controller = new AbortController();
    const id = setTimeout(
      () => {
        batch(sel, { op, val }, false, controller.signal).then(
          (rows) => {
            if (!controller.signal.aborted) updatePreview({ val, rows });
          },
          (err) => {
            if (!controller.signal.aborted)
              updatePreview({ val, error: issue(err) });
          },
        );
      },
      op === "tag" || op === "assign" ? 160 : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(id);
    };
  }, [op, val, sel, invalid, report, attempt]);
  const confirmed = !invalid && preview?.val === val ? preview : undefined;
  const list = report ?? confirmed?.rows ?? [];
  const count = list.filter((r) => r.result === "ok").length;
  async function apply() {
    if (report || invalid || busy || !count) return;
    run(true);
    fail("");
    try {
      let rows: Report[];
      if (op === "download") {
        cancel.current = new AbortController();
        mark(0);
        const { bundle } = await import("./export");
        rows = await bundle(lib, sel, list, mark, cancel.current.signal);
      } else {
        // Limit writes to rows in the confirmed preview. Never expand its scope.
        const eligible = sel.refs.filter((_, i) => list[i].result === "ok");
        const changed = await write(() =>
          batch({ ...sel, refs: eligible }, { op, val }, true),
        );
        let i = 0;
        rows = list.map((row) => (row.result === "ok" ? changed[i++] : row));
      }
      done(rows);
      document.querySelector(".modal-body")?.scrollTo(0, 0);
    } catch (e) {
      if (!cancel.current?.signal.aborted) fail(issue(e));
    } finally {
      cancel.current = null;
      run(false);
    }
  }
  const end = report ? finish : close;
  return (
    <Modal
      title={report ? t("resultTitle") : t(op)}
      close={end}
      blocked={busy}
      kind="group"
      footer={
        report ? (
          <button data-done className="primary" onClick={end}>
            {t("done")}
          </button>
        ) : (
          <>
            <button
              className="control"
              disabled={busy && op !== "download"}
              onClick={() => {
                cancel.current?.abort();
                close();
              }}
            >
              {t("cancel")}
            </button>
            <button
              data-apply
              className="primary"
              form="apply"
              disabled={busy || !count || invalid}
            >
              <I />
              {t(op === "download" ? "zip" : op)}
              {!!count && !invalid ? " · " + num(count) : ""}
            </button>
          </>
        )
      }
    >
      <form
        className="form"
        id="apply"
        onSubmit={(e) => {
          e.preventDefault();
          void apply();
        }}
      >
        <fieldset className="batch-fields" disabled={busy}>
          {!report && (
            <>
              {op === "move" && (
                <div className="folder-choices">
                  {[
                    { id: "", color: "var(--dim)", label: t("loose") },
                    ...lib.folders,
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={folderChosen && value === f.id}
                      onClick={() => {
                        set(f.id);
                        choose(true);
                      }}
                    >
                      <FolderOpen style={{ color: f.color }} />
                      {f.label}
                      {folderChosen && value === f.id && (
                        <Check className="end" />
                      )}
                    </button>
                  ))}
                </div>
              )}
              {op === "assign" && (
                <CampaignField
                  lib={lib}
                  pending={!folderChosen}
                  setCustom={newCampaign}
                  value={value}
                  set={(v) => {
                    set(v);
                    choose(true);
                  }}
                />
              )}
              {op === "tag" && (
                <>
                  <label className="field">
                    <span>{t("tags")}</span>
                    <input
                      data-focus
                      maxLength={310}
                      value={value}
                      onChange={(e) => set(e.target.value)}
                      placeholder="vip, 2026"
                    />
                    <small>{t("eachTag")}</small>
                  </label>
                  <div className="chips">
                    {tagSuggestions(tags(lib), value).map(
                      ({ tag: k, value: next }) => (
                        <button type="button" key={k} onClick={() => set(next)}>
                          #{k}
                        </button>
                      ),
                    )}
                  </div>
                  {value && tooMany && (
                    <small className="error">{t("tagLimit")}</small>
                  )}
                </>
              )}
              {["pause", "resume", "download"].includes(op) && (
                <p>
                  {t(
                    op === "pause"
                      ? "pausedHint"
                      : op === "resume"
                        ? "resumeHint"
                        : "downloadHint",
                  )}
                </p>
              )}
            </>
          )}
        </fieldset>
        {!report && !invalid && !confirmed && (
          <span role="status">{t("checking")}</span>
        )}
        {!report && confirmed?.error && (
          <p role="alert" className="error">
            {t(confirmed.error)}
            <button
              className="control"
              type="button"
              onClick={() => {
                updatePreview(undefined);
                retry((n) => n + 1);
              }}
            >
              {t("refresh")}
            </button>
          </p>
        )}
        {!!list.length && (
          <div className="impact" aria-live="polite">
            <div>
              {t("total")}
              <strong>{num(list.length)}</strong>
            </div>
            <div>
              {t(report ? "ok" : "affected")}
              <strong className="green" data-eligible>
                {num(count)}
              </strong>
            </div>
            <div>
              {t(needsReview(list) ? "toReview" : "skipped")}
              <strong data-skipped>{num(list.length - count)}</strong>
            </div>
          </div>
        )}
        {report && needsReview(report) && (
          <p className="error" role="alert">
            {t("unconfirmedHint")}
          </p>
        )}
        {busy && op === "download" ? (
          <>
            <span>
              {t("exporting")} {num(progress)} / {num(count)}
            </span>
            <progress value={progress} max={count} />
          </>
        ) : report ? (
          <Results items={lib.items} rows={report} />
        ) : (
          !!list.length && (
            <>
              {list.length > count && (
                <div className="warnings">
                  {[...new Set(list.map((r) => r.result))]
                    .filter((reason) => reason !== "ok")
                    .map((k) => (
                      <span key={k}>
                        {t(k)}{" "}
                        <b>{num(list.filter((r) => r.result === k).length)}</b>
                      </span>
                    ))}
                </div>
              )}
              {!count && <Results items={lib.items} rows={list} />}
              <p className="hint">{t("bulkHint")}</p>
              {op === "download" && <p className="hint">{t("printHint")}</p>}
              {op === "download" &&
                lib.items.some(
                  (q) =>
                    q.kind === "wifi" &&
                    list.some((r) => r.id === q.id && r.result === "ok"),
                ) && <p className="hint">{t("wifiWarning")}</p>}
            </>
          )
        )}
        {error && (
          <p role="alert" className="error">
            {t(error)}
          </p>
        )}
      </form>
    </Modal>
  );
}

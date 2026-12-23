import { structured, copyEvent, structuredLabel } from "../lib/structured";
import { printSelection } from "../workshop/handoff";
import { ReportLink } from "../components/ReportLink";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Clipboard,
  Copy,
  Download,
  Palette,
  Printer,
  Pencil,
  Star,
  X,
} from "lucide-react";
import { Artwork } from "./Scenery";
import {
  CampaignField,
  folderChoices,
  IconButton,
  Modal,
  Select,
  Status,
} from "./common";
import type { Write } from "./Controls";
import { issue, saveCode } from "./api";
import { parseEmailPayload, parseWifiPayload } from "../lib/format";
import { buildWifiPayload, buildEmailPayload } from "../lib/payload";
import { LinkRoute, useShortLink } from "../components/LinkRoute";
import { useText } from "../lib/i18n";
import {
  dateField,
  expiry,
  words,
  type Library,
  type Item,
  type T,
} from "./model";
import { printed, target } from "./qr";
import { useUI } from "./strings";
import type { DialogAction } from "./catalog";

type Base = { lib: Library; close: () => void };
export function Detail({
  lib,
  q,
  close,
  action,
  tag,
}: Base & {
  q: Item;
  action: (k: DialogAction, q: Item) => void;
  tag: (k: string) => void;
}) {
  const { t, date, num } = useUI();
  const folder = lib.folders.find((f) => f.id === q.folder);
  const dyn = q.kind === "dynamic";
  const link = useShortLink(dyn || q.kind === "url" ? q.url : null);
  const [copy, set] = useState("");
  const local = printed(q);
  const node = useRef<HTMLSpanElement>(null);
  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(local);
      set("copied");
    } catch {
      window.getSelection()?.selectAllChildren(node.current!);
      set("copyFail");
    }
  }
  useEffect(() => {
    if (copy) {
      const id = setTimeout(() => set(""), 2300);
      return () => clearTimeout(id);
    }
  }, [copy]);
  return (
    <Modal
      title={q.title}
      sub={
        <div className="under">
          <Status item={q} full />
          <span>{q.campaign || t("noCampaign")}</span>
        </div>
      }
      kind="detail"
      close={close}
      footer={
        <>
          <button
            className="quiet"
            data-cmd="duplicate"
            onClick={() => action("duplicate", q)}
          >
            <Copy />
            {t("duplicate")}
          </button>
          <button
            className="control push"
            data-cmd="edit"
            onClick={() => action("edit", q)}
          >
            <Pencil />
            {t("edit")}
          </button>
          <button
            className="primary"
            data-cmd="download"
            onClick={() => action("download", q)}
          >
            <Download />
            {t("download")}
          </button>
        </>
      }
    >
      <div className="detail-grid">
        <div className="art-actions">
          <div className="poster">
            <Artwork q={q} owner={lib.account} />
            <IconButton
              className={"star" + (q.star ? " starred" : "")}
              title={t(q.star ? "delFav" : "addFav")}
              aria-pressed={q.star}
              onClick={() => action("star", q)}
            >
              <Star />
            </IconButton>
          </div>
          <button
            className="control"
            data-cmd="design"
            onClick={() => action("design", q)}
          >
            <Palette />
            {t("editDesign")}
          </button>
          <button
            className="control"
            data-cmd="labels"
            onClick={() => printSelection({ account: lib.account, refs: [{ id: q.id, v: q.v }] })}
          >
            <Printer />{t("studioPrint")}
          </button>
          <ReportLink id={q.id} className="control" />
          <a className="quiet" data-full href={"/" + encodeURIComponent(q.id)}>
            {t(dyn ? "stats" : "full")} <ArrowUpRight />
          </a>
        </div>
        <dl className="facts">
          {dyn && (
            <div className="span">
              <dt>{t("printed")}</dt>
              <dd className="printed">
                <span ref={node}>{local}</span>
                <IconButton title={t("copyLink")} onClick={copyUrl}>
                  {copy === "copied" ? <Check /> : <Clipboard />}
                </IconButton>
              </dd>
              <dd className="copy-note">
                <small role="status">{copy ? t(copy) : ""}</small>
              </dd>
            </div>
          )}
          <div className="span">
            <dt>
              {t(
                dyn ? "destination" : q.kind === "wifi" ? "secret" : "payload",
              )}
            </dt>
            <dd className="payload">{target(q) || "—"}</dd>
            {link && <dd><LinkRoute link={link} dynamic={dyn} /></dd>}
          </div>
          <div>
            <dt>{t("type")}</dt>
            <dd>{t(q.kind)}</dd>
          </div>
          <div>
            <dt>{t("scans")}</dt>
            <dd>{dyn ? num(q.scans) : t("noStats")}</dd>
          </div>
          <div>
            <dt>{t("created")}</dt>
            <dd>{date(q.created)}</dd>
          </div>
          {dyn && (
            <div>
              <dt>{t("date")}</dt>
              <dd>{date(q.expires)}</dd>
            </div>
          )}
          <div>
            <dt>{t("folder")}</dt>
            <dd>{folder ? folder.label : t("loose")}</dd>
          </div>
          {!!q.tags.length && (
            <div className="span">
              <dt>{t("tags")}</dt>
              <dd className="chips">
                {q.tags.map((k) => (
                  <button key={k} onClick={() => tag(k)}>
                    #{k}
                  </button>
                ))}
              </dd>
            </div>
          )}
        </dl>
      </div>
    </Modal>
  );
}
type Draft = {
  title: string;
  kind: Item["kind"];
  url: string;
  raw: string;
  campaign: string;
  folder: string;
  tags: string;
  expires: string;
};
const fields: Record<keyof Draft, string> = {
  title: "newTitle",
  kind: "type",
  url: "destination",
  raw: "payload",
  campaign: "campaign",
  folder: "folder",
  tags: "tags",
  expires: "date",
};
function init(q: Item | null, t: T, clone: boolean): Draft {
  return {
    title: q
      ? clone
        ? Array.from(t("newCopy").replace("{name}", () => q.title))
            .slice(0, 100)
            .join("")
        : q.title
      : "",
    kind: q?.kind || "dynamic",
    url: q?.url || "",
    raw: q?.raw || "",
    campaign: q?.campaign || "",
    folder: q?.folder || "",
    tags: q?.tags.join(", ") || "",
    expires: q && !clone ? dateField(q.expires) : "",
  };
}
function webUrl(s: string) {
  try {
    const u = new URL(s);
    return (
      ["https:", "http:"].includes(u.protocol) &&
      !!u.hostname &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
}
function Changes({
  base,
  cur,
  draft,
  lib,
}: {
  base: Draft;
  cur: Draft;
  draft: Draft;
  lib: Library;
}) {
  const { t } = useUI();
  const display = (k: keyof Draft, v: string) => {
    if (k === "folder") {
      const f = lib.folders.find((f) => f.id === v);
      return f ? f.label : t("loose");
    }
    if (k === "raw" && cur.kind === "wifi")
      return parseWifiPayload(v)?.ssid || "Wi-Fi";
    if (k === "raw" && structured(cur.kind)) return structuredLabel(cur.kind, v);
    return k === "kind" ? t(v) : v || "—";
  };
  const changed = (Object.keys(base) as (keyof Draft)[]).filter(
    (k) => cur[k] !== base[k],
  );
  return (
    <div className="changes">
      {changed.map((k) => (
        <div key={k}>
          <b>{t(fields[k])}</b>
          <div className="two">
            <p>
              <small>{t("current")}</small>
              {display(k, cur[k])}
            </p>
            <p>
              <small>{t("draft")}</small>
              {display(k, draft[k])}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
const StructuredFields = lazy(() => import("../workshop/StructuredFields"));

function CopyPayload({
  draft,
  set,
}: {
  draft: Draft;
  set: (v: string) => void;
}) {
  const { t } = useUI();
  const { t: label } = useText();
  if (structured(draft.kind)) {
    return (
      <Suspense fallback={<div className="skeleton h-24" />}>
        <StructuredFields kind={draft.kind} raw={draft.raw} onValue={set} />
      </Suspense>
    );
  }
  const wifi = draft.kind === "wifi" && parseWifiPayload(draft.raw);
  if (wifi) {
    const on = (change: Partial<typeof wifi>) => {
      const next = { ...wifi, ...change };
      set(
        buildWifiPayload(next.ssid, next.password, next.security, next.hidden),
      );
    };
    return (
      <>
        <label className="field">
          <span>{label("network")}</span>
          <input
            name="ssid"
            autoComplete="off"
            required
            value={wifi.ssid}
            onChange={(e) => on({ ssid: e.target.value })}
          />
        </label>
        <Select
          title={label("security")}
          value={wifi.security}
          entries={[
            ["WPA", "WPA / WPA2"],
            ["WEP", "WEP"],
            ["nopass", label("openNetwork")],
          ]}
          on={(v) => on({ security: v as typeof wifi.security })}
        />
        {wifi.security !== "nopass" && (
          <label className="field">
            <span>{label("password")}</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={wifi.password}
              onChange={(e) => on({ password: e.target.value })}
            />
          </label>
        )}
        <label>
          <input
            type="checkbox"
            checked={wifi.hidden}
            onChange={(e) => on({ hidden: e.target.checked })}
          />{" "}
          {label("hidden")}
        </label>
      </>
    );
  }
  const mail = draft.kind === "email" && parseEmailPayload(draft.raw);
  if (mail)
    return (
      <>
        <label className="field">
          <span>{label("to")}</span>
          <input
            type="email"
            required
            value={mail.to}
            onChange={(e) =>
              set(buildEmailPayload(e.target.value, mail.subject, mail.body))
            }
          />
        </label>
        <label className="field">
          <span>{label("subject")}</span>
          <input
            value={mail.subject}
            onChange={(e) =>
              set(buildEmailPayload(mail.to, e.target.value, mail.body))
            }
          />
        </label>
        <label className="field">
          <span>{label("message")}</span>
          <textarea
            rows={3}
            value={mail.body}
            onChange={(e) =>
              set(buildEmailPayload(mail.to, mail.subject, e.target.value))
            }
          />
        </label>
      </>
    );
  return (
    <label className="field">
      <span>
        {t("payload")} · {t(draft.kind)}
      </span>
      {draft.kind === "url" ? (
        <input
          type="url"
          required
          value={draft.raw}
          onChange={(e) => set(e.target.value)}
        />
      ) : (
        <textarea
          name="raw"
          rows={3}
          required
          maxLength={2000}
          value={draft.raw}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </label>
  );
}

export function Editor({
  lib,
  source,
  clone,
  write,
  close,
  finish,
}: Base & {
  source: Item;
  clone: boolean;
  write: Write;
  finish: (id: string) => void;
}) {
  const { t } = useUI();
  const [original, setOriginal] = useState(source);
  const initial = init(original, t, clone);
  const [draft, set] = useState<Draft>(initial);
  const [error, fail] = useState("");
  const [review, ask] = useState(false);
  const [busy, run] = useState(false);
  const latest = lib.items.find((q) => q.id === original?.id);
  const current = init(latest || null, t, clone);
  const conflict = !!original && latest?.v !== original.v;
  const editing = !clone,
    dyn = draft.kind === "dynamic";
  const tags = words(draft.tags);
  const newDest = editing && dyn && draft.url.trim() !== original.url;
  const changedDate = initial.expires !== draft.expires;
  const folderGone =
    !!draft.folder && !lib.folders.some((f) => f.id === draft.folder);
  const invalid = folderGone
    ? "changed"
    : !draft.title.trim()
      ? "empty"
      : dyn && !webUrl(draft.url.trim())
        ? "invalidUrl"
        : !dyn && !draft.raw.trim()
          ? "empty"
          : changedDate &&
              draft.expires &&
              draft.expires < dateField(Date.now())
            ? "newDate"
            : tags.length > 12 || tags.some((k) => Array.from(k).length > 24)
              ? "tagLimit"
              : "";
  const change = (k: keyof Draft) => (v: string) => {
    set((d) => ({ ...d, [k]: v }));
    ask(false);
    fail("");
  };
  const resolve = (keep: boolean) => {
    if (!latest) return;
    const next = { ...current };
    if (keep) {
      for (const k of Object.keys(initial) as (keyof Draft)[]) {
        if (draft[k] !== initial[k]) Object.assign(next, { [k]: draft[k] });
      }
    }
    if (next.folder && !lib.folders.some((f) => f.id === next.folder))
      next.folder = "";
    set(next);
    setOriginal(latest);
    ask(false);
    fail("");
  };
  async function save() {
    if (busy || invalid || conflict) return;
    if (newDest && !review) {
      ask(true);
      document.querySelector(".modal-body")?.scrollTo(0, 0);
      return;
    }
    run(true);
    try {
      const expiresAt = draft.expires
        ? new Date(expiry(draft.expires)).toISOString()
        : null;
      const fields = {
        title: draft.title.trim(),
        campaign: draft.campaign.trim() || null,
        library: {
          folderId: draft.folder,
          tags,
          ...(!clone ? { revision: original.v } : {}),
        },
        ...(dyn && (clone || newDest)
          ? { destinationUrl: draft.url.trim() }
          : {}),
        ...(dyn && (clone || changedDate) ? { expiresAt } : {}),
        ...(clone
          ? {
              copyDesign: { id: original.id, revision: original.v },
              type: dyn ? "dynamic" : "static",
              description: original.description,
              ...(!dyn
                ? {
                    staticPayload: draft.kind === "event" ? copyEvent(draft.raw) : draft.raw,
                    staticKind: draft.kind,
                  }
                : {}),
            }
          : {}),
      };
      const id = await write(() =>
        saveCode(lib.account, original, clone, fields),
      );
      finish(id);
    } catch (e) {
      fail(issue(e));
    } finally {
      run(false);
    }
  }
  const footer =
    conflict && latest ? (
      <>
        <button
          className="control"
          key="curr"
          data-current
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.preventDefault();
            resolve(false);
          }}
        >
          {t("useCurrent")}
        </button>
        <button
          className="primary"
          key="keep"
          data-keep
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.preventDefault();
            resolve(true);
          }}
        >
          {t("keepDraft")}
        </button>
      </>
    ) : (
      <>
        <button
          className="control push"
          type="button"
          key="cancel"
          disabled={busy}
          onClick={() => (review ? ask(false) : close())}
        >
          {t(review ? "back" : "cancel")}
        </button>
        <button
          className="primary"
          key="save"
          type="submit"
          form="editor"
          data-save
          disabled={busy || !!invalid || conflict}
        >
          {t(
            review
              ? "confirm"
              : newDest
                ? "review"
                : editing
                  ? "save"
                  : "create",
          )}
        </button>
      </>
    );
  return (
    <Modal
      title={t(clone ? "duplicate" : editing ? "edit" : "new")}
      kind="edit-modal"
      blocked={busy}
      close={close}
      footer={footer}
    >
      <form
        id="editor"
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {conflict ? (
          <div className="conflict" role="alert">
            <strong>
              <AlertTriangle />
              {t("conflict")}
            </strong>
            {latest ? (
              <>
                <p>{t("draftHint")}</p>
                <Changes lib={lib} base={initial} cur={current} draft={draft} />
              </>
            ) : (
              <p>{t("notFound")}</p>
            )}
          </div>
        ) : review ? (
          <div className="review">
            <p>{t("changeHint")}</p>
            <div>
              <small>{t("previous")}</small>
              {original?.url}
            </div>
            <div>
              <small>{t("next")}</small>
              {draft.url.trim()}
            </div>
          </div>
        ) : (
          <>
            {clone && <p className="hint">{t("copyStyle")}</p>}
            <label className="field">
              <span>{t("newTitle")}</span>
              <input
                name="title"
                data-focus
                required
                maxLength={100}
                autoComplete="off"
                value={draft.title}
                onChange={(e) => change("title")(e.target.value)}
              />
            </label>
            {dyn ? (
              <label className="field">
                <span>{t("destination")}</span>
                <input
                  type="url"
                  name="url"
                  placeholder="https://example.org/"
                  required
                  maxLength={2048}
                  autoComplete="off"
                  value={draft.url}
                  onChange={(e) => change("url")(e.target.value)}
                />
              </label>
            ) : editing ? (
              <p className="hint">{t("staticHint")}</p>
            ) : (
              <CopyPayload draft={draft} set={change("raw")} />
            )}
            <div className="two">
              <Select
                title={t("folder")}
                value={draft.folder}
                on={change("folder")}
                entries={folderChoices(lib)}
                blank={t("loose")}
              />
              <CampaignField
                value={draft.campaign}
                set={change("campaign")}
                lib={lib}
              />
            </div>
            <label className="field">
              <span>{t("tags")}</span>
              <input
                name="tags"
                autoComplete="off"
                maxLength={310}
                value={draft.tags}
                onChange={(e) => change("tags")(e.target.value)}
              />
              <small>{t("eachTag")}</small>
            </label>
            {dyn && (
              <div className="expiration">
                <label className="field">
                  <span>{t("date")}</span>
                  <input
                    type="date"
                    name="expiry"
                    value={draft.expires}
                    onChange={(e) => change("expires")(e.target.value)}
                  />
                </label>
                {draft.expires && (
                  <IconButton
                    title={t("removeDate")}
                    onClick={() => change("expires")("")}
                  >
                    <X />
                  </IconButton>
                )}
              </div>
            )}
            {editing && (
              <a
                className="quiet"
                href={"/" + encodeURIComponent(original.id) + "/edit"}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("advanced")} <ArrowUpRight />
              </a>
            )}
          </>
        )}
        {(error ||
          (invalid &&
            invalid !== "empty" &&
            (invalid !== "invalidUrl" || draft.url.trim()))) && (
          <span className="error" role="alert">
            {t(error || invalid)}
          </span>
        )}
      </form>
    </Modal>
  );
}

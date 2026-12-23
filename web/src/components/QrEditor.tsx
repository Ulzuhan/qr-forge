import { MapPin, ContactRound } from "lucide-react";
import { structured, type StructuredKind } from "../lib/structured";
import type { Draft } from "../workshop/model";
import { translator } from "../studio/i18n";
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { restore } from "../library/context";
import { words } from "../library/model";
import { crearQr, editarQr, folderOptions, type FolderOptions, type Qr, type StaticKind } from "../lib/api";
import {
  fromLocalInputValue,
  normalizeSlug,
  parseEmailPayload,
  parseWifiPayload,
  toLocalInputValue,
  withScheme,
  type WifiFields,
} from "../lib/format";
import { buildEmailPayload, buildWifiPayload, targetOf } from "../lib/payload";
import { shortUrl } from "../lib/url";
import { useNavigation } from "../navigation";
import { Button, ButtonLink } from "../ui/Button";
import { Field, Input, Switch, Select, Textarea } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Dialog } from "../ui/Dialog";
import { useText, errorKey, type Key } from "../lib/i18n";
import { qrMatrix } from "../lib/qr";
import { TypePill } from "./QrCard";
import { Segmented } from "../ui/Segmented";
import { flash } from "../ui/Toast";
import {
  IconBolt,
  IconBox,
  IconCalendar,
  IconChevron,
  IconLink,
  IconMail,
  IconText,
  IconWifi,
  IconArrowRight,
  IconPrinter,
  IconShield,
} from "../ui/icons";
import { LinkRoute, useShortLink } from "./LinkRoute";
import { QrTile } from "./QrTile";

const StructuredFields = lazy(() => import("../workshop/StructuredFields"));

/**
 * Lo que otra herramienta ha decidido por quien llega, ya validado por el
 * servidor (internal/httpapi/paginas.go). Aquí sólo se pinta.
 */
export type Initial = { url: string; title: string; from: "linkup" | null };

type Props = { baseUrl: string } & (
  { mode: "create"; owner: string; initial?: Initial | null } | { mode: "edit"; qr: Qr }
);

/**
 * El editor de un código, para crear y para cambiar. A la izquierda el
 * formulario; a la derecha el código tal como va a quedar, dibujado mientras
 * se escribe. Un dinámico ya creado no cambia nunca de imagen, y aquí se ve.
 */
export function QrEditor(props: Props) {
  const { t, lang } = useText();
  const router = useNavigation();
  const editing = props.mode === "edit" ? props.qr : null;
  const initial = props.mode === "create" ? (props.initial ?? null) : null;

  // Con intención se abre en estático: quien viene de LinkUp ya tiene un
  // enlace que redirige, y hacerlo dinámico otra vez añadiría un salto y un
  // segundo contador para la misma cosa. Puede cambiarlo.
  const [type, setType] = useState<"dynamic" | "static">(editing?.type ?? (initial ? "static" : "dynamic"));
  const [kind, setKind] = useState<StaticKind>(editing?.staticKind ?? "url");

  const [structuredDrafts, setDrafts] = useState<Partial<Record<StructuredKind, Draft>>>({});
  const [structuredRaw, setStructuredRaw] = useState<Partial<Record<StructuredKind, string>>>(() =>
    editing && structured(editing.staticKind) ? { [editing.staticKind]: editing.staticPayload ?? "" } : {},
  );
  const [title, setTitle] = useState(editing?.title ?? initial?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [campaign, setCampaign] = useState(editing?.campaign ?? "");
  const [options, setOptions] = useState<FolderOptions | null>(null);
  const [folder, setFolder] = useState("");
  const [tagText, setTags] = useState("");
  const owner = props.mode === "create" ? props.owner : undefined;
  const [error, setError] = useState<Key | null>(null);
  const [lookupFailed, lookup] = useState(false);
  const [attempt, retry] = useState(0);
  const id = editing?.id ?? "";
  const fromLibrary = !editing && !initial && new URLSearchParams(location.search).has("library");
  useEffect(() => {
    const controller = new AbortController();
    folderOptions(id, controller.signal, owner).then((data) => {
      if (controller.signal.aborted) return;
      setOptions(data);
      const previous = fromLibrary ? restore(data.owner).view : null;
      setFolder(data.library?.folderId ?? data.folders.find((f) => f.id === previous?.scope)?.id ?? "");
      setTags(data.library?.tags.join(", ") ?? previous?.tag ?? "");
      if (previous?.campaign) setCampaign((value) => value || previous.campaign);
      lookup(false);
    }, (reason) => {
      if (controller.signal.aborted) return;
      if (errorKey(reason) === "ownerChanged") setError("ownerChanged");
      else lookup(true);
    });
    return () => controller.abort();
  }, [id, attempt, fromLibrary, owner]);
  const tags = words(tagText);
  const invalidTags = tags.length > 12 || tags.some((k) => Array.from(k).length > 24);
  const [customSlug, setCustomSlug] = useState("");
  const [expiresAt, setExpiresAt] = useState(toLocalInputValue(editing?.expiresAt));

  const [destinationUrl, setDestinationUrl] = useState(editing?.destinationUrl ?? initial?.url ?? "");
  const [staticUrl, setStaticUrl] = useState(
    editing?.staticKind === "url" ? (editing.staticPayload ?? "") : (initial?.url ?? ""),
  );
  const parsedWifi = editing?.staticKind === "wifi" ? parseWifiPayload(editing.staticPayload ?? "") : null;
  const parsedEmail = editing?.staticKind === "email" ? parseEmailPayload(editing.staticPayload ?? "") : null;
  const [wifi, setWifi] = useState<WifiFields>(
    parsedWifi ?? { ssid: "", password: "", security: "WPA", hidden: false },
  );
  const [email, setEmail] = useState(parsedEmail ?? { to: "", subject: "", body: "" });
  const [text, setText] = useState(editing?.staticKind === "text" ? (editing.staticPayload ?? "") : "");
  // Un payload guardado que no se deja leer se edita tal cual, sin inventarle campos.
  const rawMode = Boolean(
    editing &&
    editing.type === "static" &&
    ((editing.staticKind === "wifi" && !parsedWifi) || (editing.staticKind === "email" && !parsedEmail)),
  );
  const [rawPayload, setRawPayload] = useState(editing?.staticPayload ?? "");

  const [busy, setBusy] = useState(false);
  const libraryPending = (fromLibrary && !options) || error === "ownerChanged";
  const [review, setReview] = useState(false);
  const [replaceImage, setReplaceImage] = useState(false);
  useEffect(() => {
    if (!editing || location.hash !== "#expiry") return;
    // Un fragmento idéntico al id del input hace que Firefox desplace el
    // campo por encima de su etiqueta cuando termina de cargar el formulario.
    const frame = requestAnimationFrame(() => {
      const field = document.getElementById("expiresAt");
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [editing]);
  const locked = editing?.type === "static" && !replaceImage;

  const staticPayload = useMemo(() => {
    if (locked) return editing?.staticPayload ?? "";
    if (rawMode) return rawPayload;
    switch (kind) {
      case "url":
        return staticUrl.trim();
      case "wifi":
        return wifi.ssid ? buildWifiPayload(wifi.ssid, wifi.password, wifi.security, wifi.hidden) : "";
      case "email":
        return email.to ? buildEmailPayload(email.to.trim(), email.subject, email.body) : "";
      case "text":
        return text;
      case "contact":
      case "event":
      case "location":
        return structuredRaw[kind] ?? "";
    }
  }, [locked, editing, rawMode, rawPayload, kind, staticUrl, wifi, email, text, structuredRaw]);

  const [detached, setDetached] = useState(false);
  const link = useShortLink(type === "dynamic" ? destinationUrl : kind === "url" ? staticPayload : null);
  const focused = !detached && initial?.from === "linkup" && !!link;
  function changeAddress() {
    setDetached(true);
    requestAnimationFrame(() => {
      const input = document.getElementById(dynamic ? "destinationUrl" : "staticUrl") as HTMLInputElement | null;
      input?.focus();
      input?.select();
    });
  }
  const slug = normalizeSlug(customSlug);
  const previewValue =
    type === "dynamic"
      ? editing
        ? shortUrl(props.baseUrl, editing.id)
        : slug
          ? shortUrl(props.baseUrl, slug)
          : link ? "" : "https://example.com/"
      : staticPayload;
  const previewExact = type === "static" || Boolean(editing) || slug.length > 0;

  const dynamic = type === "dynamic";
  const next = withScheme(destinationUrl);
  const changed =
    editing && (dynamic ? next !== editing.destinationUrl : !locked && staticPayload !== editing.staticPayload);
  const tooLong = useMemo(() => Boolean(previewValue && !qrMatrix(previewValue)), [previewValue]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    prepare(false);
  };
  const prepare = (design: boolean) => {
    if (busy || review || error === "conflict" || invalidTags || libraryPending) return;
    setError(null);
    if (!title.trim()) return setError("invalid");
    if (dynamic && !/^https?:\/\//i.test(next)) return setError("invalidUrl");
    if (dynamic && customSlug.trim() && !slug) return setError("invalidSlug");
    if (!dynamic && !staticPayload.trim()) return setError("invalid");
    if (tooLong) return setError("tooLong");
    if (changed) setReview(true);
    else void save(design);
  };
  async function save(design=false) {
    if (busy) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = { title: title.trim() };
      if (options && (folder !== (options.library?.folderId ?? "") ||
        JSON.stringify(tags) !== JSON.stringify(options.library?.tags ?? []))) {
        body.library = { folderId: folder, tags, revision: options.library?.revision };
      }
      if (description.trim() || editing) body.description = description.trim() || null;
      if (campaign.trim() || editing) body.campaign = campaign.trim() || null;
      if (expiresAt !== toLocalInputValue(editing?.expiresAt)) body.expiresAt = fromLocalInputValue(expiresAt);
      if (editing) {
        if (changed) {
          if (dynamic) body.destinationUrl = next;
          else body.staticPayload = staticPayload;
        }
        await editarQr(editing, body);
        flash({ tone: "ok", title: t("saved") });
        router.push("/" + editing.id);
      } else {
        body.type = type;
        if (dynamic) {
          body.destinationUrl = next;
          if (slug) body.customSlug = slug;
        } else {
          body.staticKind = kind;
          body.staticPayload = staticPayload;
        }
        const { id } = await crearQr(body, owner || options?.owner);
        flash({ tone: "ok", title: t("createdCode"), body: t(dynamic ? "unchanged" : link ? "linkPrint" : "staticLock") });
        router.push("/" + id+(design?"/design":""));
      }
    } catch (err) {
      setError(errorKey(err));
      setBusy(false);
      setReview(false);
    }
  }
  return (
    <>
      <form onSubmit={submit} className="editor" data-short-link={focused || undefined}>
        <div className="editor-fields space-y-4">
          {!editing && (
            <Segmented<"dynamic" | "static">
              label={t("kind")}
              className="code-kind"
              value={type}
              onChange={(v) => {
                setType(v);
                if (error !== "ownerChanged") setError(null);
              }}
              options={focused ? [
                {
                  value: "static",
                  icon: <IconBox size={21} />,
                  label: <span><b>{t("static")}</b><small>{t("linkDirect")}</small></span>,
                },
                {
                  value: "dynamic",
                  icon: <IconBolt size={21} />,
                  label: <span><b>{t("dynamic")}</b><small>{t("linkCount")}</small></span>,
                },
              ] : [
                {
                  value: "dynamic",
                  icon: <IconBolt size={21} />,
                  label: (
                    <span>
                      <b>{t("dynamic")}</b>
                      <small>{t("kindDyn")}</small>
                    </span>
                  ),
                },
                {
                  value: "static",
                  icon: <IconBox size={21} />,
                  label: (
                    <span>
                      <b>{t("static")}</b>
                      <small>{t("kindStat")}</small>
                    </span>
                  ),
                },
              ]}
            />
          )}
          {link && <LinkRoute link={link} dynamic={dynamic} />}
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">
                {dynamic ? <IconLink size={18} /> : <IconBox size={18} />}
                {t(focused ? "linkAddress" : dynamic ? "destination" : "content")}
              </h2>
              {editing && <TypePill qr={editing} />}
              {focused && <button type="button" className="route-change" onClick={changeAddress}>
                {t("changeAddress")}
              </button>}
            </div>
            <div className="panel-body space-y-4">
              {editing?.type === "static" && (
                <div className="space-y-3">
                  {locked && (
                    <div className="current-url">
                      <span className="label">{t("fixed")}</span>
                      <code>{targetOf(editing)}</code>
                    </div>
                  )}
                  <Notice tone={locked ? "plain" : "warn"}>{t(locked ? "staticLock" : "reprint")}</Notice>
                  <Button
                    size="sm"
                    onClick={() => {
                      setReplaceImage(!replaceImage);
                      setError(null);
                    }}
                  >
                    <IconPrinter size={16} />
                    {t(locked ? "replace" : "cancel")}
                  </Button>
                </div>
              )}
              {dynamic && (
                <>
                  {editing && (
                    <div className="current-url">
                      <span className="label">{t("current")}</span>
                      <code dir="ltr">{editing.destinationUrl}</code>
                    </div>
                  )}
                  <Field id="destinationUrl" label={t(focused ? "viaLink" : editing ? "proposed" : "destinationUrl")} required={!focused}>
                    <Input
                      id="destinationUrl"
                      name="destinationUrl"
                      readOnly={focused}
                      type="url"
                      inputMode="url"
                      mono
                      required
                      maxLength={2000}
                      placeholder="https://example.com"
                      value={destinationUrl}
                      onChange={(e) => setDestinationUrl(e.target.value)}
                      onBlur={() => setDestinationUrl(next)}
                    />
                  </Field>
                </>
              )}
              {!dynamic && !locked && (
                <>
                  {!editing && !focused && (
                    <Segmented<StaticKind>
                      label={t("content")}
                      value={kind}
                      onChange={setKind}
                      className="w-full static-types"
                      options={[
                        { value: "url", label: t("url"), icon: <IconLink size={15} /> },
                        { value: "wifi", label: t("wifi"), icon: <IconWifi size={15} /> },
                        { value: "email", label: t("email"), icon: <IconMail size={15} /> },
                        { value: "text", label: t("text"), icon: <IconText size={15} /> },
                        { value: "event", label: t("event"), icon: <IconCalendar size={15} /> },
                        { value: "contact", label: t("contact"), icon: <ContactRound size={15} /> },
                        { value: "location", label: t("location"), icon: <MapPin size={15} /> },
                      ]}
                    />
                  )}
                  {structured(kind) && (
                    <Suspense fallback={<div aria-busy="true" className="skeleton h-36" />}>
                      <StructuredFields
                        key={kind}
                        kind={kind}
                        raw={structuredRaw[kind] ?? ""}
                        previous={structuredDrafts[kind]}
                        onDraft={(draft) => setDrafts((prev) => ({ ...prev, [kind]: draft }))}
                        onValue={(raw) => setStructuredRaw((prev) => ({ ...prev, [kind]: raw }))}
                      />
                    </Suspense>
                  )}
                  {rawMode && (
                    <Field id="rawPayload" label={t("encoded")} required>
                      <Textarea
                        id="rawPayload"
                        mono
                        required
                        rows={5}
                        value={rawPayload}
                        onChange={(e) => setRawPayload(e.target.value)}
                      />
                    </Field>
                  )}
                  {!rawMode && kind === "url" && (
                    <Field id="staticUrl" label={focused ? t("printed") : "URL"} required={!focused}>
                      <Input
                        id="staticUrl"
                        name="staticUrl"
                        readOnly={focused}
                        type="url"
                        inputMode="url"
                        mono
                        required
                        placeholder="https://example.com"
                        value={staticUrl}
                        onChange={(e) => setStaticUrl(e.target.value)}
                        onBlur={() => setStaticUrl((v) => withScheme(v))}
                      />
                    </Field>
                  )}
                  {type === "static" && !rawMode && kind === "wifi" && (
                    <div className="space-y-4">
                      <Field id="wifiSsid" label={t("network")} required>
                        <Input
                          id="wifiSsid"
                          required
                          autoComplete="off"
                          placeholder="cafe-guests"
                          value={wifi.ssid}
                          onChange={(e) => setWifi({ ...wifi, ssid: e.target.value })}
                        />
                      </Field>
                      <div>
                        <span className="label">{t("security")}</span>
                        <Segmented<WifiFields["security"]>
                          label={t("security")}
                          value={wifi.security}
                          onChange={(security) => setWifi({ ...wifi, security })}
                          className="w-full"
                          options={[
                            { value: "WPA", label: "WPA / WPA2" },
                            { value: "WEP", label: "WEP" },
                            { value: "nopass", label: t("openNetwork") },
                          ]}
                        />
                      </div>
                      <Field
                        id="wifiPassword"
                        label={t("password")}
                        required={wifi.security !== "nopass"}
                        hint={wifi.security === "nopass" ? undefined : t("passwordNote")}
                      >
                        <Input
                          id="wifiPassword"
                          type="password"
                          mono
                          autoComplete="off"
                          spellCheck={false}
                          required={wifi.security !== "nopass"}
                          disabled={wifi.security === "nopass"}

                          value={wifi.security === "nopass" ? "" : wifi.password}
                          onChange={(e) => setWifi({ ...wifi, password: e.target.value })}
                        />
                      </Field>
                      <Switch
                        id="wifiHidden"
                        checked={wifi.hidden}
                        onChange={(hidden) => setWifi({ ...wifi, hidden })}
                        label={t("hidden")}
                      />
                    </div>
                  )}

                  {type === "static" && !rawMode && kind === "email" && (
                    <div className="space-y-4">
                      <Field id="emailTo" label={t("to")} required>
                        <Input
                          id="emailTo"
                          type="email"
                          required
                          placeholder="hello@example.com"
                          value={email.to}
                          onChange={(e) => setEmail({ ...email, to: e.target.value })}
                        />
                      </Field>
                      <Field id="emailSubject" label={t("subject")} optional>
                        <Input
                          id="emailSubject"
                          value={email.subject}
                          onChange={(e) => setEmail({ ...email, subject: e.target.value })}
                        />
                      </Field>
                      <Field id="emailBody" label={t("message")} optional>
                        <Textarea
                          id="emailBody"
                          rows={3}
                          value={email.body}
                          onChange={(e) => setEmail({ ...email, body: e.target.value })}
                        />
                      </Field>
                    </div>
                  )}

                  {!rawMode && kind === "text" && (
                    <Field id="textContent" label={t("text")} required hint={text.length + " / 2000"}>
                      <Textarea
                        id="textContent"
                        required
                        rows={4}
                        maxLength={2000}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                      />
                    </Field>
                  )}
                </>
              )}
              <Field id="title" label={t("title")} required hint={t("titleHint")}>
                <Input
                  id="title"
                  name="title"
                  required
                  maxLength={100}
                  placeholder={t("titleExample")}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </Field>
            </div>
          </section>
          <details
            className="panel group"
            open={Boolean(fromLibrary || options?.library?.folderId || options?.library?.tags.length || editing?.campaign || editing?.description || editing?.expiresAt || (editing && location.hash === "#expiry")) || undefined}
          >
            <summary className="panel-head cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
              <span className="panel-title">
                <IconCalendar size={18} />
                {t("more")}
              </span>
              <IconChevron size={18} className="group-open:rotate-180" />
            </summary>
            <div className="panel-body grid gap-4 sm:grid-cols-2">
              {dynamic && !editing && (
                <Field
                  id="customSlug"
                  className="sm:col-span-2"
                  label={t("slug")}
                  optional
                  hint={slug ? shortUrl(props.baseUrl, slug) : t("slugHint")}
                >
                  <Input
                    id="customSlug"
                    mono
                    maxLength={40}
                    placeholder="forma"
                    autoComplete="off"
                    spellCheck={false}
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                  />
                </Field>
              )}
              <Field id="description" label={t("description")} optional>
                <Input
                  id="description"
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Field>
              <Field id="campaign" label={t("campaign")} optional>
                <Input
                  id="campaign"
                  maxLength={200}
                  value={campaign}
                  onChange={(e) => setCampaign(e.target.value)}
                />
              </Field>
              {options && <>
                <Field id="libraryFolder" label={t("libFolder")} optional>
                  <Select id="libraryFolder" value={folder} onChange={(e) => setFolder(e.target.value)}>
                    <option value="">{t("unfiled")}</option>
                    {options.folders.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                  </Select>
                </Field>
                <Field id="libraryTags" label={t("libTags")} optional hint={t("tagLimit")} warn={invalidTags}>
                  <Input id="libraryTags" value={tagText} onChange={(e) => setTags(e.target.value)} autoComplete="off"
                    placeholder="vip, 2026" aria-invalid={invalidTags}/>
                </Field>
              </>}
              {lookupFailed && (
                <div role="alert">
                  {t("failure")}{" "}
                  <Button variant="ghost" type="button" onClick={() => retry((n) => n + 1)}>{t("retry")}</Button>
                </div>
              )}
              <Field
                id="expiresAt"
                className="sm:col-span-2"
                label={t("expires")}
                optional
                hint={t(dynamic ? "expiryDyn" : link ? "linkExpiry" : "expiryStat")}
              >
                <Input
                  id="expiresAt"
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </Field>
            </div>
          </details>
        </div>
        <aside className="panel editor-preview">
          <div className="panel-head">
            <h2 className="panel-title">
              <IconPrinter size={18} />
              {t(previewExact || link ? "preview" : "example")}
            </h2>
          </div>
          <div className="preview-paper drafting" data-pending={!!link && !previewExact || undefined}>
            <QrTile
              value={tooLong ? "" : previewValue}
              label={t("preview")}
              placeholder={t(tooLong ? "tooLong" : link && !previewExact ? "routePending" : "placeholder")}
            />
          </div>
          <div className="panel-body">
            {dynamic && previewExact && (
              <>
                <span className="label">{t("printed")}</span>
                <code className="text-sm">{previewValue}</code>
              </>
            )}
            <p className="hint">
              {t(
                dynamic
                  ? editing
                    ? "unchanged"
                    : previewExact
                      ? "exact"
                      : "autoSlug"
                  : locked || !editing
                    ? link ? "linkPrint" : "staticLock"
                    : "reprint",
              )}
            </p>
          </div>
        </aside>
        <div className="editor-actions">
          {(error || tooLong) && (
            <Notice tone="danger" className="mb-4">
              {t(error === "conflict" ? "draftConflict" : tooLong ? "tooLong" : (error ?? "failure"))}
            </Notice>
          )}
          <div className="flex flex-wrap gap-2 justify-end">
            <ButtonLink href={editing ? "/" + editing.id : "/"} variant="ghost">
              {t("cancel")}
            </ButtonLink>
            {!editing&&<Button type="button" data-design="" onClick={e => { if (e.currentTarget.form?.reportValidity()) prepare(true); }} disabled={busy || tooLong || invalidTags || libraryPending}>{translator(lang)("createDesign")}</Button>}
            {editing && error === "conflict" ? (
              <ButtonLink href={"/" + editing.id + "/edit"} target="_blank" rel="noopener noreferrer" variant="primary">
                {t("latestTab")} <IconArrowRight size={16} />
              </ButtonLink>
            ) : (
              <Button type="submit" variant="primary" loading={busy && !review} disabled={busy || tooLong || invalidTags || libraryPending}>
                {t(changed ? "compare" : editing ? "save" : "create")}
                <IconArrowRight size={16} />
              </Button>
            )}
          </div>
        </div>
      </form>
      <Dialog
        open={review}
        title={t(dynamic ? "change" : "replace")}
        onClose={() => {
          if (!busy) setReview(false);
        }}
        footer={
          <>
            <Button disabled={busy} variant="ghost" onClick={() => setReview(false)}>
              {t("cancel")}
            </Button>
            <Button variant="primary" loading={busy} onClick={()=>save()}>
              {t("confirm")}
            </Button>
          </>
        }
      >
        {dynamic ? (
          <div className="review-destinations">
            <span>{t("current")}</span>
            <code tabIndex={0} dir="ltr">
              {editing?.destinationUrl}
            </code>
            <span>{t("proposed")}</span>
            <code tabIndex={0} dir="ltr">
              {next}
            </code>
            <Notice tone="ember">{t("warning")}</Notice>
            <p className="hint flex gap-2 items-center">
              <IconShield size={16} />
              {t("unchanged")}
            </p>
          </div>
        ) : (
          <Notice tone="warn">{t("reprint")}</Notice>
        )}
      </Dialog>
    </>
  );
}

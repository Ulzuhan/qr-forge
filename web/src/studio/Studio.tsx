import React, { useEffect, useRef, useMemo, useState } from "react";

import { useNavigation } from "../suite/ToolHeader";
import type { LucideIcon } from "lucide-react";
import type { Style, Art } from "./art";
import { getDesign, putDesign, type RecordDesign } from "./data";
import { listarQrs, type Qr } from "../lib/api";
import { printedValue, targetOf } from "../lib/payload";
import {
  Download,
  ChevronDown,
  ChevronRight,
  Palette,
  LayoutGrid,
  Image as Picture,
  Frame,
  Check,
  Undo2,
  Redo2,
  RotateCcw,
  ArrowRight,
  X,
  Upload,
  ScanLine,
  Maximize,
  CheckCircle2,
  AlertTriangle,
  Link2,
  FileDown,
  Paintbrush,
  Copy,
  LoaderCircle,
  QrCode,
  PanelsTopLeft,
  ArrowLeft,
  GalleryHorizontalEnd,
  Save,
} from "lucide-react";
import { translator } from "./i18n";
import {
  classic,
  defaults,
  presets,
  draw,
  scan,
  download,
  loadLogo,
} from "./art";
import "./style.css";
const swatches = ["#113F33", "#542B8F", "#1B4D88", "#A33521", "#172238"];
const thumb = presets.map(
  (_, i) => draw({ ...defaults(i), frame: "none" }, "QR-Forge", 160)!.url,
);
function IconBtn({
  title,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button className="icon" title={title} aria-label={title} {...props}>
      {children}
    </button>
  );
}
function Seg<T extends boolean | string | number>({
  options,
  selected,
  onPick,
  labels,
}: {
  options: T[];
  selected: T;
  onPick: (v: T) => void;
  labels: React.ReactNode[];
}) {
  return (
    <div className="seg">
      {options.map((v, i) => (
        <button
          key={String(v)}
          aria-pressed={selected === v}
          onClick={() => onPick(v)}
        >
          {labels[i]}
        </button>
      ))}
    </div>
  );
}
function Field({
  label,
  color,
  change,
}: {
  label: string;
  color: string;
  change: (v: string) => void;
}) {
  const [val, set] = useState(color);
  useEffect(() => set(color), [color]);
  return (
    <label className="field">
      <span>{label}</span>
      <div className="ink">
        <input
          aria-label={label}
          type="color"
          value={color}
          onChange={(e) => change(e.target.value)}
        />
        <input
          aria-label={label + " HEX"}
          spellCheck={false}
          value={val.toUpperCase()}
          maxLength={7}
          onFocus={(e) => e.target.select()}
          onBlur={() => set(color)}
          onChange={(e) => {
            const v = e.target.value;
            set(v);
            if (/^#?[a-f0-9]{6}$/i.test(v)) change("#" + v.slice(-6));
          }}
        />
      </div>
    </label>
  );
}
function Modal({
  title,
  close,
  children,
  kind,
  closeLabel,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  kind: string;
  closeLabel: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={kind}
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inside">
        <div className="row">
          <h2>{title}</h2>
          <IconBtn title={closeLabel} onClick={close}>
            <X />
          </IconBtn>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Branch() {
  return (
    <svg className="branch" viewBox="0 0 320 460" aria-hidden="true">
      <defs>
        <linearGradient id="leaf" x2="0.1" y2="1">
          <stop stopColor="#284531" />
          <stop offset=".49" stopColor="#697c51" />
          <stop offset=".52" stopColor="#30452e" />
          <stop offset="1" stopColor="#546741" />
        </linearGradient>
      </defs>
      <path
        d="M343 485Q202 202 58 81 M230 284Q125 218 51 212M176 211L150 67M296 385L260 171M281 366L104 310"
        fill="none"
        stroke="#655e39"
        strokeWidth="4"
      />
      {[
        [104, 122, 222, 1],
        [133, 154, 192, 1],
        [160, 156, 263, 1.1],
        [170, 185, 290, 0.94],
        [143, 240, 197, 1.17],
        [122, 232, 164, 0.83],
        [211, 272, 182, 0.83],
        [252, 322, 211, 1],
        [274, 296, 255, 1.12],
        [278, 309, 297, 0.9],
        [187, 334, 197, 1],
        [174, 330, 157, 1],
        [232, 352, 135, 0.86],
        [277, 371, 174, 0.96],
        [232, 284, 293, 0.82],
        [154, 113, 239, 0.85],
        [269, 234, 283, 1.1],
        [298, 396, 270, 1],
      ].map(([x, y, a, s], j) => (
        <g key={j} transform={`translate(${x} ${y}) rotate(${a}) scale(${s})`}>
          <path d="M0 0Q32 -28 119 -5Q56 22 0 0" fill="url(#leaf)" />
          <path d="M0 0L119 -5" stroke="#acb180" strokeWidth=".9" />
        </g>
      ))}
    </svg>
  );
}

export default function Studio({
  id,
  baseUrl,
}: {
  id: string;
  baseUrl: string;
}) {
  const { lang } = useNavigation(),
    t = translator(lang);
  const [initial, loaded] = useState<RecordDesign | null>(null),
    [error, fail] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    getDesign(id, ctl.signal)
      .then(loaded)
      .catch(() => {
        if (!ctl.signal.aborted) fail(true);
      });
    return () => ctl.abort();
  }, [id]);
  if (!initial)
    return (
      <div className="container-x py-8">
        {error ? (
          <a href={"/" + id}>
            {t("error")} · {t("details")}
          </a>
        ) : (
          t("wait")
        )}
      </div>
    );
  return <Editor initial={initial} baseUrl={baseUrl} />;
}

function Editor({
  initial,
  baseUrl,
}: {
  initial: RecordDesign;
  baseUrl: string;
}) {
  const qr = initial.qr,
    title = qr.title,
    raw = printedValue(qr, baseUrl),
    dynamic = qr.type === "dynamic";
  const [record, saved] = useState(initial);
  const fallback = { ...defaults(0), ...classic };
  const [d, change] = useState<Style>(() => record.style ?? fallback);
  const i = d.preset;
  const [past, setPast] = useState<Style[]>([]),
    [future, setFuture] = useState<Style[]>([]);
  const [panel, open] = useState("color"),
    [tab, go] = useState(location.hash === "#download" ? "download" : "design"),
    [modal, show] = useState(""),
    [scene, stage] = useState(false),
    [fmt, format] = useState("PNG"),
    [width, resize] = useState(1024),
    [bw, mono] = useState(false),
    [state, status] = useState<{
      art: Art | null;
      issue: string | null;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [note, notify] = useState(""),
    [problem, problemSet] = useState(""),
    [library, list] = useState<Qr[] | null>(null);
  const close = () => show("");
  const cta = d.cta;
  const clean = (style: Style) => ({
    ...style,
    image: style.logo === "image" ? style.image : "",
    area: style.logo === "none" ? 17 : style.area,
  });
  // Go and the local templates serialize fields in different orders.
  const serialize = (style: Style) =>
    JSON.stringify(clean(style), Object.keys(fallback).sort());
  const dirty = serialize(d) !== serialize(record.style ?? fallback);
  const code = useMemo(
    () => (tab === "download" && bw ? { ...d, ...classic } : d),
    [tab, bw, d],
  );
  const art = useMemo(() => draw(code, raw, width), [code, raw, width]);
  const result = state?.art === art ? state : null;
  const issue = result?.issue;
  const { lang } = useNavigation(),
    t = translator(lang);
  const [offscreen, float] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => float(entry.intersectionRatio < 0.45),
      { threshold: [0, 0.45] },
    );
    observer.observe(document.querySelector(".studio .stage")!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.title = title + " · " + t("design") + " · QR-Forge";
  }, [title, t]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  useEffect(() => {
    const ctl = new AbortController();
    const timer = setTimeout(
      () =>
        scan(art, raw, ctl.signal)
          .then((r) => {
            if (!ctl.signal.aborted) status({ art, issue: r.issue });
          })
          .catch(() => {
            if (!ctl.signal.aborted) status({ art, issue: "bad" });
          }),
      140,
    );
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [art, raw]);
  useEffect(() => {
    if (note) {
      const timer = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(timer);
    }
  }, [note]);
  function apply(patch: Partial<Style>) {
    setPast([...past.slice(-34), d]);
    setFuture([]);
    change({ ...d, ...patch });
  }
  function undo() {
    setFuture([d, ...future]);
    change(past.at(-1)!);
    setPast(past.slice(0, -1));
  }
  function redo() {
    setPast([...past, d]);
    change(future[0]);
    setFuture(future.slice(1));
  }
  function choose(j: number) {
    apply(defaults(j, t(presets[j][2])));
  }
  function tabTo(v: string) {
    go(v);
    mono(false);
    if (v === "design") open("color");
  }
  function fix() {
    if (issue === "dense") {
      close();
      resize(2048);
      return;
    }
    apply(
      issue === "pale"
        ? { a: "#142738", b: "#285974", bg: "#ffffff" }
        : issue === "large"
          ? { area: 16 }
          : fallback,
    );
    close();
  }
  const persist = async () => {
    setBusy(true);
    problemSet("");
    try {
      const v = await putDesign(
        record,
        serialize(d) === serialize(fallback) ? null : clean(d),
      );
      saved(v);
      change(v.style ?? fallback);
      notify("saved");
    } catch (e) {
      problemSet(
        e instanceof Error && e.message === "conflict" ? "conflict" : "error",
      );
    } finally {
      setBusy(false);
    }
  };
  async function reuse() {
    show("reuse");
    try {
      list((await listarQrs()).filter((v) => v.hasDesign && v.id !== qr.id));
    } catch {
      close();
      notify("error");
    }
  }
  async function copy(id: string) {
    try {
      const { style } = await getDesign(id);
      if (!style) throw Error();
      apply({ ...style, cta: d.cta || style.cta });
      close();
    } catch {
      close();
      notify("error");
    }
  }
  const save = async () => {
    setBusy(true);
    try {
      if (art) await download(art, fmt, "qr-" + qr.id);
      notify("exported");
    } catch {
      notify("error");
    } finally {
      setBusy(false);
    }
  };
  const field = (k: "a" | "b" | "bg", label: string) => (
    <Field label={t(label)} color={d[k]} change={(v) => apply({ [k]: v })} />
  );
  function group(
    id: string,
    Icon: LucideIcon,
    body: React.ReactNode,
    sample: React.ReactNode,
  ) {
    const active = panel === id;
    return (
      <section className={"fold " + (active ? "active" : "")}>
        <button
          className="head"
          data-fold={id}
          aria-expanded={active}
          onClick={() => open(active ? "" : id)}
        >
          <Icon />
          {t(id)}
          <span className="sample">{sample}</span>
          <ChevronDown size={16} />
        </button>
        {active && <div className="body">{body}</div>}
      </section>
    );
  }
  const seg = (k: "frame", opts: string[]) => (
    <Seg
      selected={d[k]}
      options={opts}
      onPick={(v) => apply({ [k]: v })}
      labels={opts.map(t)}
    />
  );
  const shape = (k: "corners" | "dots") => (
    <div className="shape">
      <label>{t(k)}</label>
      {["square", "soft", "round"].map((x, j) => (
        <button
          key={x}
          title={t(x)}
          aria-label={t(k) + " " + t(x)}
          aria-pressed={d[k] === x}
          onClick={() => apply({ [k]: x })}
        >
          <i className={k} style={{ borderRadius: [0, 5, 20][j] }} />
        </button>
      ))}
    </div>
  );
  const templates = (
    <div className="templates">
      <div className="row">
        <h3>{t("presets")}</h3>
        <IconBtn title={t("reuse")} onClick={reuse}>
          <Copy size={16} />
        </IconBtn>
      </div>
      <div className="choices">
        {presets.map((p, j) => (
          <button
            key={j}
            data-template={j}
            aria-pressed={i === j && (d.logo !== "none" || d.a !== "#000000")}
            onClick={() => choose(j)}
          >
            <div style={{ "--tint": swatches[j] } as React.CSSProperties}>
              <img src={thumb[j]} alt="" />
              {j === i && (d.logo !== "none" || d.a !== "#000000") && (
                <i>
                  <Check size={11} strokeWidth={3} />
                </i>
              )}
            </div>
            <span>{t(p[1])}</span>
          </button>
        ))}
      </div>
    </div>
  );
  const design = (
    <>
      {templates}
      {group(
        "color",
        Palette,
        <>
          <Seg
            options={[false, true]}
            selected={d.gradient}
            onPick={(v) => apply({ gradient: v })}
            labels={["flat", "gradient"].map(t)}
          />
          <div className="fields">
            {field("a", d.gradient ? "start" : "ink")}
            {d.gradient && field("b", "end")}
            {field("bg", "bg")}
          </div>
        </>,
        <i
          className="swatch"
          style={{
            background: d.gradient
              ? `linear-gradient(120deg,${d.a},${d.b})`
              : d.a,
          }}
        />,
      )}
      {group(
        "shape",
        LayoutGrid,
        <>
          {shape("dots")}
          {shape("corners")}
        </>,
        <span>{t(d.dots)}</span>,
      )}
      {group(
        "logo",
        Picture,
        <>
          {segLogo()}
          <label className="upload">
            <Upload size={15} />
            {t("upload")}
            <input
              type="file"
              accept="image/png,image/jpeg"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  apply({ image: await loadLogo(f), logo: "image" });
                } catch {
                  notify("error");
                }
              }}
            />
          </label>
          {d.logo !== "none" && (
            <label className="slider">
              {t("area")}
              <input
                type="range"
                min="10"
                max="45"
                value={d.area}
                onChange={(e) => apply({ area: +e.target.value })}
              />
              {d.area}%
            </label>
          )}
          <small>{t("private")}</small>
        </>,
        d.logo === "none" ? t("none") : d.area + "%",
      )}
      {group(
        "frame",
        Frame,
        <>
          {seg("frame", ["none", "band", "outline"])}
          {d.frame !== "none" && (
            <label>
              {t("call")}
              <input
                className="text"
                value={cta}
                maxLength={24}
                onChange={(e) => apply({ cta: e.target.value })}
              />
            </label>
          )}
        </>,
        t(d.frame),
      )}
      <section className="extra">
        <button onClick={() => show("report")}>
          <ScanLine />
          {t("report")}
        </button>
        <button
          onClick={() => {
            const base = fallback;
            apply(base);
          }}
        >
          <RotateCcw />
          {t("reset")}
        </button>
      </section>
    </>
  );
  function segLogo() {
    const opts = ["none", "brand", ...(d.image ? ["image"] : [])];
    return (
      <Seg
        options={opts}
        labels={opts.map((v) => (v === "image" ? <Picture size={15} /> : t(v)))}
        selected={d.logo}
        onPick={(logo) => apply({ logo })}
      />
    );
  }

  const content = (
    <section className="pane">
      <h3>{t(dynamic ? "destination" : "encoded")}</h3>
      <code>{targetOf(qr)}</code>
      {dynamic && (
        <>
          <label>{t("encoded")}</label>
          <code>{raw}</code>
        </>
      )}
      <p>{t(dynamic ? "fixed" : "immutable")}</p>
      <a className="action" href={"/" + qr.id + "/edit"}>
        {t("change")}
        <ArrowRight />
      </a>
      <button className="primary" onClick={() => tabTo("design")}>
        {t("edit")}
        <Paintbrush />
      </button>
    </section>
  );
  const downloadPane = (
    <section className="pane">
      <h3>{t("format")}</h3>
      <Seg
        options={["PNG", "SVG", "PDF"]}
        selected={fmt}
        onPick={format}
        labels={["PNG", "SVG", "PDF"]}
      />
      <h3>{t("width")}</h3>
      <Seg
        options={[512, 1024, 2048]}
        selected={width}
        onPick={resize}
        labels={["512 px", "1024 px", "2048 px"]}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={bw}
          onChange={(e) => mono(e.target.checked)}
        />
        {t("classic")}
      </label>
      {art && (
        <div className="measure">
          <strong>
            {art.width} × {art.height} px
          </strong>
          <small>
            {t("print")} · {Math.round((width * 25.4) / 30) / 10} ×{" "}
            {Math.round((art.height * 25.4) / 30) / 10} mm
          </small>
        </div>
      )}
      <button
        className="primary"
        data-save
        disabled={!result || !!issue || busy}
        onClick={save}
      >
        <Download />
        {t("dl")} {fmt}
      </button>
      <button className="action" onClick={() => tabTo("design")}>
        <ArrowLeft />
        {t("edit")}
      </button>
    </section>
  );
  const preview = art ? (
    <img className="actual" src={art.url} alt={"QR · " + title} />
  ) : (
    <span className="blank">{t("empty")}</span>
  );
  const report = (
    <>
      <div className="numbers">
        <div>
          {t("contrast")}
          <b>{art?.ratio.toFixed(1) ?? "—"}:1</b>
        </div>
        <div>
          {t("margin")}
          <b>4 {t("modules")}</b>
        </div>
        <div>
          {t("logo")}
          <b>{code.logo === "none" ? 0 : code.area}%</b>
        </div>
      </div>
      <p>{issue ? t(issue) : result ? t("read") : t("wait")}</p>
      {issue && (
        <button className="primary" onClick={fix}>
          {t("fix")}
        </button>
      )}
      <label>{t("encoded")}</label>
      <code>{qr.staticKind === "wifi" ? targetOf(qr) : raw}</code>
    </>
  );
  const ok = result && !issue;
  return (
    <>
      <div className="studio">
        <div className="canvas-wrap">
          <div className="return">
            <a href={new URLSearchParams(location.search).has("library") ? "/?detail=" + encodeURIComponent(qr.id) : "/" + qr.id}>
              <ArrowLeft size={16} />
              {t("details")}
            </a>
            <span>
              {t(dirty ? "draft" : record.style ? "active" : "classic")}
            </span>
          </div>
          <div className="top">
            <div className="identity">
              <h1>{title}</h1>
              <span className="type">
                {dynamic ? <Link2 size={14} /> : <QrCode size={14} />}
                {t(dynamic ? "dynamic" : "static")}
              </span>
            </div>
            <div className="actions">
              <IconBtn
                title={t("undo")}
                disabled={!past.length || busy}
                onClick={undo}
              >
                <Undo2 />
              </IconBtn>
              <IconBtn
                title={t("redo")}
                disabled={!future.length || busy}
                onClick={redo}
              >
                <Redo2 />
              </IconBtn>
              <button
                className="save-style"
                disabled={
                  !dirty || busy || !ok || code !== d || problem === "conflict"
                }
                onClick={persist}
                aria-label={t("save")}
              >
                <Save />
                <span>{t("save")}</span>
              </button>
              {tab !== "download" && (
                <button
                  className="primary"
                  aria-label={t("dl")}
                  onClick={() => tabTo("download")}
                >
                  <Download />
                  {t("dl")}
                </button>
              )}
            </div>
          </div>
          {problem && (
            <p role="alert">
              {t(problem)}{" "}
              {problem === "conflict" && (
                <a
                  href={"/" + qr.id + "/design"}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("latest")}
                </a>
              )}
            </p>
          )}
          <div inert={busy}>
            <div className="desk">
              <div className="controls">
                <nav className="steps">
                  {["content", "design", "download"].map((v, j) => {
                    const Icon = [Link2, Paintbrush, FileDown][j];
                    return (
                      <button
                        key={v}
                        data-tab={v}
                        aria-pressed={tab === v}
                        onClick={() => tabTo(v)}
                      >
                        <Icon />
                        {t(v)}
                      </button>
                    );
                  })}
                </nav>
                {tab === "design"
                  ? design
                  : tab === "content"
                    ? content
                    : downloadPane}
              </div>
              <div className="right">
                <div
                  className={"stage " + (scene ? "mock" : "")}
                  data-template-id={i}
                >
                  <div className="toolbar">
                    <span>{t("preview")}</span>
                    <div>
                      <button
                        title={t("scene")}
                        aria-label={t("scene")}
                        aria-pressed={scene}
                        onClick={() => stage(!scene)}
                      >
                        <GalleryHorizontalEnd />
                      </button>
                      <IconBtn title={t("zoom")} onClick={() => show("zoom")}>
                        <Maximize />
                      </IconBtn>
                    </div>
                  </div>
                  {i === 0 && <Branch />}
                  <button
                    className="sheet"
                    aria-label={t("zoom")}
                    onClick={() => show("zoom")}
                  >
                    {scene && <strong>{title}</strong>}
                    {preview}
                  </button>
                  <div className="viewmode">
                    <button aria-pressed={!scene} onClick={() => stage(false)}>
                      <QrCode />
                      {t("ink")}
                    </button>
                    <button aria-pressed={scene} onClick={() => stage(true)}>
                      <PanelsTopLeft />
                      {t("poster")}
                    </button>
                  </div>
                </div>
                <div
                  aria-live="polite"
                  className={"reading " + (issue ? "fail" : "")}
                >
                  <button className="report" onClick={() => show("report")}>
                    <span>
                      {issue ? (
                        <AlertTriangle />
                      ) : ok ? (
                        <CheckCircle2 />
                      ) : (
                        <LoaderCircle />
                      )}
                    </span>
                    <div>
                      <b>{t(issue ? "warn" : ok ? "scan" : "wait")}</b>
                      <small>
                        {issue
                          ? t(issue)
                          : art &&
                            t("contrast") +
                              " " +
                              art.ratio.toFixed(1) +
                              ":1   ·   " +
                              t("margin") +
                              " 4 " +
                              t("modules")}
                      </small>
                    </div>
                    {!issue && <ChevronRight size={18} />}
                  </button>
                  {issue && (
                    <button className="fix" onClick={fix}>
                      {t("fix")}
                    </button>
                  )}
                </div>
              </div>
            </div>
            {offscreen && (
              <button
                className="float"
                onClick={() => show(issue ? "report" : "zoom")}
              >
                {issue ? <AlertTriangle /> : <ScanLine />}
                {t(issue ? "warn" : "preview")}
              </button>
            )}
          </div>
        </div>
        {modal && (
          <Modal
            closeLabel={t("close")}
            title={t(modal)}
            close={close}
            kind={modal}
          >
            {modal === "zoom" ? (
              preview
            ) : modal === "report" ? (
              report
            ) : (
              <>
                <p>{t("only")}</p>
                {!library
                  ? t("wait")
                  : !library.length
                    ? t("noStyles")
                    : library.map((q) => (
                        <button
                          key={q.id}
                          className="dest"
                          onClick={() => copy(q.id)}
                        >
                          {q.title}
                          <ChevronRight />
                        </button>
                      ))}
              </>
            )}
          </Modal>
        )}
        {note && (
          <div className="notice" role="status">
            {t(note)}
          </div>
        )}
      </div>
    </>
  );
}

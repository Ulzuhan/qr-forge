import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Download,
  Info,
  ShieldCheck,
  ScanLine,
  X,
  CalendarClock,
  Search,
} from "lucide-react";
import { iso, parseISO, recent, validRange, size, previous, isCode, isGroup } from "./model";
import type { Scope, Range } from "./model";
import type { Format, Key } from "./i18n";
import { credit } from "virtual:qr-country-dots";
import { csvFile, preview, defaultKind, kinds, download } from "./export";
import type { Options, Selection, Kind } from "./export";
import { Brand } from "./art";
import type { Nav } from "./chart";
import { PartsTable } from "./panels";
import { clean } from "./navigation";

export type Modal =
  "choose" | "dates" | "export" | "help" | "allParts" | "campaigns" | "exportAxis";
export type OpenModal = (m: Modal | null) => void;
type Props = {
  sel: Selection;
  modal: Modal;
  show: OpenModal;
  go: Nav;
  notify: (key: Key) => void;
  open: (id: string) => void;
};

export function Dialog({
  onClose,
  heading,
  children,
  wide = false,
  closeLabel,
  marker,
}: {
  onClose: () => void;
  heading: string;
  children: ReactNode;
  wide?: boolean;
  closeLabel: string;
  marker: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => {
    const el = ref.current!;
    const target = document.activeElement as HTMLElement;
    el.showModal();
    return () => {
      el.close();
      if (document.contains(target)) target?.focus({ preventScroll: true });
    };
  }, []);
  const outside = useRef(false);
  return (
    <dialog
      data-modal={marker}
      ref={ref}
      className={wide ? "wide" : ""}
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => (outside.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (e.target === e.currentTarget && outside.current) onClose();
      }}
    >
      <div className="dialog-body">
        <header>
          <h2 id={title}>{heading}</h2>
          <button className="iconbtn" data-close onClick={onClose} aria-label={closeLabel}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
function Footer({
  f,
  onClose,
  action,
  disabled = false,
  children,
}: {
  f: Format;
  onClose: () => void;
  action: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <footer className="dialog-actions">
      <button className="report-btn" onClick={onClose}>
        {f.t("cancel")}
      </button>
      <button
        className="report-btn primary"
        type="button"
        onClick={action}
        data-apply
        disabled={disabled}
      >
        {children}
      </button>
    </footer>
  );
}
type Common = { s: Scope; f: Format; close: () => void; go: Nav };
function Dates({ s, f, close, go }: Common) {
  const { t } = f;
  const [from, setFrom] = useState(iso(s.range.from)),
    [to, setTo] = useState(iso(s.range.to));
  const range = { from: parseISO(from), to: parseISO(to) };
  const valid = validRange(range, f.catalog);
  const quick = (r: Range) => {
    setFrom(iso(r.from));
    setTo(iso(r.to));
  };
  const { today, cutoffDay } = f.catalog;
  const limits = { min: iso(cutoffDay - 365), max: iso(today) };
  const save = () => {
    if (valid) {
      close();
      go({ range });
    }
  };
  return (
    <>
      <div className="dialog-content">
        <div className="date-presets">
          <button
            className="report-btn"
            data-today
            aria-pressed={range.from === today && range.to === today}
            onClick={() => quick(recent(1, today))}
          >
            {t("today")}
          </button>
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              aria-pressed={size(range) === n && range.to === today - 1}
              className="report-btn"
              onClick={() => quick(recent(n, today - 1))}
            >
              {n} {t("days")}
            </button>
          ))}
        </div>
        <div className="inputs">
          <label>
            {t("from")}
            <input
              type="date"
              data-from
              value={from}
              {...limits}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            {t("to")}
            <input
              type="date"
              data-to
              {...limits}
              min={from || limits.min}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <p className="hint">{t("fullDays")}</p>
        {!valid ? (
          <p role="alert" className="warn">
            {t(range.from > range.to ? "fromAfter" : "badRange")}
          </p>
        ) : (
          <div className="facts" aria-live="polite">
            <p>
              {t("period")}{" "}
              <b>
                {size(range)} {size(range) > 1 ? t("days") : t("day").toLowerCase()}
              </b>
            </p>
            {s.past && !s.compared && (
              <p>
                {t("prev")} <b>{f.span(previous(range), true)}</b>
              </p>
            )}
            <p>
              {t("coverage")} <b>{f.span({ from: cutoffDay, to: today }, true)}</b>
            </p>
          </div>
        )}
      </div>
      <Footer f={f} onClose={close} disabled={!valid} action={save}>
        <Check />
        {t("save")}
      </Footer>
    </>
  );
}
function ComparePicker({ s, f, close, go, choices }: Common & { choices: string[] }) {
  const { t } = f;
  const { trackedGroups, dynamic, members, code } = f.catalog;
  const codeMode = isCode(s.id) || s.panel === "list" || trackedGroups.length < 2;
  const [qr, setQr] = useState(codeMode);
  const defaults = (byCode: boolean) => {
    const ids = byCode ? dynamic.map((q) => q.id) : trackedGroups.map((g) => g.id);
    const candidates = byCode && s.panel === "list" ? [...choices, ...ids] : ids;
    const left = candidates.find((x) => x === s.id) ?? candidates[0];
    const right =
      candidates.find((x) => x === s.compared && x !== left) ??
      candidates.find((x) => x !== left) ??
      left;
    return [left, right] as string[];
  };
  const [[first, second], set] = useState(() => defaults(codeMode));
  const valid = !!first && !!second && first !== second;
  if (dynamic.length < 2)
    return (
      <div className="dialog-content">
        <p>{t("needTwo")}</p>
      </div>
    );
  function mode(v: boolean) {
    if (qr !== v) {
      setQr(v);
      set(defaults(v));
    }
  }
  function input(id: string, left: boolean) {
    const group = isGroup(id) ? id : code(id).group;
    return (
      <label className="choose-pair">
        {t(left ? "first" : "second")}
        <span className="dropdown">
          <Brand f={f} size={28} group={group} />
          <select
            value={id}
            data-compare={left ? "left" : "right"}
            onChange={(e) => set(left ? [e.target.value, second] : [first, e.target.value])}
          >
            {trackedGroups.map((g) =>
              qr ? (
                <optgroup key={g.id} label={f.title(g.id)}>
                  {members(g.id)
                    .filter((c) => c.kind === "dynamic")
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {f.title(c.id)} · {c.raw.id}
                      </option>
                    ))}
                </optgroup>
              ) : (
                <option key={g.id} value={g.id}>
                  {f.title(g.id)}
                </option>
              ),
            )}
          </select>
          <ChevronDown />
        </span>
      </label>
    );
  }
  return (
    <>
      <div className="dialog-content">
        <div className="seg wide-seg">
          <button
            disabled={trackedGroups.length < 2}
            aria-pressed={!qr}
            onClick={() => mode(false)}
          >
            {t("campaigns")}
          </button>
          <button aria-pressed={qr} onClick={() => mode(true)}>
            {t("codesNav")}
          </button>
        </div>
        {input(first, true)}
        <button
          className="swap iconbtn"
          title={t("swap")}
          aria-label={t("swap")}
          onClick={() => set([second, first])}
        >
          <ArrowRightLeft />
        </button>
        {input(second, false)}
        {!valid && (
          <p role="alert" className="warn">
            {t("same")}
          </p>
        )}
        <p className="hint">{t("compareHint")}</p>
      </div>
      <Footer
        onClose={close}
        f={f}
        disabled={!valid}
        action={() => {
          close();
          go({ panel: "compare", id: first, compared: second, daily: false }, true);
        }}
      >
        <ArrowRightLeft />
        {t("compare")}
      </Footer>
    </>
  );
}
function Export({
  sel,
  close,
  notify,
  axis,
}: {
  sel: Selection;
  close: () => void;
  notify: Props["notify"];
  axis: boolean;
}) {
  const { state: s, f, top, ranked } = sel,
    { t } = f;
  const [opts, set] = useState<Options>({
    kind: axis ? s.axis : defaultKind(s),
    previous: s.past && !s.compared && !axis,
    sep: f.lang === "en" ? "," : ";",
  });
  const file = useMemo(() => preview(sel, opts), [sel, opts]);
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(false);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  const save = async () => {
    if (busy) return;
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    setBusy(true);
    setFailure(false);
    try {
      const assembled = await csvFile(sel, opts, signal);
      const response = await fetch("/api/analytics", {
        method: "HEAD",
        signal,
        cache: "no-store",
        headers: { "X-QR-Owner": f.catalog.owner },
      });
      if (signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        close();
        notify("expired");
        return;
      }
      if (!response.ok) throw Error("Unavailable");
      download(assembled);
      close();
      notify("ready");
    } catch {
      if (!signal.aborted) {
        setBusy(false);
        setFailure(true);
      }
    }
  };

  const sample = file.rows.filter((row) => row.type === "dailyRow").slice(0, 3);
  const sums = file.rows.filter((row) => row.type === "sum" && row.when === t("current"));
  const list = s.panel === "list";
  const scope = list ? ranked.length + " QR" : top.map((x) => f.label(x.now.id)).join(" · ");
  const comparison = opts.kind === "comparison";
  const multi = !comparison && (s.compared || (list && opts.kind === "daily"));
  const rowLabel =
    opts.kind === "daily" || comparison
      ? t("dayNow")
      : opts.kind === "byQr"
        ? t("qr")
        : opts.kind === "byCampaign"
          ? t("group")
          : t("category");
  return (
    <>
      <fieldset className="dialog-content csv" disabled={busy}>
        <div className="export-intro">
          <span>
            <FileSpreadsheet />
          </span>
          <div>
            <b>{scope}</b>
            <small>{f.span(s.range, true)} · UTC</small>
          </div>
        </div>
        <div className="inputs">
          <label>
            {t("report")}
            <span className="dropdown">
              <select
                data-csv-kind
                value={opts.kind}
                onChange={(e) => set({ ...opts, kind: e.target.value as Kind })}
              >
                {kinds(s).map((k) => (
                  <option value={k} key={k}>
                    {t(k)}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </span>
          </label>
          <label>
            {t("delimiter")}
            <span className="dropdown">
              <select
                value={opts.sep}
                data-separator
                onChange={(e) => set({ ...opts, sep: e.target.value as Options["sep"] })}
              >
                <option value=";">{t("semicolon")} (;)</option>
                <option value=",">{t("comma")} (,)</option>
              </select>
              <ChevronDown />
            </span>
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={opts.previous}
            onChange={(e) => set({ ...opts, previous: e.target.checked })}
          />
          {t("includePrev")}
        </label>
        <div className="mini-title">
          {t("preview")}
          <span>
            {f.int(file.count)} {t(file.count === 1 ? "row" : "rows")}
          </span>
        </div>
        <div className="examples">
          <table>
            <thead>
              <tr>
                <th scope="col">{rowLabel}</th>
                <th scope="col">{comparison ? f.title(s.id) : t("scan")}</th>
                <th scope="col">{comparison ? f.title(s.compared!) : t("coverage")}</th>
              </tr>
            </thead>
            <tbody>
              {sample.map((r, i) => (
                <tr key={i}>
                  <th scope="row">
                    {r.date || r.category || r.name}
                    {multi && (r.date || r.category) && <small>{r.name}</small>}
                  </th>
                  <td>{f.int(r.scans)}</td>
                  <td>{r.other ? f.int(r.other.scans) : t(r.status)}</td>
                </tr>
              ))}
              {file.count > sample.length + Math.min(sums.length, 2) && (
                <tr className="more">
                  <td colSpan={3}>···</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              {sums.slice(0, 2).map((r, i) => (
                <tr key={i}>
                  <th scope="row">{sums.length > 1 ? r.name : t("sum")}</th>
                  <td>{f.int(r.scans)}</td>
                  <td>
                    {r.other
                      ? f.int(r.other.scans)
                      : r.days
                        ? r.observed + " / " + r.days
                        : t("untracked")}
                  </td>
                </tr>
              ))}
            </tfoot>
          </table>
        </div>
        {comparison && <p className="hint">{t("compareFile")}</p>}
        <p className="hint">{t("csvNote")}</p>
        <p className="hint">{t("attribution")}</p>
        {failure && (
          <p className="warn" role="alert">
            {t("exportFailed")}
          </p>
        )}
      </fieldset>
      <Footer f={f} onClose={close} action={save} disabled={busy}>
        <Download />
        {busy ? t("export") + "…" : t("download")}
      </Footer>
    </>
  );
}
function Campaigns({ f, open }: { f: Format; open: (id: string) => void }) {
  const { t, catalog } = f;
  const [search, set] = useState("");
  const query = clean(search);
  const matches = catalog.campaigns.filter((g) => !query || clean(f.title(g.id)).includes(query));
  return (
    <div className="dialog-content campaign-list">
      {catalog.campaigns.length > 6 && (
        <label className="text-search">
          <Search />
          <input
            type="search"
            aria-label={t("searchCampaign")}
            placeholder={t("searchCampaign")}
            value={search}
            maxLength={160}
            onChange={(e) => set(e.target.value)}
          />
          {search && (
            <button aria-label={t("clear")} onClick={() => set("")}>
              <X />
            </button>
          )}
        </label>
      )}
      <div className="menu-list">
        {matches.length === 0 && <p role="status">{t("noCampaign")}</p>}
        {matches.map((c) => (
          <button key={c.id} data-campaign={c.id} onClick={() => open(c.id)}>
            <Brand f={f} group={c.id} size={30} />
            <span>{f.title(c.id)}</span>
            <small>{f.int(catalog.members(c.id).length)} QR</small>
            <ChevronRight />
          </button>
        ))}
      </div>
    </div>
  );
}

export function Overlay({ sel, modal, show, go, notify, open }: Props) {
  const { state: s, top, f } = sel;
  const { t } = f;
  const title: Record<Modal, Key> = {
    help: "counted",
    choose: "compareWhat",
    exportAxis: "export",
    campaigns: "campaigns",
    export: "export",
    allParts: "breakdown",
    dates: "chooseRange",
  };
  const close = () => show(null);
  const common = { s, f, go, close };
  return (
    <Dialog
      closeLabel={t("close")}
      key={modal}
      heading={t(title[modal])}
      marker={modal}
      onClose={close}
      wide={modal === "export" || modal === "exportAxis" || modal === "allParts"}
    >
      {modal === "choose" ? (
        <ComparePicker
          {...common}
          choices={sel.ranked.filter((p) => p.now.dynamic).map((x) => x.now.id)}
        />
      ) : modal === "dates" ? (
        <Dates {...common} />
      ) : modal === "export" || modal === "exportAxis" ? (
        <Export sel={sel} close={close} notify={notify} axis={modal === "exportAxis"} />
      ) : modal === "allParts" ? (
        <>
          <PartsTable top={top} axis={s.axis} f={f} changeAxis={(axis) => go({ axis })} />
          <footer className="dialog-actions">
            <button
              className="report-btn primary"
              data-export-axis
              onClick={() => show("exportAxis")}
            >
              <Download />
              {t("export")}
            </button>
          </footer>
        </>
      ) : modal === "help" ? (
        <div className="dialog-content guide">
          <div className="scope-note">
            <ShieldCheck />
            {t("privacy")} · UTC
          </div>
          <h3>
            <ScanLine />
            {t("visit")}
          </h3>
          <p>{t("visitText")}</p>
          <p>{t("scanHint")}</p>
          <p>{t("activeDaysHint")}</p>
          <p>{t("staticHint")}</p>
          <h3>
            <Info />
            {t("previewTitle")}
          </h3>
          <p>{t("previewText")}</p>
          <h3>
            <CalendarClock />
            {t("historyTitle")}
          </h3>
          <p>{t("historyText")}</p>
          <p>{t("coverageHelp")}</p>
          <p>{t("partialHint")}</p>
          <p>{t("comparingHelp")}</p>
          <h3>
            <ArrowRightLeft />
            {t("currentCampaign")}
          </h3>
          <p>{t("attribution")}</p>
          <h3>
            <ShieldCheck />
            {t("privacy")}
          </h3>
          <p>{t("privacyText")}</p>
          <details className="map-credit">
            <summary>Natural Earth · world-atlas</summary>
            <small>{credit}</small>
          </details>
        </div>
      ) : (
        <Campaigns
          f={f}
          open={(id) => {
            close();
            open(id);
          }}
        />
      )}
    </Dialog>
  );
}

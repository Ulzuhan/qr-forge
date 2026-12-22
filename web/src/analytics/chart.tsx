import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  ChartSpline,
  Table2,
  Info,
  ScanLine,
  ChartNoAxesCombined,
  CalendarDays,
  QrCode,
  TriangleAlert,
  CalendarOff,
} from "lucide-react";
import { useState, useRef, useLayoutEffect, useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { Report, Pair, Scope, Sample } from "./model";
import { isCode, isGroup, percent, change, recent } from "./model";
import { badge, Brand } from "./art";
import type { Format } from "./i18n";

export type Nav = (patch: Partial<Scope>, push?: boolean) => void;
export function Trend({
  value,
  f,
  plain = false,
}: {
  value: ReturnType<typeof percent>;
  f: Format;
  plain?: boolean;
}) {
  if (value === null) return <span className="null">—</span>;
  if (value === "new") return <span className="delta up new">{f.t("new")}</span>;
  const color = value > 0 ? "up" : value < 0 ? "down" : "flat";
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className={"delta " + color + (plain ? " plain" : "")}>
      <Icon aria-hidden />
      <span className="sr">{value > 0 ? "+" : value < 0 ? "−" : ""}</span>
      {f.decimal(Math.abs(value))} %
    </span>
  );
}
export const groupOf = (id: string, f: Format) => (isGroup(id) ? id : f.catalog.code(id).group);
export function colorOf(id: string, f: Format) {
  return id === "all" ? "var(--line-a)" : "var(--" + badge(groupOf(id, f), f) + ")";
}
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, set] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const update = () => set(Math.floor(el.getBoundingClientRect().width));
    const watcher = new ResizeObserver(update);
    watcher.observe(el);
    update();
    return () => watcher.disconnect();
  }, []);
  return { ref, width };
}
function ceilStep(n: number) {
  if (n < 4) return 4;
  const base = 10 ** Math.floor(Math.log10(n / 4));
  const ticks = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 9, 10];
  return Math.ceil(base * ticks.find((x) => x * base * 4 >= n)!) * 4;
}
type Dot = { x: number; y: number };
const round = (v: number) => Math.round(v * 100) / 100;
// Slopes flatten at local extrema and never connect an unobserved interval.
function curve(points: Dot[]) {
  const path = ["M" + round(points[0].x) + " " + round(points[0].y)];
  if (points.length === 1) return path[0] + "h.01";
  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  function tangent(i: number) {
    if (i === 0) return slopes[0];
    if (i === slopes.length) return slopes[i - 1];
    const a = slopes[i - 1],
      b = slopes[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const d = (b.x - a.x) / 3;
    path.push(
      "C" +
        [a.x + d, a.y + tangent(i - 1) * d, b.x - d, b.y - tangent(i) * d, b.x, b.y]
          .map(round)
          .join(" "),
    );
  }
  return path.join("");
}
function segments(arr: Sample[], x: (i: number) => number, y: (v: number) => number) {
  const groups: Dot[][] = [];
  let curr: Dot[] = [];
  arr.forEach((p, i) => {
    if (p.value === null) {
      curr = [];
      return;
    }
    if (!curr.length) groups.push(curr);
    curr.push({ x: x(i), y: y(p.value) });
  });
  return groups.map((points) => ({ line: curve(points), points }));
}
export function Spark({ r, color }: { r: Report; color: string }) {
  const uid = useId().replaceAll(":", "");
  if (r.total === null) return <span className="null">—</span>;
  const values = r.points.map((p) => p.value || 0);
  const hi = Math.max(1, ...values),
    low = Math.min(...values) * 0.85,
    dx = 105 / Math.max(1, r.count - 1);
  const pieces = segments(
    r.points,
    (i) => (r.count === 1 ? 55 : 2 + i * dx),
    (v) => 28 - ((v - low) * 24) / (hi - low),
  );
  return (
    <svg viewBox="0 0 110 33" className="spark" aria-hidden>
      <defs>
        <linearGradient id={"fill" + uid} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {pieces.map(({ points, line }, i) => (
        <g key={i}>
          <path d={line + " V33 H" + points[0].x + "Z"} fill={"url(#fill" + uid + ")"} />
          <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
          {points.length === 1 && (
            <circle cx={points[0].x} cy={points[0].y} r="2" fill={color} />
          )}{" "}
        </g>
      ))}
    </svg>
  );
}
type Series = { r: Report; label: string; color: string; dash?: boolean };
function textPoint(p: Sample, f: Format) {
  return p.value === null
    ? f.t(p.status)
    : f.int(p.value) + (p.status === "partial" ? " · " + f.t("dayPartial") : "");
}
function DayTable({ list, f, dual }: { list: Series[]; f: Format; dual: boolean }) {
  const { t } = f;
  const first = list[0].r,
    second = list[1]?.r;
  return (
    <div tabIndex={0} className="day-wrap scrollable" role="region" aria-label={t("dailyTable")}>
      <table className={"day-table " + (dual ? "side-by-side" : "")}>
        <caption className="sr">
          {t("evolution")} · {f.span(first.range, true)}
        </caption>
        <thead>
          <tr>
            <th scope="col">{t("dayNow")}</th>
            <th scope="col">{dual ? list[0].label : t("scan")}</th>
            {second && !dual && <th scope="col">{t("prevShort")} · UTC</th>}
            {second && (
              <th scope="col">
                {dual ? (
                  list[1].label
                ) : (
                  <>
                    <span className="wide-label">{t("scan")}</span>
                    <span className="compact-label">{t("prevShort")}</span>
                  </>
                )}
              </th>
            )}
            {second && <th scope="col">{dual ? t("readDiff") : t("variation")}</th>}
          </tr>
        </thead>
        <tbody>
          {first.points.map((p, i) => {
            const q = second?.points[i];
            return (
              <tr key={p.day}>
                <th scope="row">{f.day(p.day, true)}</th>
                <td>{textPoint(p, f)}</td>
                {q && !dual && <td>{f.day(q.day, true)}</td>}
                {q && (
                  <td>
                    {textPoint(q, f)}
                    {!dual && <small className="compact-label">{f.day(q.day, true)}</small>}
                  </td>
                )}
                {q && (
                  <td>
                    {dual ? (
                      f.int(
                        p.status !== "observed" || q.status !== "observed"
                          ? null
                          : p.value! - q.value!,
                      )
                    ) : (
                      <Trend
                        f={f}
                        value={
                          p.status === "observed" && q.status === "observed"
                            ? percent(p.value, q.value)
                            : null
                        }
                        plain
                      />
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t("sum")}</th>
            <td>{f.int(first.total)}</td>
            {second && !dual && <td />}
            {second && (
              <>
                <td>{f.int(second.total)}</td>
                <td>
                  {dual ? (
                    f.int(
                      first.status === "observed" && second.status === "observed"
                        ? first.total! - second.total!
                        : null,
                    )
                  ) : (
                    <Trend f={f} value={change(first, second)} plain />
                  )}
                </td>
              </>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
function axisLabels(n: number, k: number) {
  const count = Math.min(k, n);
  return Array.from({ length: count }, (_, i) =>
    Math.round((i * (n - 1)) / Math.max(1, count - 1)),
  );
}
function Graph({ list, f, dual }: { list: Series[]; f: Format; dual: boolean }) {
  const { ref, width } = useWidth(),
    uid = useId().replaceAll(":", "");
  const [pointer, setPointer] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const primary = list[0].r;
  const n = primary.points.length;
  const height = width < 470 ? 211 : width < 850 ? 222 : 246;
  const max = Math.max(...list.map((s) => s.r.peak?.value || 0));
  const ceil = ceilStep(max || 4);
  // Leave space for the wider tabular digits used by Gecko, even on 3-digit axes.
  const left = Math.max(34, f.int(ceil).length * 7 + 14, ceil >= 100 ? 41 : 0);
  const right = width < 450 ? 12 : 16,
    top = 34,
    bottom = height - 32;
  const span = Math.max(0, width - left - right);
  const x = (i: number) => left + (n > 1 ? (span * i) / (n - 1) : span / 2);
  const y = (v: number) => bottom - ((bottom - top) * v) / ceil;
  const pick = (v: number) => Math.min(Math.max(v, 0), n - 1);
  const hit = (client: number) =>
    pick(
      Math.round(
        ((client - ref.current!.getBoundingClientRect().left - left) / Math.max(1, span)) * (n - 1),
      ),
    );
  const best = primary.peak ? primary.peak.day - primary.range.from : n - 1;
  const at = pointer === null ? best : pick(pointer);
  const show = pointer !== null || focused;
  const getAria = (i: number) =>
    list
      .map(
        (s) =>
          (dual ? s.label + " · " : "") +
          f.day(s.r.points[i].day, true) +
          " · " +
          textPoint(s.r.points[i], f),
      )
      .join(", ");
  const tx = x(at);
  const labelW = Math.max(42, f.int(primary.peak?.value || 0).length * 7 + 16);
  const px = Math.min(width - labelW / 2, Math.max(left + labelW / 2, tx));
  const topMarker = y(primary.peak?.value || 0) - 32;
  const tooltipW = Math.min(245, width - 10);
  const tooltipX = Math.min(
    Math.max(3, tx + 17 + tooltipW < width ? tx + 17 : tx - 17 - tooltipW),
    Math.max(3, width - tooltipW - 3),
  );
  const keymap: Record<string, number> = {
    ArrowRight: at + 1,
    ArrowLeft: at - 1,
    ArrowUp: at + 1,
    ArrowDown: at - 1,
    Home: 0,
    End: n - 1,
    PageUp: at + 7,
    PageDown: at - 7,
  };
  return (
    <div
      className="graph"
      ref={ref}
      style={{ height }}
      role="slider"
      aria-label={f.t("evolution") + " · UTC"}
      aria-valuemin={1}
      aria-valuemax={n}
      aria-valuenow={at + 1}
      aria-valuetext={getAria(at)}
      aria-describedby={"tips" + uid}
      tabIndex={0}
      onKeyDown={(e) => {
        if (Object.hasOwn(keymap, e.key)) {
          e.preventDefault();
          setPointer(pick(keymap[e.key]));
          setFocused(true);
        } else if (e.key === "Escape") {
          setFocused(false);
          setPointer(null);
        }
      }}
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible")) setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
        setPointer(null);
      }}
      onPointerDown={(e) => {
        if (e.pointerType === "touch" && pointer === hit(e.clientX)) {
          setPointer(null);
          setFocused(false);
          return;
        }
        setPointer(hit(e.clientX));
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "touch" || e.buttons) setPointer(hit(e.clientX));
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") {
          setPointer(null);
          setFocused(false);
        }
      }}
      onPointerCancel={() => setPointer(null)}
    >
      <span className="sr" id={"tips" + uid}>
        {f.t("inspect")}
      </span>
      {width > 0 && (
        <svg
          aria-hidden
          width={width}
          height={height}
          viewBox={"0 0 " + width + " " + height}
          className="plot"
        >
          <defs>
            <pattern id={uid + "dot"} width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r=".84" fill={list[0].color} opacity=".18" />
            </pattern>
            <pattern
              id={uid + "missing"}
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <line y2="7" stroke="var(--muted)" opacity=".5" strokeWidth="2" />
            </pattern>
            {list.map((s, i) => (
              <linearGradient key={i} id={uid + "g" + i} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor={s.color} stopOpacity={dual ? 0.21 : 0.32} />
                <stop stopColor={s.color} offset="1" stopOpacity=".025" />
              </linearGradient>
            ))}
          </defs>
          {Array.from({ length: 5 }, (_, i) => {
            const v = (ceil * i) / 4;
            return (
              <g key={i}>
                <path
                  d={`M${left} ${y(v)}H${width - right}`}
                  stroke="var(--grid)"
                  strokeWidth="1"
                  strokeDasharray={i ? "3 4" : undefined}
                />
                <text x={left - 10} y={y(v) + 4} textAnchor="end">
                  {f.int(v)}
                </text>
              </g>
            );
          })}
          {axisLabels(n, Math.max(2, Math.min(10, Math.floor((span - 16) / 76) + 1))).map((i) => {
            const label = f.day(primary.points[i].day);
            return (
              <text
                key={i}
                x={Math.max(33, Math.min(width - 33, x(i)))}
                y={height - 8}
                textAnchor="middle"
              >
                {label}
              </text>
            );
          })}
          {primary.points.map((p, i) => {
            if (p.value !== null) return null;
            const gapWidth = span / Math.max(n - 1, 1);
            return (
              <rect
                key={i}
                x={Math.max(left, x(i) - gapWidth / 2)}
                y={top}
                width={n > 1 && (i === 0 || i === n - 1) ? gapWidth / 2 : gapWidth}
                height={bottom - top}
                fill={"url(#" + uid + "missing)"}
              />
            );
          })}
          {list
            .map((s, k) =>
              segments(s.r.points, x, y).map(({ points, line }, i) => {
                const path = line + " V" + bottom + " H" + points[0].x + "Z";
                return (
                  <g key={k + "::" + i}>
                    {(!s.dash || dual) && <path d={path} fill={"url(#" + uid + "g" + k + ")"} />}
                    {!dual && k === 0 && <path d={path} fill={"url(#" + uid + "dot)"} />}
                    <path
                      d={line}
                      stroke={s.color}
                      strokeWidth={s.dash ? (dual ? 2.6 : 2) : 2.75}
                      strokeDasharray={s.dash ? (dual ? "8 5" : "5 6") : undefined}
                      strokeLinecap="round"
                      fill="none"
                    />
                    {(n <= 7 || points.length === 1) &&
                      points.map((pt, i) => (
                        <circle
                          key={i}
                          cx={pt.x}
                          cy={pt.y}
                          r={s.dash ? 2.7 : 3.7}
                          fill="var(--card)"
                          stroke={s.color}
                          strokeWidth="2"
                        />
                      ))}
                  </g>
                );
              }),
            )
            .reverse()}
          {show && (
            <line
              x1={tx}
              x2={tx}
              y1={top - 12}
              y2={bottom}
              stroke="var(--faint)"
              strokeDasharray="2 3"
            />
          )}
          {list.map((s, i) => {
            const v = s.r.points[at].value;
            if (v === null || (!show && (dual || i !== 0 || !primary.peak))) return null;
            return (
              <g key={i}>
                <circle cx={tx} cy={y(v)} r="10" fill={s.color} opacity=".15" />
                <circle
                  cx={tx}
                  cy={y(v)}
                  r="5.1"
                  fill="var(--card)"
                  stroke={s.color}
                  strokeWidth="2.7"
                />
              </g>
            );
          })}
          {!show && !dual && !!primary.peak && (
            <g>
              <rect
                x={px - labelW / 2}
                width={labelW}
                height="22"
                rx="6"
                y={Math.max(0, topMarker)}
                fill="var(--peak)"
                stroke="var(--peak-edge)"
              />
              <text
                x={px}
                y={Math.max(0, topMarker) + 15}
                textAnchor="middle"
                className="peak-label"
              >
                {f.int(primary.peak.value)}
              </text>
            </g>
          )}
        </svg>
      )}
      {show && width > 0 && (
        <div
          aria-hidden="true"
          className="tip"
          style={{ left: tooltipX, top: 12, width: tooltipW }}
        >
          {dual && <b>{f.day(primary.points[at].day, true)}</b>}
          {list.map(({ label, r, color }, i) => (
            <div key={i}>
              <span className="key-dot" style={{ background: color }} />
              <span>{dual ? label : f.day(r.points[at].day, true)}</span>
              <b>{textPoint(r.points[at], f)}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
function Metric({
  label,
  icon,
  children,
  help,
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
  help?: () => void;
}) {
  return (
    <div className="metric">
      <div className="metric-heading">
        {icon}
        {label}
        {help && (
          <button className="help-icon" onClick={help} aria-label={label}>
            <Info />
          </button>
        )}
      </div>
      <div className="metric-value">{children}</div>
    </div>
  );
}
export function Overview({
  state: s,
  top,
  f,
  go,
  onHelp,
  onSelect,
}: {
  state: Scope;
  top: Pair[];
  f: Format;
  go: Nav;
  onHelp: () => void;
  onSelect: () => void;
}) {
  const { t, int, day, decimal } = f,
    [a, b] = top,
    first = a.now;
  const sameColor = !!b && colorOf(first.id, f) === colorOf(b.now.id, f);
  const dual = !!b,
    individual = isCode(first.id);
  const dated = s.range.to !== f.catalog.today - 1;
  const items: Series[] = [
    {
      r: first,
      label: dual ? f.label(first.id) : f.span(s.range, dated),
      color: dual ? colorOf(first.id, f) : "var(--line-a)",
    },
  ];
  if (b)
    items.push({
      r: b.now,
      label: f.label(b.now.id),
      color: sameColor
        ? badge(groupOf(first.id, f), f) === "alpine"
          ? "var(--sound)"
          : "var(--line-b)"
        : colorOf(b.now.id, f),
      dash: true,
    });
  else if (s.past)
    items.push({
      r: a.past,
      label: f.span(a.past.range, dated),
      color: "var(--previous)",
      dash: true,
    });
  const empty = first.status === "missing";
  if (first.status === "untracked")
    return (
      <section className="surface blank">
        <div>
          <ScanLine />
        </div>
        <h2>{t("untracked")}</h2>
        <p>{t("staticHint")}</p>
        <button className="link" onClick={onHelp}>
          {t("counted")}
        </button>
      </section>
    );
  return (
    <section className={"surface report " + (dual ? "dual" : "")} aria-label={t("evolution")}>
      {dual ? (
        <div className="duo">
          {top.map((p, i) => (
            <div key={i} className="pair" style={{ "--series": items[i].color } as CSSProperties}>
              <button className="duo-name" onClick={onSelect}>
                <Brand f={f} group={groupOf(p.now.id, f)} size={29} />
                <span>{f.label(p.now.id)}</span>
              </button>
              <div className="metric-value">
                <strong>{int(p.now.total)}</strong>
                <span className="metric-unit">
                  {f.lang === "de" ? t("scan") : t("scan").toLocaleLowerCase(f.loc)}
                </span>
              </div>
              <div className="duo-foot">
                {t("dailyAvg")} <b>{decimal(p.now.average)}</b>
              </div>
            </div>
          ))}
          <div className="difference" title={items[0].label + " − " + items[1].label}>
            <div className="metric-heading">
              {t("readDiff")}
              <span className="sr">{items[0].label + " − " + items[1].label}</span>
            </div>
            <b>
              {int(
                first.status === "observed" && b.now.status === "observed"
                  ? first.total! - b.now.total!
                  : null,
              )}
            </b>
            {b.now.total !== 0 && <Trend f={f} value={change(first, b.now)} />}
          </div>
        </div>
      ) : (
        <div className="metrics">
          <Metric icon={<ScanLine />} label={t("total")} help={onHelp}>
            <strong>{int(first.total)}</strong>
            {s.past && <Trend f={f} value={change(first, a.past)} />}
          </Metric>
          <Metric icon={<ChartNoAxesCombined />} label={t("dailyAvg")}>
            <strong>{decimal(first.average)}</strong>
          </Metric>
          <Metric icon={<CalendarDays />} label={t("best")}>
            <strong>{int(first.peak?.value ?? null)}</strong>
            {first.peak && <span>{day(first.peak.day)}</span>}
          </Metric>
          <Metric
            icon={individual ? <CalendarDays /> : <QrCode />}
            label={t(individual ? "activeDays" : "scanned")}
            help={onHelp}
          >
            <strong>{empty ? "—" : int(individual ? first.activeDays : first.active)}</strong>
            {(!individual || !empty) && (
              <span className="of">/ {int(individual ? first.observed : first.dynamic)}</span>
            )}
          </Metric>
        </div>
      )}
      {items.some((p) => p.r.status !== "observed") && (
        <button className="coverage" onClick={onHelp}>
          <TriangleAlert />
          <span>
            {t("partial")} · {t("recordedDays")} ·{" "}
            {items.map((x) => x.label + " (" + x.r.observed + "/" + x.r.count + ")").join(" · ")}
          </span>
          <Info />
        </button>
      )}
      <div className="plot-controls">
        <div className="legend">
          {items.map((item, i) => (
            <span key={i}>
              <i
                style={{ borderColor: item.color, borderTopStyle: item.dash ? "dashed" : "solid" }}
              />
              {item.label}
            </span>
          ))}
        </div>
        <div className="graph-options">
          {!dual && (
            <button
              className="switch"
              role="switch"
              aria-label={t("compareDates")}
              aria-checked={s.past}
              onClick={() => go({ past: !s.past })}
            >
              <span>{t("prev")}</span>
              <i />
            </button>
          )}
          <div className="seg small">
            <button
              aria-label={t("timeline")}
              title={t("timeline")}
              aria-pressed={!s.daily}
              onClick={() => go({ daily: false })}
            >
              <ChartSpline />
            </button>
            <button
              aria-label={t("dailyTable")}
              title={t("dailyTable")}
              aria-pressed={s.daily}
              onClick={() => go({ daily: true })}
            >
              <Table2 />
            </button>
          </div>
        </div>
      </div>
      {s.daily ? (
        <DayTable list={items} f={f} dual={dual} />
      ) : items.every((x) => x.r.status === "missing") ? (
        <div className="empty-chart">
          <CalendarOff />
          <strong>{t("missing")}</strong>
          <p>{t("noDates")}</p>
          {s.range.to < f.catalog.today && (
            <button
              className="link"
              data-view-today
              onClick={() => go({ range: recent(1, f.catalog.today) })}
            >
              {t("today")}
            </button>
          )}
        </div>
      ) : (
        <Graph
          key={s.id + ":" + s.compared + ":" + s.range.from + ":" + s.range.to}
          list={items}
          f={f}
          dual={dual}
        />
      )}
      {first.total === 0 && !dual && !s.daily && <p className="zero-note">{t("quietHint")}</p>}
    </section>
  );
}

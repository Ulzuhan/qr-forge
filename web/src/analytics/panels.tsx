import {
  ArrowDown,
  ArrowUp,
  ArrowRightLeft,
  ChevronRight,
  ChevronDown,
  CircleHelp,
  Globe2,
  Smartphone,
  Monitor,
  Tablet,
  QrCode,
  ArrowUpRight,
  ArrowDownToLine,
  Search,
  X,
  Minus,
} from "lucide-react";
import { useMemo, useState, useRef } from "react";
import type { CSSProperties } from "react";
import { dimensions, change, isCode, isGroup } from "./model";
import type { Axis, Pair, Report, Scope } from "./model";
import type { Key, Format } from "./i18n";
import { Brand, CodeArt } from "./art";
import { Spark, Trend, groupOf, colorOf } from "./chart";
import type { Nav } from "./chart";
import earth from "virtual:qr-country-dots";

import { type Order, type Filter, noFilter, clean } from "./navigation";
function sortBy(a: Pair, k: Order) {
  if (k === "scan") return a.now.total;
  const x = change(a.now, a.past);
  return x === "new" ? Infinity : x;
}
export function useRanking(s: Scope, filter: Filter, f: Format) {
  const { id, compared, panel } = s;
  const { members, code, campaigns, pair } = f.catalog;
  const ids = useMemo(
    () =>
      panel === "list"
        ? members("all").map((c) => c.id)
        : compared
          ? isGroup(id)
            ? [...members(id), ...members(compared)].map((c) => c.id)
            : [id, compared]
          : id === "all"
            ? campaigns.map((g) => g.id)
            : members(id).map((q) => q.id),
    [panel, id, compared, campaigns, members],
  );
  const data = useMemo(() => ids.map((key) => pair(key)), [ids, pair]);
  return useMemo(() => {
    const q = clean(filter.query);
    const rows = data.filter(({ now: r }) => {
      if (s.panel !== "list") return true;
      const g = code(r.id).group;
      if (filter.campaign !== "all" && g !== filter.campaign) return false;
      if (q && !clean(f.title(r.id) + " " + f.title(g) + " " + code(r.id).raw.id).includes(q))
        return false;
      return (
        filter.kind === "allCodes" ||
        (filter.kind === "tracked" && r.dynamic > 0) ||
        (filter.kind === "static" && !r.dynamic) ||
        (filter.kind === "quiet" && r.total === 0)
      );
    });
    const key = filter.order === "variation" && !s.past ? "scan" : filter.order;
    return rows.sort((a, b) => {
      const dir = filter.asc ? 1 : -1;
      if (key === "name") return dir * f.title(a.now.id).localeCompare(f.title(b.now.id), f.loc);
      const x = sortBy(a, key),
        y = sortBy(b, key);
      return x === y
        ? f.title(a.now.id).localeCompare(f.title(b.now.id), f.loc)
        : x === null
          ? 1
          : y === null
            ? -1
            : dir * (x - y);
    });
  }, [data, filter, code, s.panel, s.past, f]);
}
export type TableProps = {
  s: Scope;
  f: Format;
  filter: Filter;
  setFilter: (filter: Filter) => void;
  ranked: Pair[];
  open: (target: string) => void;
  choose: () => void;
  help: () => void;
};
export function CodeFilter({
  filter,
  setFilter,
  f,
  s,
  go,
}: {
  s: Scope;
  f: Format;
  filter: Filter;
  setFilter: TableProps["setFilter"];
  go: Nav;
}) {
  const { t } = f;
  return (
    <div className="query-row">
      <label className="text-search">
        <Search />
        <input
          type="search"
          value={filter.query}
          placeholder={t("search")}
          aria-label={t("searchCodes")}
          onChange={(e) => setFilter({ ...filter, page: 0, query: e.target.value })}
          maxLength={160}
        />
        {filter.query && (
          <button
            type="button"
            aria-label={t("clear")}
            onClick={() => setFilter({ ...filter, page: 0, query: "" })}
          >
            <X />
          </button>
        )}
      </label>
      <label className="dropdown">
        <select
          value={filter.campaign}
          aria-label={t("group")}
          onChange={(e) => setFilter({ ...filter, page: 0, campaign: e.target.value })}
        >
          <option value="all">{t("all")}</option>
          {f.catalog.campaigns.map((g) => (
            <option key={g.id} value={g.id}>
              {f.title(g.id)}
            </option>
          ))}
        </select>
        <ChevronDown />
      </label>
      <label className="dropdown">
        <select
          value={filter.kind}
          aria-label={t("filter")}
          onChange={(e) =>
            setFilter({ ...filter, page: 0, kind: e.target.value as Filter["kind"] })
          }
        >
          {(["allCodes", "tracked", "static", "quiet"] as const).map((k) => (
            <option value={k} key={k}>
              {t(k)}
            </option>
          ))}
        </select>
        <ChevronDown />
      </label>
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
    </div>
  );
}
export function Ranking({ s, f, ranked, filter, setFilter, open, choose, help }: TableProps) {
  const { page } = filter;
  const table = useRef<HTMLTableElement>(null);
  function setPage(page: number) {
    setFilter({ ...filter, page });
    requestAnimationFrame(() => {
      const first = table.current?.querySelector<HTMLButtonElement>("[data-focus]");
      first?.focus({ preventScroll: true });
      table.current?.scrollIntoView({ block: "start" });
    });
  }
  const perPage = 25;
  const pages = Math.ceil(ranked.length / perPage);
  const current = Math.max(0, Math.min(pages - 1, page));

  const { t, int } = f;
  const grouped = s.id === "all" && s.panel === "summary",
    list = s.panel === "list";
  const key = filter.order === "variation" && !s.past ? "scan" : filter.order;
  function sortByButton(k: Order, label: Key) {
    return (
      <th scope="col" aria-sort={key === k ? (filter.asc ? "ascending" : "descending") : "none"}>
        <button
          onClick={() =>
            setFilter({
              ...filter,
              page: 0,
              order: k,
              asc: filter.order === k ? !filter.asc : k === "name",
            })
          }
        >
          {t(label)}
          {key === k ? filter.asc ? <ArrowUp /> : <ArrowDown /> : null}
        </button>
      </th>
    );
  }
  return (
    <section className={"surface ranking " + (list ? "list-mode" : "")}>
      <div className="panel-heading">
        <h2>
          {t(grouped ? "campaigns" : "codesNav")}
          {list && <span className="quantity">{int(ranked.length)}</span>}
        </h2>
        {f.catalog.dynamic.length > 1 && ranked.some((p) => p.now.dynamic > 0) && (
          <button className="text-link" onClick={choose}>
            <ArrowRightLeft />
            {t("compare")}
          </button>
        )}
      </div>
      {ranked.length === 0 ? (
        <div className="nothing">
          <Search />
          <b>{t("empty")}</b>
          <button className="link" onClick={() => setFilter(noFilter)}>
            {t("clearFilters")}
          </button>
        </div>
      ) : (
        <table ref={table} className="rank-table">
          <caption className="sr">
            {(grouped ? t("campaigns") : t("codesNav")) + " · " + f.span(s.range, true) + " UTC"}
          </caption>
          <thead>
            <tr>
              {sortByButton("name", grouped ? "group" : "qr")}
              <th scope="col" className="spark-col">
                {t("trend")}
              </th>
              {sortByButton("scan", "scan")}
              {s.past && sortByButton("variation", "variation")}
              <th aria-label={t("details")} scope="col" />
            </tr>
          </thead>
          <tbody>
            {ranked.slice(current * perPage, (current + 1) * perPage).map(({ now: r, past }) => {
              const group = groupOf(r.id, f);
              const name = f.title(r.id);
              const heading = grouped
                ? r.codes + " QR"
                : f.title(group) + " · " + f.catalog.code(r.id).raw.id;
              return (
                <tr key={r.id} className={r.dynamic ? "" : "static-row"}>
                  <th scope="row">
                    <button
                      className="item-trigger"
                      onClick={() => open(r.id)}
                      title={t("details") + " · " + name}
                      data-focus={r.id}
                    >
                      <Brand f={f} group={group} />
                      <span>
                        {name}
                        <small>{heading}</small>
                      </span>
                    </button>
                  </th>
                  <td className="spark-col">
                    {r.total !== null ? (
                      <Spark r={r} color={colorOf(r.id, f)} />
                    ) : (
                      <Minus className="small-dash" />
                    )}
                  </td>
                  {r.total === null ? (
                    <td className="na" colSpan={s.past ? 2 : 1}>
                      {t(r.status)}
                    </td>
                  ) : (
                    <>
                      <td className="count">
                        {int(r.total)}
                        {r.status === "partial" && <span title={t("partial")}>*</span>}
                      </td>
                      {s.past && (
                        <td>
                          <Trend value={change(r, past)} f={f} plain />
                        </td>
                      )}
                    </>
                  )}
                  <td aria-hidden className="end-arrow">
                    <ChevronRight />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {pages > 1 && (
        <div className="rank-pages">
          <button className="report-btn" disabled={!current} onClick={() => setPage(current - 1)}>
            {t("before")}
          </button>
          <span role="status">
            {int(current + 1)} / {int(pages)}
          </span>
          <button
            className="report-btn"
            disabled={current + 1 === pages}
            onClick={() => setPage(current + 1)}
          >
            {t("next")}
          </button>
        </div>
      )}
      {ranked.length > 0 && (
        <button className="footnote" onClick={help}>
          <CircleHelp />
          {t("currentCampaign")} · UTC
          {ranked.some((q) => q.now.status === "partial") ? <span>* {t("partial")}</span> : null}
        </button>
      )}
    </section>
  );
}

const palette = [
  "var(--line-a)",
  "#976ce7",
  "#3c91de",
  "#27ab8a",
  "#dd9d33",
  "#6875b9",
  "#94a0b3",
  "#da6793",
  "#039fbd",
  "#8baa31",
];
const rings = 282.743;
function Donut({
  r,
  axis,
  f,
  highlight,
}: {
  r: Report;
  axis: Axis;
  f: Format;
  highlight: number | null;
}) {
  const values = r.parts[axis],
    sum = r.total!;
  let offset = 0;
  return (
    <div className="donut" aria-hidden>
      <svg viewBox="0 0 110 110">
        {values.map((v, i) => {
          const length = (v * rings) / sum;
          const start = offset;
          offset += length;
          return v > 0 ? (
            <circle
              key={i}
              cx="55"
              cy="55"
              r="45"
              transform="rotate(-90 55 55)"
              fill="none"
              strokeDasharray={
                Math.max(0.01, length - 1.9) + " " + (rings - Math.max(0.01, length - 1.9))
              }
              strokeDashoffset={-start}
              strokeWidth={i === highlight ? 14 : 11}
              stroke={palette[i % palette.length]}
              opacity={highlight === null || i === highlight ? 1 : 0.33}
            />
          ) : null;
        })}
      </svg>
      <div>
        <strong>{f.int(highlight === null ? sum : values[highlight])}</strong>
        <span>
          {highlight === null ? f.t("scan") : f.category(f.catalog.axes[axis][highlight])}
        </span>
      </div>
    </div>
  );
}
function World({
  r,
  highlight,
  countries,
}: {
  countries: string[];
  r: Report;
  highlight: number | null;
}) {
  const max = Math.max(1, ...r.parts.countries);
  return (
    <svg
      className="world"
      viewBox="0 0 480 182"
      fill="none"
      strokeLinecap="round"
      strokeWidth="2.9"
      aria-hidden
    >
      {Object.entries(earth).map(([id, d]) => {
        const i = countries.findIndex((x) => x === id),
          n = r.parts.countries[i] || 0;
        const active = i >= 0 && i === highlight;
        return (
          <path
            d={d}
            key={id}
            stroke={n ? "var(--line-a)" : "var(--world)"}
            strokeWidth={active ? 4 : 3}
            opacity={
              active || !n
                ? 1
                : highlight !== null
                  ? 0.26
                  : Math.min(1, 0.28 + Math.sqrt(n / max) * 0.93)
            }
          />
        );
      })}
    </svg>
  );
}
function Flag({ code: country }: { code: string }) {
  if (!/^[A-Z]{2}$/.test(country)) return <Globe2 aria-hidden />;
  const flag = Array.from(country, (letter) =>
    String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65),
  ).join("");
  return (
    <span className="flag" aria-hidden>
      {flag}
    </span>
  );
}
const rankParts = (r: Report, k: Axis, f: Format) =>
  r.parts[k]
    .map((value, i) => ({ value, key: f.catalog.axes[k][i], i }))
    .sort((a, b) => b.value - a.value);
export function Audience({
  top,
  s,
  f,
  go,
  full,
}: {
  top: Pair[];
  s: Scope;
  f: Format;
  go: Nav;
  full: () => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const { t } = f,
    r = top[0].now,
    a = s.axis;
  const parts = rankParts(r, a, f).filter((row) => row.value > 0);
  const legend = parts.slice(0, 5);
  return (
    <section
      className="surface audience"
      aria-label={t("breakdown")}
      onPointerLeave={() => setHover(null)}
    >
      <div className="axes">
        {dimensions.map((k) => (
          <button
            key={k}
            aria-pressed={a === k}
            onClick={() => {
              go({ axis: k });
              setHover(null);
            }}
          >
            {t(k)}
          </button>
        ))}
      </div>
      {r.total ? (
        <div className="regions">
          {a === "countries" ? (
            <World countries={f.catalog.axes.countries} r={r} highlight={hover} />
          ) : (
            <Donut f={f} r={r} axis={a} highlight={hover} />
          )}
          <ul className="part-list">
            {legend.map(({ value, key, i }) => (
              <li key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
                <span className="axis-label">
                  {a === "countries" ? (
                    <Flag code={key} />
                  ) : a === "devices" ? (
                    key === "iPad" ? (
                      <Tablet />
                    ) : key === "Android" || key === "iPhone" ? (
                      <Smartphone />
                    ) : (
                      <Monitor />
                    )
                  ) : (
                    <i className="key-dot" style={{ background: palette[i % palette.length] }} />
                  )}
                  {f.category(key)}
                </span>
                <span className="meter" aria-hidden>
                  <i
                    style={{
                      width: (100 * value) / parts[0].value + "%",
                      background: a === "countries" ? "var(--line-a)" : palette[i % palette.length],
                    }}
                  />
                </span>
                <b>{f.int(value)}</b>
                <span className="portion">{f.decimal((value / r.total!) * 100)} %</span>
              </li>
            ))}
          </ul>
          <button className="footnote" onClick={full}>
            {t("breakdownAll")} ({parts.length})<ChevronRight />
          </button>
        </div>
      ) : (
        <div className="nothing">
          <Globe2 />
          {t(r.total === 0 ? "quiet" : "missing")}
        </div>
      )}
    </section>
  );
}
export function PartsTable({
  top,
  axis,
  f,
  changeAxis,
}: {
  top: Pair[];
  axis: Axis;
  f: Format;
  changeAxis: (k: Axis) => void;
}) {
  const { t, category, int } = f;
  const labels = f.catalog.axes[axis];
  const rows = labels
    .map((key, i) => ({ i, key, amounts: top.map((r) => r.now.parts[axis][i]) }))
    .filter((x) => x.amounts.some((n) => n))
    .sort((a, b) => Math.max(...b.amounts) - Math.max(...a.amounts));
  return (
    <div className="full-parts">
      <div className="axes">
        {dimensions.map((k) => (
          <button key={k} aria-pressed={axis === k} onClick={() => changeAxis(k)}>
            {t(k)}
          </button>
        ))}
      </div>
      {rows.length ? (
        <table>
          <caption className="sr">{t(axis)}</caption>
          <thead>
            <tr>
              <th scope="col">{t(axis)}</th>
              {top.map((p) => (
                <th key={p.now.id} scope="col">
                  {f.label(p.now.id)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, i, amounts }) => (
              <tr key={i}>
                <th scope="row">
                  <span className="axis-label">
                    {axis === "countries" ? (
                      <Flag code={key} />
                    ) : (
                      <i className="key-dot" style={{ background: palette[i % palette.length] }} />
                    )}
                    {category(key)}
                  </span>
                </th>
                {amounts.map((v, j) => (
                  <td key={j}>
                    {int(top[j].now.total === null ? null : v)}
                    <small>
                      {top[j].now.total ? f.decimal((v / top[j].now.total!) * 100) + " %" : "—"}
                    </small>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t("sum")}</th>
              {top.map((p) => (
                <td key={p.now.id}>{int(p.now.total)}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      ) : (
        <div className="nothing">
          <Globe2 />
          {t(top[0].now.total === null ? "missing" : "quiet")}
        </div>
      )}
    </div>
  );
}
export function CompareDetail({
  top,
  f,
  s,
  go,
  open,
  exportData,
}: {
  top: Pair[];
  f: Format;
  s: Scope;
  go: Nav;
  open: (id: string) => void;
  exportData: () => void;
}) {
  const { t } = f;
  return (
    <div className="columns comparison">
      <section className="surface compare-data">
        <div className="panel-heading">
          <h2>{t("evolution")}</h2>
          <button className="text-link" onClick={exportData}>
            <ArrowDownToLine />
            CSV
          </button>
        </div>
        <table className="duel-table">
          <thead>
            <tr>
              <th scope="col">{t("report")}</th>
              {top.map(({ now: r }) => (
                <th key={r.id} scope="col">
                  <button className="link" onClick={() => open(r.id)}>
                    {f.label(r.id)} <ArrowUpRight />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              ["total", "dailyAvg", "best", "scanned", "coverage", "prev", "variation"] as const
            ).map((k) => (
              <tr key={k}>
                <th scope="row">{t(k === "scanned" && isCode(s.id) ? "activeDays" : k)}</th>
                {top.map(({ now: r, past }) => (
                  <td key={r.id}>
                    {k === "dailyAvg" ? (
                      f.decimal(r.average)
                    ) : k === "best" ? (
                      <>
                        {f.int(r.peak?.value ?? null)}
                        {r.peak && <small>{f.day(r.peak.day)}</small>}
                      </>
                    ) : k === "scanned" ? (
                      r.total === null ? (
                        "—"
                      ) : isCode(r.id) ? (
                        f.int(r.activeDays) + " / " + r.observed
                      ) : (
                        f.int(r.active) + " / " + r.dynamic
                      )
                    ) : k === "coverage" ? (
                      r.observed + " / " + r.count
                    ) : k === "total" ? (
                      f.int(r.total)
                    ) : k === "prev" ? (
                      f.int(past.total)
                    ) : (
                      <Trend f={f} value={change(r, past)} plain />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="muted-bottom">
          {t("prev")} · {f.span(top[0].past.range, true)} UTC
          {top.some((x) => x.past.status !== "observed") && (
            <p>
              {t("recordedDays")} ·{" "}
              {top
                .map((p) => f.label(p.now.id) + " (" + p.past.observed + "/" + p.past.count + ")")
                .join(" · ")}
            </p>
          )}
        </div>
      </section>
      <section className="surface">
        <PartsTable top={top} axis={s.axis} f={f} changeAxis={(axis) => go({ axis })} />
      </section>
    </div>
  );
}
export function CodeDetail({
  f,
  r,
  open,
  choose,
}: {
  f: Format;
  r: Report;
  open: (id: string) => void;
  choose: () => void;
}) {
  if (!isCode(r.id)) return null;
  const { t } = f,
    group = groupOf(r.id, f);
  return (
    <section className="surface specific">
      <div className="panel-heading">
        <h2>
          <QrCode />
          {t("qr")}
        </h2>
        <button className="text-link" onClick={() => open(group)}>
          {t("group")} <ArrowUpRight />
        </button>
      </div>
      <div className={"code-art"} style={{ "--color": colorOf(r.id, f) } as CSSProperties}>
        {r.dynamic ? <CodeArt id={f.catalog.code(r.id).raw.id} /> : <QrCode aria-hidden />}
      </div>
      <div className="code-caption">
        <Brand f={f} group={group} size={42} />
        <div>
          <b>{f.label(r.id)}</b>
          <small>
            {f.title(group)} · {t(r.dynamic ? "tracked" : "untracked")}
          </small>
        </div>
      </div>
      <div className="code-buttons">
        {!!r.dynamic && f.catalog.dynamic.length > 1 && (
          <button className="report-btn" onClick={choose}>
            <ArrowRightLeft />
            {t("compareWith")}
          </button>
        )}
        <a className="report-btn" href={"/" + encodeURIComponent(f.catalog.code(r.id).raw.id)}>
          <ArrowUpRight />
          {t("openQr")}
        </a>
      </div>
    </section>
  );
}

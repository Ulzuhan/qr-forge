import { useState } from "react";
import { useText } from "../lib/i18n";
import { formatDay, formatNumber } from "../lib/format";
import type { Day } from "../lib/series";

export function ScanChart({ series }: { series: Day[] }) {
  const { t, lang } = useText();
  const [selected, setSelected] = useState(series.length - 1);
  const index = Math.min(selected, series.length - 1);
  const current = series[index];
  const date = formatDay(current.day, lang);
  const amount = `${formatNumber(current.count, lang)} ${t(current.count === 1 ? "scan" : "scans")}`;
  const max = Math.max(1, ...series.map((d) => d.count));
  const unit = 10 ** Math.floor(Math.log10(max / 4));
  const ceiling = Math.max(2, Math.ceil(max / unit) * unit);
  const mid = Math.floor(ceiling / 2);

  return (
    <div className="scan-chart">
      <div className="scan-axis" aria-hidden="true">
        {[ceiling, mid, 0].map((tick) => (
          <span key={tick} style={{ bottom: `${(tick / ceiling) * 100}%` }}>
            {formatNumber(tick, lang)}
          </span>
        ))}
      </div>
      <div className="scan-plot">
        <div className="scan-gridline" style={{ bottom: `${(mid / ceiling) * 100}%` }} />
        {series.map(({ day, count }, i) => (
          <div key={day} aria-hidden="true" className="scan-col" data-selected={i === index}>
            <span data-empty={!count} style={{ height: `${(count / ceiling) * 100}%` }} />
          </div>
        ))}
        <input
          type="range"
          min={0}
          max={series.length - 1}
          value={index}
          aria-label={t("daily") + " · " + t("period", series.length)}
          aria-valuetext={`${date} · ${amount}`}
          onChange={(e) => setSelected(e.currentTarget.valueAsNumber)}
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse" || e.buttons) return;
            const box = e.currentTarget.getBoundingClientRect();
            const i = Math.floor((e.clientX - box.left) * series.length / box.width);
            setSelected(Math.max(0, Math.min(series.length - 1, i)));
          }}
        />
      </div>
      <div className="scan-dates" aria-hidden="true">
        {[0, 0.25, 0.5, 0.75, 1].map((position) => (
          <span key={position}>{formatDay(series[Math.round(position * (series.length - 1))].day, lang)}</span>
        ))}
      </div>
      <div className="scan-selected" aria-hidden="true">
        <span>{date} · UTC</span>
        <strong>{amount}</strong>
      </div>
    </div>
  );
}

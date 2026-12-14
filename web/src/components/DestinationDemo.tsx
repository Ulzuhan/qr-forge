import { useState } from "react";
import { useText } from "../lib/i18n";
import { IconArrowRight, IconCheck, IconInfo } from "../ui/icons";
import { QrArt } from "./QrArt";

// The ticket and its QR stay fixed while the simulated destination changes.
export function DestinationDemo({ baseUrl }: { baseUrl: string }) {
  const [tab, setTab] = useState<"tickets" | "program">("tickets");
  const { t } = useText();
  return (
    <section className="panel simulator" aria-label={t("demo")}>
      <div className="drafting">
        <div className="ticket">
          <div className="ticket-art">
            <svg viewBox="0 0 360 212" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              {Array.from({ length: 45 }, (_, i) => (
                <path
                  key={i}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  d={`M -30 ${190 + i * 2} C 104 ${45 + i * 5}, 184 ${345 - i * 6}, 265 ${98 + i * 2} S 352 ${120 + i * 2}, 425 ${-30 + i * 4}`}
                />
              ))}
            </svg>
            <small>
              <i /> Madrid / 26
            </small>
            <strong>FORMA</strong>
            <span>{t("festival")}</span>
          </div>
          <div className="ticket-stub">
            <QrArt value={baseUrl} margin={2} label={t("qrFor", "QR-Forge")} />
            <span>F–26 / 001</span>
          </div>
        </div>
      </div>
      <div className="demo-controls">
        <h2>{t("demo")}</h2>
        <div className="targets">
          {(["tickets", "program"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={tab === v} onClick={() => setTab(v)}>
              <span>{tab === v && <IconCheck size={13} />}</span>
              {t(v)}
            </button>
          ))}
        </div>
        <div className="route-result" aria-live="polite">
          <IconArrowRight size={17} />
          <code key={tab} className="animate-fade">
            forma.example/{tab}
          </code>
        </div>
        <p>
          <IconInfo size={15} />
          {t("demoNote")}
        </p>
      </div>
    </section>
  );
}

import type { Format } from "./i18n";
import { shortUrl } from "../lib/url";
import { contexto } from "../lib/api";
import { QrCode } from "lucide-react";
import type { Group } from "./model";
import { useMemo, useId } from "react";
import QRCode from "qrcode";

// Geometric badges are assigned to arbitrary campaign names from this catalog.
const badges = ["leaf", "sound", "alpine", "solar", "tide", "slate"] as const;
export const badge = (id: Group, f: Format) =>
  badges[(f.catalog.marks.get(id) ?? 0) % badges.length];
export function Brand({ group: id, f, size = 34 }: { group: Group; f: Format; size?: number }) {
  const group = badge(id, f);
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden className={"brand " + group}>
      <rect width="40" height="40" rx="10" fill="currentColor" />
      {group === "leaf" ? (
        <g transform="rotate(8 20 20)">
          <path fill="#c4ebad" d="M10 29Q5 12 30 8C26 19 32 28 12 30L25 14C19 18 13 24 10 29Z" />
          <path fill="#fbf7d3" d="M9 32Q14 22 25 14L11 32Z" />
          <circle cx="28" cy="26" r="4" fill="#fae6a6" />
        </g>
      ) : group === "sound" ? (
        <g strokeLinecap="round" strokeWidth="2.7">
          {[6, 13, 20, 12, 25, 15, 7].map((d, i) => (
            <line
              key={i}
              x1={8 + 4 * i}
              x2={8 + 4 * i}
              y1={20 - d / 2}
              y2={20 + d / 2}
              stroke={i > 3 ? "#fdc5ff" : "#f7f1ff"}
            />
          ))}
        </g>
      ) : group === "alpine" ? (
        <>
          <path fill="#accffb" d="m4 28 11-18 11 18Z" />
          <path fill="white" d="m13 28 13-20 10 20Z" />
          <path d="m6 29q7-5 15-4t14-2v6H6" fill="#d1edff" />
          <circle cx="10" cy="10" r="3.5" fill="#ffe3a1" />
        </>
      ) : group === "solar" ? (
        <g fill="#fff4cf">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="m18.5 5 3 0-.15 10h-2.7Z" transform={"rotate(" + i * 30 + " 20 20)"} />
          ))}
        </g>
      ) : group === "tide" ? (
        <g fill="none" stroke="#bbf6ec" strokeWidth="2.4" strokeLinecap="round">
          {[0, 1, 2].map((i) => (
            <path key={i} d="M7 16Q13 8 20 13T33 10" transform={"translate(0 " + i * 6 + ")"} />
          ))}
        </g>
      ) : (
        <path fill="#deebff" d="M9 30V10h23l-5 6H16v2h10l-5 6h-5v6Z" />
      )}
    </svg>
  );
}

export function CodeArt({ id }: { id: string }) {
  const paths = useMemo(() => {
    const url = shortUrl(contexto().publicUrl, id);
    if (url.length > 1200) return null;
    const q = QRCode.create(url, { errorCorrectionLevel: "M" }).modules;
    let d = "";
    for (let x = 0; x < q.size; x++)
      for (let y = 0; y < q.size; y++) {
        if (q.get(y, x)) d += "M" + (x + 4) + " " + (y + 4) + "h1v1h-1Z";
      }
    return { d, n: q.size + 8 };
  }, [id]);
  if (!paths) return <QrCode aria-hidden />;
  return (
    <svg
      className="sample-qr"
      viewBox={"0 0 " + paths.n + " " + paths.n}
      aria-hidden
      shapeRendering="crispEdges"
    >
      <rect width="100%" height="100%" fill="white" />
      <path d={paths.d} fill="#151f32" />
    </svg>
  );
}

// Small ornamental scan plate. The square paths are decorative, not a QR payload.
export function ScanPlate() {
  const uid = useId().replaceAll(":", "");
  const url = (k: string) => "url(#" + uid + k + ")";
  return (
    <svg className="plate" width="212" height="128" viewBox="0 0 212 128" aria-hidden>
      <defs>
        <linearGradient id={uid + "edge"} x1=".1" x2=".8" y1=".1" y2=".9">
          <stop stopColor="#ffbe80" />
          <stop offset=".48" stopColor="#fe521d" />
          <stop offset="1" stopColor="#d13712" />
        </linearGradient>
        <linearGradient id={uid + "face"} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#ffe2bd" />
          <stop offset=".22" stopColor="#ff9957" />
          <stop offset=".67" stopColor="#fa551f" />
          <stop offset="1" stopColor="#bd2500" />
        </linearGradient>
        <linearGradient id={uid + "beam"} x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#ff5810" stopOpacity="0" />
          <stop offset=".19" stopColor="#ff803d" />
          <stop offset=".58" stopColor="#fffdd2" />
          <stop offset=".79" stopColor="#ff7730" />
          <stop offset="1" stopColor="#ff3d02" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={uid + "fade"}>
          <stop stopColor="white" />
          <stop offset=".98" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={uid + "aura"}>
          <stop stopColor="#ff590b" stopOpacity=".44" />
          <stop offset="1" stopColor="#ff701d" stopOpacity="0" />
        </radialGradient>
        <pattern width="7" height="7" patternUnits="userSpaceOnUse" id={uid + "dots"}>
          <circle cx="3" cy="4" r=".95" fill="#f97835" />
        </pattern>
        <mask id={uid + "hole"}>
          <rect width="212" height="128" fill={url("fade")} />
        </mask>
        <filter id={uid + "fog"} x="-60%" y="-100%" width="220%" height="300%">
          <feGaussianBlur stdDeviation="2.7" />
        </filter>
      </defs>
      <rect width="212" height="128" fill={url("dots")} mask={url("hole")} />
      <ellipse cx="107" cy="91" rx="79" ry="38" fill={url("aura")} opacity=".64" />
      <g transform="translate(107 62) matrix(1 .48 -.85 .62 0 0)">
        {[
          [15, 0.32],
          [10, 0.58],
          [5, 0.85],
        ].map(([gap, opacity]) => (
          <rect
            key={gap}
            x="-35"
            y="-35"
            width="70"
            height="70"
            rx="10"
            stroke={url("edge")}
            fill="#ff7a25"
            fillOpacity=".09"
            strokeOpacity={opacity}
            transform={"translate(" + gap + " " + gap + ")"}
          />
        ))}
        <rect x="-33" y="-33" width="70" height="70" rx="10" fill={url("edge")} />
        <rect
          x="-35"
          y="-35"
          width="70"
          height="70"
          rx="10"
          fill={url("face")}
          stroke="#ffaa61"
          strokeWidth="1.3"
        />
        <g fill="none" stroke="#fff6df" strokeWidth="3.5" strokeLinejoin="round">
          {["-23 -23", "5 -23", "-23 5"].map((xy) => (
            <g key={xy} transform={"translate(" + xy + ")"}>
              <rect width="17" height="17" rx="2.4" />
              <rect x="6.1" y="6.1" width="4.8" height="4.8" rx=".5" fill="#fff" stroke="none" />
            </g>
          ))}
          <path d="M5 5h6v8H5v9h6m6-17h6v9m-6-3v11h6" />
        </g>
      </g>
      <path d="M24 75 187 42" stroke={url("beam")} strokeWidth="7" filter={url("fog")} />
      <path d="M24 75 187 42" stroke={url("beam")} strokeWidth="1.8" />
      <circle className="pulse" cx="122" cy="55.2" r="2.5" fill="#fff9d8" />
    </svg>
  );
}

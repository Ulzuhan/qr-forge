import { memo } from "react";
import type { Item } from "./model";
import { thumb } from "./qr";
import { LoaderCircle, ImageOff } from "lucide-react";
import { useUI } from "./strings";

const frames = [
  "#c1ddd0",
  "#35245c",
  "#bcd5f2",
  "#f9b599",
  "#d0d2d9",
  "#f9dda9",
  "#96cdb7",
  "#512645",
];
const ends = [
  "#e9f0d7",
  "#8456cb",
  "#e7f2fc",
  "#ffe2bd",
  "#eeebdf",
  "#ffeac9",
  "#c9e9da",
  "#e68b97",
];
const lin = (n: number) => Array.from({ length: n }, (_, i) => i);

function Branch({ transform }: { transform: string }) {
  return (
    <g transform={transform}>
      <path
        d="M0 197 Q7 88 129 0"
        fill="none"
        stroke="#567651"
        strokeWidth="1.8"
      />
      {[
        [7, 157, -104, 1.11],
        [17, 130, -18, 1.16],
        [29, 109, -91, 1.03],
        [44, 89, -9, 0.98],
        [60, 70, -75, 1],
        [77, 51, -13, 0.84],
        [93, 33, -61, 0.77],
        [116, 13, -25, 0.71],
      ].map(([x, y, r, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
          <path
            d="M-2 0Q24 -25 65 -12 Q29 9 -2 0"
            fill="#395441"
            opacity=".17"
            transform="translate(1 4)"
          />
          <path
            d="M-2 0Q24 -25 65 -12 Q29 9 -2 0"
            fill={["#416c4e", "#325c47", "#87a368", "#4e835b"][i % 4]}
          />
          <path
            d="M-2 0Q30 -11 65 -12 Q29 9 -2 0"
            fill="#0a392c"
            opacity=".34"
          />
          <path
            d="M2 0Q31 -10 57 -12"
            stroke="#c6d89c"
            opacity=".65"
            strokeWidth=".8"
            fill="none"
          />
        </g>
      ))}
      {[
        [10, 159],
        [29, 109],
        [60, 70],
      ].map(([x, y], i) => (
        <g key={i} transform={`translate(${x + 7} ${y - 4}) rotate(28)`}>
          <ellipse rx="6.8" ry="11" fill="#263d26" />
          <ellipse cx="-2" cy="-2" rx="2" ry="5" fill="#8f9d55" opacity=".65" />
        </g>
      ))}
    </g>
  );
}

function Composition({ scene: s }: { scene: number }) {
  switch (s) {
    case 0:
      return (
        <>
          <Branch transform="translate(363,210) rotate(185) scale(1.15)" />
          <Branch transform="translate(-32,11) rotate(1) scale(.83)" />
        </>
      );
    case 1:
      return (
        <>
          <path
            d="M0 108C75 4 117 35 190 86S316 181 380 79V230H0"
            fill="#3e237f"
            opacity=".38"
          />
          {lin(31).map((j) => (
            <path
              key={j}
              d={`M-20 ${151 - j * 2.7} C65 ${-45 + j * 6},80 ${49 + j * 4} 153 ${127 + j * 0.9} S323 ${238 - j * 10} 388 ${36 + j * 4}`}
              stroke={j < 16 ? "#ecbeff" : "#c199ff"}
              fill="none"
              strokeWidth="1.15"
              opacity={0.68 - j * 0.009}
            />
          ))}
        </>
      );
    case 2:
      return (
        <>
          <circle cx="273" cy="70" r="40" fill="#fff9de" />
          <path
            d="M0 121L45 83L60 90L98 57L146 125L214 95L244 114L335 66L373 127V230H0"
            fill="#92b4db"
          />
          <path d="M-8 73Q61 80 131 157T377 89V220H-8" fill="#6194c6" />
          <path
            d="M-9 176L103 127L190 170L296 120L380 117V228H-8"
            fill="#4375b0"
          />
          <path d="M0 129Q79 146 141 171 T363 139V219H0" fill="#26558b" />
          <path d="M0 165Q83 173 180 183T360 170V220H0" fill="#153b67" />
          <path
            d="M47 61q6-3 11 2q3-6 9-5 M72 46q4-1 7 3q3-5 7-3"
            stroke="#34577d"
            strokeWidth="2"
            fill="none"
          />
        </>
      );
    case 3:
      return (
        <>
          {lin(24).map((i) => (
            <path
              key={i}
              transform={`translate(270 148) rotate(${i * 15})`}
              d="M0 0L-23 -410L22 -410Z"
              fill="#f57339"
              opacity=".48"
            />
          ))}
          <circle cx="270" cy="148" r="57" fill="#e35027" />
          <circle cx="270" cy="148" r="39" fill="#ffb575" />
          <path d="M-13 22L119 199H-13" fill="#f38442" opacity=".55" />
          <path d="M-31 69L96 224H-31" fill="#dd5526" />
        </>
      );
    case 4:
      return (
        <>
          <path
            d="M0 170L80 102 166 155V234H0M250 63L295 34L375 67V225H250Z"
            fill="#5d6785"
          />
          <path
            d="M0 95L52 60 116 101V218H0M244 128L320 73 375 110V222H244Z"
            fill="#21324d"
          />
          <path
            d="M52 60L116 101V220H52M320 73L375 110V220H320"
            fill="#8790a7"
          />
          {lin(20).map((i) => (
            <path
              key={i}
              d={`M${-14 + i * 6} 53V215M${247 + i * 6} 22V212`}
              stroke="#f1f2f9"
              strokeWidth=".9"
              opacity=".45"
            />
          ))}
        </>
      );
    case 5:
      return (
        <>
          {lin(11).map((j) => (
            <ellipse
              key={j}
              cx="306"
              cy="136"
              rx={34 + j * 9}
              ry={28 + j * 10}
              transform="rotate(39 306 136)"
              fill="none"
              stroke="#b55e30"
              strokeWidth={4.8}
              opacity={0.89 - j * 0.055}
            />
          ))}
          {lin(9).map((j) => (
            <ellipse
              key={j}
              cx="21"
              cy="45"
              rx={21 + j * 12}
              ry={13 + j * 10}
              transform="rotate(-54 21 45)"
              fill="none"
              stroke="#a05328"
              strokeWidth="4"
              opacity={0.86 - j * 0.045}
            />
          ))}
        </>
      );
    case 6:
      return (
        <>
          <circle cx="84" cy="54" r="27" fill="#f9edb4" />
          <path
            d="M0 97L60 77L122 93L177 139L310 49L380 99V200H0"
            fill="#61a895"
          />
          <path
            d="M-12 89L107 135L209 114L256 135L370 68V222H-12"
            fill="#367f72"
          />
          {lin(56).map((i) => {
            const y = 180 - 38 * Math.cos(i * 0.13) - 10 * Math.sin(i * 3),
              h = 37 + 21 * Math.cos(i * 2.2);
            return (
              <path
                fill={i % 2 ? "#1e5e52" : "#124c46"}
                key={i}
                d={`M${i * 7 - 10} ${y - h}l-11 ${h}v150h22v-150Z`}
              />
            );
          })}
          <path d="M0 126Q87 165 182 171T360 120V214H0" fill="#0b3d39" />
        </>
      );
    default:
      return (
        <>
          {lin(15).map((j) => (
            <ellipse
              key={j}
              cx="183"
              cy="90"
              rx={114 + j * 8}
              ry={12 + j * 7}
              transform={`rotate(${12 - j * 4} 180 90)`}
              fill="none"
              stroke="#ffd0c8"
              strokeWidth="1.25"
              opacity=".73"
            />
          ))}
          <circle cx="281" cy="55" r="19" fill="#ffd5bd" />
          <circle cx="44" cy="150" r="6" fill="#ffd8d1" />
        </>
      );
  }
}
export const Symbols = memo(function Symbols() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: "absolute", pointerEvents: "none" }}
    >
      <defs>
        {lin(8).map((s) => (
          <linearGradient
            id={"wash" + s}
            key={s}
            x1="0%"
            y1="100%"
            x2="100%"
            y2="0%"
          >
            <stop stopColor={frames[s]} />
            <stop offset="1" stopColor={ends[s]} />
          </linearGradient>
        ))}
        {lin(8).map((s) => (
          <symbol
            key={s}
            id={"scene" + s}
            viewBox="0 0 360 202"
            preserveAspectRatio="xMidYMid slice"
          >
            <rect width="360" height="202" fill={"url(#wash" + s + ")"} />
            <Composition scene={s} />
          </symbol>
        ))}
      </defs>
    </svg>
  );
});
export const Artwork = memo(
  function Artwork({
    q,
    owner,
    bare = false,
  }: {
    q: Item;
    owner: string;
    bare?: boolean;
  }) {
    const { t } = useUI();
    const pending = q.hasDesign && !q.style && !q.failed;
    const url = pending || q.failed ? "" : thumb(q, owner);
    return (
      <>
        {!bare && (
          <svg className="scene" aria-hidden="true" width="100%" height="100%">
            <use href={"#scene" + q.scene} />
          </svg>
        )}
        {url ? (
          <img src={url} alt="" decoding="async" draggable={false} />
        ) : (
          <span
            className="qr-placeholder"
            role="img"
            aria-label={t(pending ? "loading" : "previewError")}
          >
            {pending ? <LoaderCircle /> : <ImageOff />}
          </span>
        )}
      </>
    );
  },
  (a, b) =>
    a.owner === b.owner &&
    a.q.v === b.q.v &&
    a.q.scene === b.q.scene &&
    a.q.failed === b.q.failed &&
    a.q.style === b.q.style &&
    a.q.id === b.q.id &&
    a.bare === b.bare,
);

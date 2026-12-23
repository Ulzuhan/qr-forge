import { useId, useMemo, useLayoutEffect, useState, useRef } from 'react';
import { matrix, ref, themeFor, type Graphic, type Campaign } from './model';
const colors = {
  prisma: [
    '#241459',
    '#6634b3',
    '#e278c5',
    '#ff9b87',
    '#ffdeb0',
    '#ffbd68',
    '#ab4fbb',
    '#6331ac',
    '#312173',
    '#181645',
    '#f186bc',
  ],
  nube: [
    '#134683',
    '#3278bb',
    '#5caee8',
    '#acd7fa',
    '#ffedc2',
    '#fff6cc',
    '#72ace2',
    '#3877b4',
    '#20538c',
    '#112e55',
    '#b0e6ff',
  ],
  oliva: [
    '#06382d',
    '#0a6154',
    '#6fb692',
    '#ecdda2',
    '#fde3a1',
    '#ffecb7',
    '#639e76',
    '#2d795e',
    '#175548',
    '#0c3934',
    '#d1e4ad',
  ],
  lumo: [
    '#7c2042',
    '#cd3b3c',
    '#ff7a42',
    '#ffb960',
    '#ffdd88',
    '#fff7b9',
    '#da6045',
    '#b83b40',
    '#842245',
    '#421e45',
    '#ffa67d',
  ],
};
// Four campaign identities, drawn with self-contained paths so the ticket can leave the page as SVG.
function Landscape({ campaign }: { campaign: ReturnType<typeof themeFor> }) {
  const id = useId().replace(/[^\w-]/g, '');
  const url = (name: string) => 'url(#' + id + name + ')';
  const [a, b, c, d, e, sun, m1, m2, m3, m4, water] = colors[campaign];
  const alpine = campaign === 'nube';
  const glow = campaign === 'lumo';
  return (
    <g>
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          {[a, b, c, d, e].map((v, i) => (
            <stop key={v} offset={[0, 0.33, 0.58, 0.78, 0.95][i]} stopColor={v} />
          ))}
        </linearGradient>
        <linearGradient id={id + 'sun'} x2="0" y2="1">
          <stop stopColor="#fffacf" />
          <stop offset=".5" stopColor={sun} />
          <stop offset="1" stopColor={d} />
        </linearGradient>
        <radialGradient id={id + 'glow'}>
          <stop stopColor={sun} stopOpacity=".65" />
          <stop offset="1" stopColor={d} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + 'water'} x2="0" y2="1">
          <stop stopColor={water} />
          <stop offset="1" stopColor={m2} />
        </linearGradient>
        <linearGradient id={id + 'mount'} x2=".9" y2=".1">
          <stop stopColor={m2} />
          <stop offset="1" stopColor={m1} />
        </linearGradient>
        <clipPath id={id + 'disc'}>
          <circle cx="221" cy="82" r="33" />
        </clipPath>
      </defs>
      <rect width="300" height="144" fill={url('sky')} />
      <circle cx="221" cy="82" r="89" fill={url('glow')} />
      {glow &&
        Array.from({ length: 17 }, (_, i) => (
          <path
            key={i}
            d="M221 82l-8-220h39Z"
            fill="#ffcd73"
            opacity=".17"
            transform={'rotate(' + i * 21.18 + ' 221 82)'}
          />
        ))}
      {Array.from({ length: 48 }, (_, i) => (
        <circle
          key={i}
          cx={((i * 271.3 + 51) % 296) + 2}
          cy={(i * 41.7 + 7) % 73}
          r={i % 4 === 0 ? 0.92 : 0.47}
          fill="#fff9d6"
          opacity={i % 3 === 0 ? 0.45 : 0.84}
        />
      ))}
      <path
        d="m160 16 1.2 4.2 4.2 1.2-4.2 1.2L160 27l-1.2-4.4-4.2-1.2 4.2-1.2zm116 23 .8 3.2 3.2.8-3.2.8-.8 3.2-.8-3.2-3.2-.8 3.2-.8Z"
        fill="#fffbda"
      />
      <path d="M203 32 259 4M197 36 225 22" stroke="#fff9cc" opacity=".59" strokeWidth=".75" />
      <g clipPath={url('disc')}>
        <path
          d="M184 47H255V79H184ZM184 80H255V85H184ZM184 86.5H255V90H184ZM184 92H255V95H184ZM184 97H255V99H184ZM184 101H255V103H184Z"
          fill={url('sun')}
        />
      </g>
      <path
        d="M0 95 28 70 50 80 74 67 98 86 124 79 147 88 169 84 189 93 206 92 218 97 235 90 242 91 271 75 300 78V144H0Z"
        fill={m1}
      />
      <path
        d="M0 75 27 81 72 101 87 97 116 101 137 93 155 91 177 99 209 107 249 98 270 73 300 66V144H0Z"
        fill={url('mount')}
      />
      <path
        d="M0 41 15 52 25 54 42 68 60 77 69 74 90 87 99 89 118 99 133 98 160 107 193 112 261 109 274 103 300 91V144H0Z"
        fill={m3}
      />
      {alpine && <path d="m45 81 29-14 24 19-18-8 1 5-16-8zm95 10 29-7 17 9-16-4-4 4-6-3Z" fill="#e1f7fc" />}
      <path d="M0 108H300V144H0Z" fill={url('water')} />
      {Array.from({ length: 18 }, (_, i) => (
        <path
          key={i}
          d={`M${222 - ((i * 5.8) % 23)} ${109 + i * 1.81}h${9 + ((i * 11) % 37)}`}
          stroke={i % 3 ? sun : water}
          opacity={0.9 - i * 0.038}
          strokeLinecap="round"
          strokeWidth={0.64 + (i % 3) * 0.4}
        />
      ))}
      <path
        d="M0 81 17 87 28 85 55 96 65 94 104 109 139 112 119 115 155 119 166 125 116 126 158 134 198 144H0ZM300 54 278 75 267 81 256 95 233 102 288 101 254 110 237 112 279 116 247 123 300 131Z"
        fill={m3}
      />
      <path
        d="M0 86Q31 107 71 110L81 116 127 122 89 126 142 133 164 144H0ZM300 83 288 94 280 96 267 108 300 106 289 122 257 132 230 144H300Z"
        fill={m4}
      />
      {Array.from({ length: 22 }, (_, i) => {
        const x = i < 14 ? i * 6 : 300 - (i - 14) * 4;
        const y = i < 14 ? 89 + 2.4 * i : 93 + (i - 14) * 2.1;
        return (
          <path
            key={i}
            d="M0 0 -4 -1 -2 -4 -3 -4 -1.5 -8 -2.5 -8 0 -15 2.5 -8 1.5 -8 3 -4 2 -4 4 -1Z"
            fill={m4}
            transform={'translate(' + x + ' ' + y + ')scale(' + (2.05 - (i % 4) * 0.35) + ')'}
          />
        );
      })}
      <g fill="white" transform="translate(20 21)">
        {campaign === 'prisma' ? (
          <g stroke="white" strokeWidth="2.55" strokeLinecap="round">
            {[6, 15, 20, 12, 25, 14, 7].map((length, i) => (
              <path key={i} d={`M${3 + 3.65 * i} ${10 - length / 2}v${length}`} />
            ))}
          </g>
        ) : campaign === 'nube' ? (
          <path d="M0 21 10 4 15 12 20 1 31 21Z" />
        ) : campaign === 'oliva' ? (
          <path d="M3 21Q-2 3 25 0 24 24 6 21L17 7Z" />
        ) : (
          Array.from({ length: 10 }, (_, i) => (
            <path key={i} d="M12 -3h3v9h-3Z" transform={'rotate(' + 36 * i + ' 13.5 10)'} />
          ))
        )}
        <text x="36" y="17" fontFamily="Arial, sans-serif" fontSize="21" fontWeight="700" letterSpacing="-.8">
          QR-Forge
        </text>
      </g>
    </g>
  );
}
export function Ticket({
  payload,
  campaign,
  id,
  label,
  graphic,
}: {
  payload: string;
  graphic?: Graphic;
  campaign: Campaign;
  id: number;
  label: string;
}) {
  const m = useMemo(() => graphic ?? matrix(payload), [graphic, payload]);
  const unique = useId().replace(/[^\w-]/g, '');
  return (
    <svg
      viewBox="0 0 300 442"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label}
      className="qr-ticket"
      width="900"
      height="1326"
    >
      <defs>
        <clipPath id={unique}>
          <path d="M0 16Q0 0 16 0H284Q300 0 300 16V134a10 10 0 0 0 0 20V426Q300 442 284 442H16Q0 442 0 426V154a10 10 0 0 0 0-20Z" />
        </clipPath>
      </defs>
      <g clipPath={'url(#' + unique + ')'}>
        <rect width="300" height="442" fill="white" />
        <Landscape campaign={themeFor(campaign)} />
        <svg
          x="19"
          y="149"
          width="262"
          height="262"
          viewBox={`0 0 ${m.size} ${m.size}`}
          shapeRendering="crispEdges"
        >
          <path d={m.path} fill="#14192d" />
        </svg>
        <path d="M33 420H93M207 420H267" stroke="#c9d1dc" strokeWidth="1.7" strokeDasharray="4 5" />
        <text
          x="150"
          y="425"
          textAnchor="middle"
          fill="#4f576f"
          fontSize="14"
          fontFamily="monospace"
          fontWeight="700"
          letterSpacing="1"
        >
          {ref(id)}
        </text>
      </g>
    </svg>
  );
}
export function QRImage({ payload, title, graphic }: { payload: string; graphic?: Graphic; title: string }) {
  const m = useMemo(() => graphic ?? matrix(payload), [graphic, payload]);
  const svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = svg.current!;
    // Keep the marks on whole device pixels at mobile and desktop densities.
    const measure = () =>
      setWidth(Math.floor(node.getBoundingClientRect().width * (window.devicePixelRatio || 1)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    window.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  const pitch = Math.max(1, Math.floor(width / m.size));
  const side = width >= m.size ? width : m.size;
  const offset = Math.floor((side - m.size * pitch) / 2);
  return (
    <svg
      ref={svg}
      className="qr"
      viewBox={`0 0 ${side} ${side}`}
      role="img"
      aria-label={title}
      shapeRendering="crispEdges"
    >
      <rect width={side} height={side} fill="#fff" />
      <path transform={`translate(${offset} ${offset}) scale(${pitch})`} fill="#101a2a" d={m.path} />
    </svg>
  );
}
export function FileScene() {
  return (
    <svg aria-hidden="true" viewBox="0 0 235 145" className="file-scene">
      <defs>
        <linearGradient id="fc" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ffb260" />
          <stop offset=".48" stopColor="#be3509" />
          <stop offset="1" stopColor="#ab2805" />
        </linearGradient>
        <linearGradient id="fl" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#fefeff" />
          <stop offset="1" stopColor="#edf0fb" />
        </linearGradient>
      </defs>
      <ellipse cx="118" cy="129" rx="91" ry="7" fill="#703323" opacity=".09" />
      <g stroke="#f98d4d" strokeWidth="1.35" fill="none" opacity=".7">
        <path d="M35 11v12m-6-6h12m160 75v12m-6-6h12" />
        <circle cx="183" cy="19" r="2.8" />
        <circle cx="17" cy="76" r="2.8" />
      </g>
      <g transform="rotate(-13 112 88)">
        <rect x="44" y="31" width="126" height="91" rx="10" fill="#f89747" />
        <path d="M45 52V37Q45 30 52 30H91L101 41H157Q168 41 168 49V53" fill="#ffbf78" />
      </g>
      <g transform="rotate(7 122 62)">
        <rect x="74" y="12" width="97" height="105" rx="9" fill="#c6d1e7" />
        <rect x="74" y="9" width="97" height="105" rx="9" fill="url(#fl)" stroke="#d6deec" />
        {Array.from({ length: 4 }, (_, i) => (
          <g key={i} transform={'translate(0 ' + i * 11 + ')'}>
            <rect x="87" y="24" width="12" height="6" rx="2" fill={i ? '#d0d9ea' : '#ff9e5a'} />
            <rect x="104" y="24" width="30" height="6" rx="2" fill={i ? '#d0d9ea' : '#ff9e5a'} />
            <rect x="139" y="24" width="18" height="6" rx="2" fill={i ? '#d0d9ea' : '#ff9e5a'} />
          </g>
        ))}
      </g>
      <path
        d="M47 52H96L109 63H179Q187 63 184 72L172 117Q170 126 161 126H51Q41 126 40 116L36 62Q35 52 47 52Z"
        fill="url(#fc)"
        stroke="#ff7a20"
        strokeWidth="1.4"
      />
      <path d="M39 58Q39 54 47 54H94L108 65H177" fill="none" stroke="#ffc37a" strokeWidth="1.5" />
      <text
        x="107"
        y="102"
        textAnchor="middle"
        fontFamily="Arial,sans-serif"
        letterSpacing="1"
        fontWeight="bold"
        fontSize="23"
        fill="white"
      >
        CSV
      </text>
    </svg>
  );
}

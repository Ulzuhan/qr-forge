import { strFromU8, unzlibSync } from 'fflate';
import { useEffect, useId, useMemo, useState } from 'react';
import { Minus, Plus, LocateFixed } from 'lucide-react';
import packed from './outlines.json';
type Area = { min: number; max: number; top: number; bottom: number; path: string };
const areas: Area[] = JSON.parse(
  strFromU8(unzlibSync(Uint8Array.from(atob(packed.data), (c) => c.charCodeAt(0)))),
);
import { locations, coordinate, type Values } from './model';
import type { Translate } from './i18n';
const clamp = (n: number, limit: number) => Math.min(limit, Math.max(-limit, n || 0));
const scales = [360, 140, 70, 35, 17, 8, 4, 2];
function project(values: Values) {
  return { x: clamp(+coordinate(values.lon || '0'), 180), y: clamp(-coordinate(values.lat || '0'), 90) };
}
const positions = [
  ...locations,
  { place: 'Lisboa', lon: '-9.1393', lat: '38.7223' },
  { place: 'Barcelona', lat: '41.387', lon: '2.169' },
  { place: 'Sevilla', lat: '37.389', lon: '-5.984' },
  { place: 'Bilbao', lat: '43.263', lon: '-2.935' },
  { place: 'Málaga', lat: '36.721', lon: '-4.421' },
  { place: 'Ibiza', lat: '38.909', lon: '1.432' },
  { place: 'Roma', lat: '41.903', lon: '12.496' },
  { place: 'Lyon', lat: '45.76', lon: '4.83' },
  { place: 'Dublin', lat: '53.35', lon: '-6.26' },
];
export default function AtlasMap({
  t,
  values,
  onChange,
}: {
  t: Translate;
  values: Values;
  onChange: (patch: Values) => void;
}) {
  const here = project(values);
  const [view, move] = useState(() => ({ ...here, scale: 4 }));
  const label = useId(),
    width = scales[view.scale],
    height = width / 2;
  const x = clamp(view.x, 180 - width / 2) - width / 2,
    y = clamp(view.y, 90 - height / 2) - height / 2;
  const land = useMemo(
    () =>
      areas
        .filter((a) => a.max >= x && a.min <= x + width && a.bottom >= y && a.top <= y + height)
        .map((a) => a.path)
        .join(''),
    [width, height, x, y],
  );
  const selected = locations.findIndex((p) => p.lat === values.lat && p.lon === values.lon);
  const jump = (i: number) => {
    if (!locations[i]) return;
    move({ ...project(locations[i]), scale: 4 });
    onChange({ ...locations[i] });
  };
  const mark = (u: number, v: number) => {
    const lon = clamp(u, 180),
      lat = clamp(-v, 90);
    if (lon < x || lon > x + width || -lat < y || -lat > y + height) move({ ...view, x: lon, y: -lat });
    onChange({ place: '', lat: lat.toFixed(6), lon: lon.toFixed(6) });
  };
  const zoom = (step: number) => move({ ...here, scale: view.scale + step });
  const inside = here.x >= x && here.x <= x + width && here.y >= y && here.y <= y + height;
  useEffect(() => {
    if (
      inside ||
      !values.lat ||
      !values.lon ||
      !Number.isFinite(+coordinate(values.lat)) ||
      !Number.isFinite(+coordinate(values.lon))
    )
      return;
    const timer = setTimeout(() => move((prev) => ({ ...prev, x: here.x, y: here.y })), 350);
    return () => clearTimeout(timer);
  }, [inside, here.x, here.y, values.lat, values.lon]);
  const pinX = ((here.x - x) / width) * 100,
    pinY = ((here.y - y) / height) * 100;
  return (
    <div className="atlas-map">
      <label className="field">
        <span>{t('preset')}</span>
        <select value={selected} onChange={(e) => jump(+e.target.value)}>
          <option value={-1} disabled>
            {t('customPin')}
          </option>
          {locations.map((p, i) => (
            <option key={p.place} value={i}>
              {p.place}
            </option>
          ))}
        </select>
      </label>
      <div className="map-canvas">
        <div className="map-face" aria-hidden="true">
          <svg
            viewBox={[x, y, width, height].join(' ')}
            preserveAspectRatio="none"
            width="100%"
            height="100%"
            aria-hidden="true"
          >
            <path
              d={land}
              stroke="#8cbaa6"
              transform={'scale(' + packed.scale + ')'}
              strokeWidth={width / (520 * packed.scale)}
              fill="#dcebd4"
            />
          </svg>
          <span className="geo-grid" />
          {positions.map((site) => {
            const coord = project(site);
            const u = ((coord.x - x) / width) * 100,
              v = ((coord.y - y) / height) * 100;
            if (
              u < 9 ||
              u > 90 ||
              v < 9 ||
              v > 85 ||
              width > 35 ||
              (Math.abs(u - pinX) < 8 && Math.abs(v - pinY) < 16)
            )
              return null;
            return (
              <span key={site.place} className="city" style={{ left: u + '%', top: v + '%' }}>
                {site.place.split(' · ')[0]}
              </span>
            );
          })}
          {inside && (
            <span className="map-pin" style={{ left: pinX + '%', top: pinY + '%' }}>
              <svg viewBox="0 0 36 43" aria-hidden="true">
                <path
                  d="M18 42C16 36 2 26 2 17a16 16 0 1 1 32 0c0 9-14 19-16 25Z"
                  fill="#da3c0b"
                  stroke="white"
                  strokeWidth="2"
                />
                <circle cx="18" cy="17" r="6" fill="white" />
              </svg>
            </span>
          )}
        </div>
        <button
          type="button"
          aria-label={t('locationHead') + ' · ' + (values.lat || '—') + ', ' + (values.lon || '—')}
          aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
          aria-describedby={label}
          className="geo-view"
          onClick={(e) => {
            if (!e.detail) return zoom(0);
            const box = e.currentTarget.getBoundingClientRect();
            mark(
              x + (width * (e.clientX - box.left)) / box.width,
              y + (height * (e.clientY - box.top)) / box.height,
            );
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 0.0001 : width / 200;
            if (e.key.startsWith('Arrow')) {
              e.preventDefault();
              mark(
                here.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
                here.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0),
              );
            }
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              zoom(0);
            }
          }}
        />
        <div className="map-controls">
          <button
            type="button"
            aria-label={t('zoomIn')}
            disabled={view.scale === scales.length - 1}
            onClick={() => zoom(1)}
          >
            <Plus />
          </button>
          <button
            type="button"
            aria-label={t('zoomOut')}
            disabled={view.scale === 0}
            onClick={() => zoom(-1)}
          >
            <Minus />
          </button>
          <button type="button" aria-label={t('recenter')} onClick={() => zoom(0)}>
            <LocateFixed />
          </button>
        </div>
      </div>
      <p className="hint" id={label}>
        {t('pin')} {t('mapRead')}
      </p>
    </div>
  );
}

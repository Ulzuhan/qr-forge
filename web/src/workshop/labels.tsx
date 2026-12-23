import { createPortal, flushSync } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Printer,
  ChevronDown,
  ChevronRight,
  Download,
  FileArchive,
  Info,
  Layers,
  Layers2,
  Maximize2,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { Brand } from './brand';
import { Dialog, PageBar, icons, Enlarged } from './ui';
import { current as verify, problem } from './api';
import { type Key, type L, type Translate } from './i18n';
import { campaignName, themeFor, ref, batchRef, type Code, type Campaign } from './model';
import { useSheet } from './render';
import { output } from './files';
import {
  download,
  initial,
  marksAt,
  papers,
  suggested,
  savedMatrices,
  layout,
  cellsAt,
  type Settings,
  type Sheet,
  type SymbolSet,
} from './print';
export type Source = Campaign | 'selection' | 'batch';
type LabelProps = {
  active: boolean;
  owner: string;
  campaigns: Campaign[];
  f: L;
  source: Source;
  setSource: (s: Source) => void;
  codes: Code[];
  batch: number[];
  selection: number[];
  select: (a: number[]) => void;
};
function Choose({
  t,
  codes,
  initial,
  apply,
  close,
}: {
  t: Translate;
  codes: Code[];
  initial: number[];
  apply: (a: number[]) => void;
  close: () => void;
}) {
  const [ids, set] = useState(initial);
  const [q, find] = useState('');
  const list = codes.filter((c) =>
    (c.alias + ' ' + ref(c.id) + ' ' + (campaignName(c.campaign) || t('none')))
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  const all = list.length > 0 && list.every((c) => ids.includes(c.id));
  const flip = (id: number) => set(ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
  return (
    <Dialog
      title={t('selectCodes')}
      t={t}
      close={close}
      wide="choose-modal"
      footer={
        <>
          <span className="muted">{t('countSelected', ids.length)}</span>
          <button
            className="btn primary"
            data-action="selection"
            disabled={!ids.length}
            onClick={() => apply(ids)}
          >
            <Check />
            {t('apply')}
          </button>
        </>
      }
    >
      <div className="decorated">
        <Search />
        <input
          type="search"
          aria-label={t('search')}
          placeholder={t('search')}
          value={q}
          onChange={(e) => find(e.target.value)}
        />
      </div>
      <button
        className="text-button"
        disabled={!list.length}
        onClick={() =>
          set(
            all
              ? ids.filter((id) => !list.some((c) => c.id === id))
              : [...new Set([...ids, ...list.map((c) => c.id)])],
          )
        }
      >
        {t(all ? 'selectNone' : 'selectAll')}
      </button>
      <div className="choose-list">
        {!list.length && <p className="muted">{t('noResults')}</p>}
        {list.map((c) => {
          const Icon = icons[c.kind];
          return (
            <label key={c.id}>
              <input type="checkbox" checked={ids.includes(c.id)} onChange={() => flip(c.id)} />
              <Icon />
              <span>
                <b>{c.alias}</b>
                <small>
                  {campaignName(c.campaign) || t('none')} · {t(c.kind)}
                  {c.batch && ' · ' + batchRef(c.batch) + ' · ' + t('rowTitle', c.source!)}
                </small>
              </span>
              <code>{ref(c.id)}</code>
            </label>
          );
        })}
      </div>
    </Dialog>
  );
}
function Stepper({
  label,
  value,
  set,
  low,
  high,
  id,
  unit = '',
}: {
  label: string;
  value: number;
  set: (n: number) => void;
  low: number;
  high: number;
  id: string;
  unit?: string;
}) {
  const [raw, write] = useState<string | null>(null);
  const clamp = (num: number) =>
    Math.min(high, Math.max(low, Number.isFinite(num) ? Math.round(num) : value));
  const finish = () => {
    if (raw?.length) set(clamp(+raw));
    write(null);
  };
  return (
    <div className="stepper">
      <button
        className="icon-btn"
        disabled={value <= low}
        aria-label={'− ' + label}
        onClick={() => set(value - 1)}
      >
        <Minus />
      </button>
      <span>
        <input
          type="number"
          inputMode="numeric"
          name={id}
          min={low}
          max={high}
          value={raw ?? value}
          aria-label={label}
          onChange={(e) => {
            const s = e.target.value;
            write(s);
            if (s !== '' && Number.isInteger(+s) && +s >= low && +s <= high) set(+s);
          }}
          onFocus={(e) => e.target.select()}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        {unit}
      </span>
      <button
        className="icon-btn"
        disabled={value >= high}
        aria-label={'+ ' + label}
        onClick={() => set(value + 1)}
      >
        <Plus />
      </button>
    </div>
  );
}
export function SheetView({
  sheet,
  items,
  page,
  codes,
  t,
  onZoom,
}: {
  sheet: Sheet;
  items: SymbolSet;
  page: number;
  codes: Code[];
  t: Translate;
  onZoom?: (c: Code) => void;
}) {
  const { width, height, cellW, cellH, settings: s } = sheet;
  const cells = cellsAt(sheet, page);
  return (
    <div className="paper" style={{ aspectRatio: width + '/' + height }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={t('pageOf', page + 1, sheet.pages)}
        width="100%"
        height="100%"
      >
        <rect width={width} height={height} fill="#fff" />
        {cells.map((c) => {
          const item = items[c.number],
            id = ref(codes[c.number].id);
          return (
            <g key={c.slot}>
              <path
                d={item.path}
                fill="#101a2a"
                transform={`translate(${c.qx} ${c.qy}) scale(${s.size / item.size})`}
                shapeRendering="crispEdges"
              />
              {s.labels && (
                <text
                  x={c.center}
                  y={c.base}
                  fontSize="3.2"
                  fontFamily="Arial,sans-serif"
                  fontWeight="700"
                  fill="#101a2a"
                  textAnchor="middle"
                >
                  {id}
                </text>
              )}
            </g>
          );
        })}
        {marksAt(sheet, page).map(({ x, y }, i) => (
          <path
            key={i}
            d={`M${x - 1.65} ${y}h3.3m-1.65 -1.65v3.3`}
            fill="none"
            stroke="#75809a"
            strokeWidth=".16"
          />
        ))}
      </svg>
      {onZoom &&
        cells.map((c) => (
          <button
            key={c.slot}
            className="label-hit"
            aria-label={t('zoom') + ' · ' + ref(codes[c.number].id)}
            data-code={codes[c.number].id}
            onClick={() => onZoom(codes[c.number])}
            style={{
              top: (c.y / height) * 100 + '%',
              left: (c.x / width) * 100 + '%',
              width: (cellW / width) * 100 + '%',
              height: (cellH / height) * 100 + '%',
            }}
          />
        ))}
    </div>
  );
}
export function Labels({
  f,
  active,
  owner,
  campaigns,
  source,
  setSource,
  codes,
  batch,
  selection,
  select,
}: LabelProps) {
  const { t, num } = f;
  const [s, configure] = useState<Settings>(initial);
  const [modal, show] = useState<'choose' | 'sheet' | 'guide' | null>(null);
  const [preview, inspect] = useState<Code>();
  const [page, go] = useState(0);
  const [busy, wait] = useState<'pdf' | 'zip' | 'print' | null>(null);
  const [error, fail] = useState<Key>();
  const paper = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const chosen = useMemo(() => {
    if (source === 'selection' || source === 'batch') {
      const ordered = source === 'batch' ? batch : selection;
      const available = new Map(codes.map((code) => [code.id, code]));
      return ordered.map((id) => available.get(id)).filter((v): v is Code => !!v);
    }
    return codes.filter((c) => c.campaign === source);
  }, [source, codes, selection, batch]);
  const toDraw = useMemo(() => (active && chosen.length <= 1000 ? chosen : []), [active, chosen]);
  const { items, failed } = useSheet(toDraw);
  const unavailable: Key | undefined =
    chosen.length > 1000
      ? 'limitSheet'
      : failed
        ? 'unprintable'
        : !chosen.length
          ? 'emptySelection'
          : undefined;
  const counts = useMemo(() => {
    const map = new Map<Campaign, number>();
    for (const code of codes) map.set(code.campaign, (map.get(code.campaign) ?? 0) + 1);
    return map;
  }, [codes]);
  const needed = suggested(items);
  const tooSmall = s.size < needed;
  const maxCopies = Math.max(1, Math.min(20, Math.floor(1000 / Math.max(1, items.length))));
  const effectiveCopies = Math.min(s.copies, maxCopies);
  const sheet = layout({ ...s, copies: effectiveCopies }, chosen.length),
    total = sheet.pages,
    current = Math.max(0, Math.min(page, total - 1));
  const update = (values: Partial<Settings>) => {
    const next = { ...s, ...values };
    const first = layout(next, chosen.length).first;
    configure({ ...next, offset: first });
    go(0);
    fail(undefined);
  };
  useEffect(() => {
    go(0);
    fail(undefined);
  }, [source, selection, batch]);
  const close = () => show(null);
  const selected = (ids: number[]) => {
    select(ids);
    close();
  };
  const pageBar = <PageBar page={current} pages={total} set={go} t={t} />;
  const props = { sheet, items, page: current, codes: chosen, t };
  const jump = (el: HTMLDivElement | null) => {
    el?.scrollIntoView({ block: 'start' });
    el?.focus({ preventScroll: true });
  };
  async function write(type: 'pdf' | 'zip') {
    if (!items.length || busy || (type === 'pdf' && tooSmall)) return;
    wait(type);
    fail(undefined);
    try {
      await verify(owner, chosen);
      const bytes = await output(chosen, type === 'pdf' ? sheet : undefined);
      await verify(owner, chosen);
      if (type === 'pdf') download('QR-Forge-' + s.paper + '.pdf', bytes, 'application/pdf');
      else
        download(
          'QR-Forge-' +
            (source === 'batch'
              ? 'batch'
              : source === 'selection'
                ? 'selection'
                : 'campaign-' + (campaigns.indexOf(source) + 1)) +
            '.zip',
          bytes,
          'application/zip',
        );
    } catch (e) {
      fail(problem(e));
    } finally {
      wait(null);
    }
  }
  const disabled = !items.length || !!busy;
  const canPrint = active && !!items.length && !tooSmall;
  const [printing, displayJob] = useState(false);
  useEffect(() => {
    const after = () => displayJob(false);
    window.addEventListener('afterprint', after);
    return () => window.removeEventListener('afterprint', after);
  }, []);
  async function nativePrint() {
    if (!canPrint || busy) return;
    wait('print');
    fail(undefined);
    try {
      await verify(owner, chosen);
      flushSync(() => displayJob(true));
      window.print();
    } catch (e) {
      fail(problem(e));
    } finally {
      wait(null);
    }
  }
  return (
    <div className="print-layout" aria-busy={!!busy}>
      <div className="card controls-card" inert={!!busy} ref={panel} tabIndex={-1}>
        <div className="between">
          <h2>{t('source')}</h2>
          <button className="text-button" data-action="choose" onClick={() => show('choose')}>
            <SlidersHorizontal />
            {t('edit')}
          </button>
        </div>
        <label className="campaign-select source-select">
          {source === 'selection' ? (
            <Layers />
          ) : source === 'batch' ? (
            <Layers2 />
          ) : (
            <Brand group={themeFor(source)} size={24} />
          )}
          <select
            value={source}
            aria-label={t('source')}
            data-action="source"
            onChange={(e) => setSource(e.target.value as Source)}
          >
            {(selection.length > 0 || source === 'selection') && (
              <option value="selection">
                {t('selection')} · {selection.length} QR
              </option>
            )}
            {batch.length > 0 && (
              <option value="batch">
                {t('batch')} · {batch.length} QR
              </option>
            )}
            {campaigns.map((c) => (
              <option key={c} value={c}>
                {campaignName(c) || t('none')} · {counts.get(c)} QR
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <p className="hint print-intro">{t('plainLabels')}</p>
        {chosen.some((c) => c.inactive) && (
          <p role="status" className="notice">
            <TriangleAlert />
            {t('inactive')}
          </p>
        )}
        <hr />
        <h2>{t('settings')}</h2>
        <div className="print-form">
          <div className="setting paper-setting">
            <span>{t('paper')}</span>
            <div className="seg" role="group" aria-label={t('paper')}>
              {(['A4', 'Letter'] as const).map((k) => (
                <button
                  key={k}
                  data-paper={k}
                  aria-pressed={s.paper === k}
                  onClick={() => update({ paper: k })}
                >
                  {k === 'A4' ? k : t('letter')}
                </button>
              ))}
            </div>
          </div>
          <div className="size-field">
            <div className="setting">
              <label htmlFor="size">{t('size')}</label>
              <Stepper
                id="size"
                value={s.size}
                unit="mm"
                low={22}
                high={70}
                set={(size) => update({ size })}
                label={t('size')}
              />
            </div>
            <input
              type="range"
              id="size"
              min="22"
              max="70"
              value={s.size}
              onChange={(e) => update({ size: +e.target.value })}
              style={{ '--val': ((s.size - 22) * 100) / 48 + '%' } as React.CSSProperties}
            />
          </div>
          {tooSmall && (
            <p className="notice warning">
              <TriangleAlert />
              <span>
                {t('sizeProblem', needed)}{' '}
                <button className="link" onClick={() => update({ size: needed })}>
                  {t('fit', needed)}
                </button>
              </span>
            </p>
          )}
          <div className="setting">
            <span>{t('margin')}</span>
            <Stepper
              id="margin"
              label={t('margin')}
              low={4}
              high={25}
              value={s.margin}
              set={(margin) => update({ margin })}
              unit="mm"
            />
          </div>
          <div className="setting">
            <span>{t('copies')}</span>
            <Stepper
              id="copies"
              label={t('copies')}
              low={1}
              high={maxCopies}
              value={effectiveCopies}
              set={(copies) => update({ copies })}
            />
          </div>
          <div className="toggles">
            {(['marks', 'labels'] as const).map((k) => (
              <label className="setting sheet-switch" key={k}>
                <span>{t(k)}</span>
                <input
                  type="checkbox"
                  role="switch"
                  name={k}
                  checked={s[k]}
                  onChange={(e) => update({ [k]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <details className="extra-fields">
            <summary>
              <ChevronDown />
              {t('showExtras')}
            </summary>
            <div className="setting">
              <span>{t('offset')}</span>
              <Stepper
                id="offset"
                label={t('offset')}
                low={0}
                high={sheet.capacity - 1}
                value={sheet.first}
                set={(offset) => update({ offset })}
              />
            </div>
            <p className="hint with-icon">
              <ShieldCheck />
              {t('privacy')}
            </p>
            <p className="hint with-icon">
              <Info />
              {t('archiveHint')} {t('copiesHint')}
            </p>
          </details>
        </div>
        {error && (
          <p role="alert" className="error">
            {t(error)}
          </p>
        )}
        <div className="actions">
          <button className="btn" disabled={disabled} data-action="zip" onClick={() => write('zip')}>
            <FileArchive />
            {busy === 'zip' ? t('preparing') : t('zip')}
          </button>
          <button
            className="btn primary"
            disabled={disabled || tooSmall}
            data-action="pdf"
            onClick={() => write('pdf')}
          >
            <Download />
            {busy === 'pdf' ? t('preparing') : t('pdf')}
          </button>
        </div>
        <button className="link jump" onClick={() => jump(paper.current)}>
          {t('viewSheet')}
          <ArrowUp />
        </button>
      </div>
      <div className="card proof-card" ref={paper} tabIndex={-1}>
        <div className="between">
          <h2>{t('preview')}</h2>
          <div className="proof-format">
            {s.paper === 'A4' ? 'A4' : t('letter')} · {papers[s.paper].map((n) => num(n)).join(' × ')} mm
          </div>
        </div>
        <div className="sheet-stage" data-paper={s.paper}>
          <div className="paper-fit" aria-busy={!items.length && !unavailable}>
            {items.length ? (
              <SheetView {...props} onZoom={inspect} />
            ) : (
              <div
                className="paper-loading"
                style={{ aspectRatio: sheet.width + '/' + sheet.height }}
                role="status"
              >
                {t(unavailable ?? 'preparing')}
              </div>
            )}
          </div>
          <button
            className="icon-btn expand"
            disabled={!items.length}
            aria-label={t('zoomSheet')}
            onClick={() => show('sheet')}
          >
            <Maximize2 />
          </button>
        </div>
        <div className="proof-bottom">
          <span className="sheet-info">
            <b>{t('perSheet', sheet.capacity)}</b>
            <span>
              {sheet.cellW} × {sheet.cellH} mm
            </span>
          </span>
          {pageBar}
        </div>
        <div className="print-bottom">
          <button className="text-button muted proof-note" onClick={() => show('guide')}>
            <Info />
            {t('realSize')}
            <ChevronRight />
          </button>
          <button
            className="text-button print-now"
            data-action="native"
            title={t('printHelp')}
            disabled={!canPrint || !!busy}
            onClick={nativePrint}
          >
            <Printer />
            {t('printNow')}
          </button>
        </div>
        <button className="jump link" onClick={() => jump(panel.current)}>
          <ArrowDown />
          {t('settings')}
        </button>
      </div>
      {modal === 'choose' && (
        <Choose t={t} codes={codes} initial={chosen.map((c) => c.id)} apply={selected} close={close} />
      )}
      {modal === 'sheet' && items.length > 0 && (
        <Dialog title={t('preview')} t={t} close={close} wide="big-sheet" footer={pageBar}>
          <SheetView {...props} />
        </Dialog>
      )}
      {modal === 'guide' && <Guide t={t} close={close} />}
      {canPrint &&
        printing &&
        createPortal(
          <>
            <style media="print">{`@page{size: ${sheet.width}mm ${sheet.height}mm;margin:0}`}</style>
            {printing && (
              <div className="native-job" aria-hidden="true">
                {Array.from({ length: sheet.pages }, (_, page) => (
                  <div
                    className="native-page"
                    key={page}
                    style={{ width: sheet.width + 'mm', height: sheet.height + 'mm' }}
                  >
                    <SheetView {...props} page={page} />
                  </div>
                ))}
              </div>
            )}
          </>,
          document.body,
        )}
      {active &&
        !printing &&
        createPortal(<div className="print-reminder">{t('verifyBefore')}</div>, document.body)}
      {preview && (
        <Enlarged
          graphic={savedMatrices.get(preview)}
          t={t}
          payload={preview.payload}
          close={() => inspect(undefined)}
        />
      )}
    </div>
  );
}
export function Guide({ t, close }: { t: Translate; close: () => void }) {
  return (
    <Dialog title={t('guide')} close={close} t={t}>
      <ol className="guide">
        {(['guide1', 'guide2', 'guide3'] as const).map((k, i) => (
          <li key={k}>
            <span>{i + 1}</span>
            <p>{t(k)}</p>
          </li>
        ))}
      </ol>
      <p className="notice">
        <ShieldCheck />
        {t('privacy')}
      </p>
    </Dialog>
  );
}

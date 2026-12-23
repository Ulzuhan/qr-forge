import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Info,
  ScanLine,
  Download,
  Maximize2,
  RotateCcw,
  Printer,
  Check,
  FileImage,
  Layers2,
  SquareDashed,
  TriangleAlert,
  ChevronRight,
} from 'lucide-react';
import { type L, type Key } from './i18n';
import { freeID, saveChunk, problem, saveProblem } from './api';
import { usePreview } from './render';
import {
  defaults,
  encodeDraft,
  kinds,
  makeDraft,
  ref,
  initialDrafts,
  emptyValues,
  importKey,
  themeFor,
  type Draft,
  type Field,
  type Kind,
  type Campaign,
  type Code,
  type Graphic,
} from './model';
import { Action, fieldLabel, CampaignSelect, Dialog, EditorFields, Enlarged, icons, ScanDialog } from './ui';
import { QRImage, Ticket } from './art';
import { download, svgFor } from './print';
function png(qr: Graphic) {
  const canvas = document.createElement('canvas'),
    mult = Math.ceil(1200 / qr.size);
  canvas.width = canvas.height = mult * qr.size;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(mult, mult);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, qr.size, qr.size);
  ctx.fillStyle = '#101a2a';
  ctx.fill(new Path2D(qr.path));
  return new Promise<Uint8Array>((resolve, reject) =>
    canvas.toBlob((blob) =>
      blob
        ? blob.arrayBuffer().then((bytes) => resolve(new Uint8Array(bytes)), reject)
        : reject(new Error('PNG')),
    ),
  );
}
function Formats({
  f,
  payload,
  id,
  close,
  svg,
  exported,
  graphic,
}: {
  graphic: Graphic;
  f: L;
  payload: string;
  id: number;
  close: () => void;
  svg: () => string;
  exported: () => void;
}) {
  const { t } = f;
  const [error, fail] = useState(false);
  const [loading, busy] = useState(false);
  async function get(type: string) {
    busy(true);
    try {
      const name = ref(id);
      if (type === 'PNG') download(name + '.png', await png(graphic), 'image/png');
      else if (type === 'SVG') download(name + '.svg', svgFor(payload, graphic), 'image/svg+xml');
      else download(name + '-card.svg', svg(), 'image/svg+xml');
      exported();
      close();
    } catch {
      fail(true);
    } finally {
      busy(false);
    }
  }
  return (
    <Dialog t={t} close={close} title={t('downloadQR')}>
      <div className="format-list">
        {['SVG', 'PNG', 'card'].map((key) => (
          <button key={key} data-file={key} disabled={loading} onClick={() => get(key)}>
            {key === 'SVG' ? <SquareDashed /> : key === 'PNG' ? <FileImage /> : <Layers2 />}
            <b>{key === 'card' ? t('card') : t('plain')}</b>
            <span>{key === 'card' ? 'SVG' : key}</span>
            <Download />
          </button>
        ))}
      </div>
      <p className="hint">{t('styleHint')}</p>
      {error && (
        <p className="error" role="alert">
          {t('downloadFailed')}
        </p>
      )}
    </Dialog>
  );
}
export function Create({
  f,
  kind,
  select,
  campaign,
  setCampaign,
  codes,
  add,
  owner,
  sample,
  commit,
  campaigns,
}: {
  owner: string;
  sample: boolean;
  commit: (codes: Code[]) => void;
  campaigns: Campaign[];
  f: L;
  kind: Kind;
  select: (k: Kind) => void;
  campaign: Campaign;
  setCampaign: (c: Campaign) => void;
  codes: Code[];
  add: (c: Code) => void;
}) {
  const { t } = f;
  const [drafts, update] = useState(() => initialDrafts(sample));
  const draft = drafts[kind];
  const [keys, ids] = useState(() => Object.fromEntries(kinds.map((k) => [k, importKey()])));
  const [names, title] = useState<Partial<Record<Kind, string>>>({});
  const [saving, busy] = useState(false);
  const [error, fail] = useState<{ message: Key; minutes?: number }>();
  const [exported, mark] = useState(new Set<string>());
  const key = keys[kind];
  const stored = codes.find((c) => c.key === key);
  const id = stored?.id ?? freeID(key, new Set(codes.map((c) => c.id)));
  const alias = names[kind]?.trim() || ref(id);
  function resetIdentity() {
    fail(undefined);
    if (stored || exported.has(key)) {
      ids({ ...keys, [kind]: importKey() });
      title({ ...names, [kind]: undefined });
    }
  }
  const change = (d: Draft) => {
    resetIdentity();
    const next =
      (stored || exported.has(key)) && d.kind === 'event' && d.uid === draft.uid
        ? makeDraft('event', d.values)
        : d;
    update((all) => ({ ...all, [kind]: next }));
  };

  const { payload, errors } = encodeDraft(draft);
  const empty = !Object.entries(draft.values).some(([k, v]) => k !== 'zone' && k !== 'security' && v?.trim());
  const issues = Object.keys(errors) as Field[];
  const missing = issues.length > 0 && issues.every((k) => !draft.values[k]?.trim());
  const Glyph = icons[kind];
  const { pending, graphic, failed: previewFailed, retry } = usePreview(payload);
  const [modal, show] = useState<'scan' | 'zoom' | 'download' | 'info' | null>(null);
  const [more, toggle] = useState(false);
  const [plain, setPlain] = useState(false);
  const liveRef = useRef<HTMLDivElement>(null),
    form = useRef<HTMLDivElement>(null),
    ticket = useRef<HTMLDivElement>(null);
  const close = () => show(null);
  async function send(print: boolean) {
    if (saving || !payload || pending) return;
    if (stored) {
      if (print) add(stored);
      return;
    }
    const code: Code = { id, key, alias, kind, campaign, payload, revision: '' };
    busy(true);
    fail(undefined);
    try {
      const { results, retryAfter } = await saveChunk(owner, campaign, [code], true);
      const row = results[0];
      if (row.result !== 'saved') {
        fail({ message: saveProblem(row.result), minutes: Math.ceil(retryAfter / 60) });
        if (row.result === 'conflict') ids({ ...keys, [kind]: importKey() });
        return;
      }
      code.revision = row.revision!;
      commit([code]);
      if (print) add(code);
    } catch (e) {
      fail({ message: problem(e) });
    } finally {
      busy(false);
    }
  }
  function jump(dest: HTMLDivElement | null) {
    if (!dest) return;
    dest.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
    dest.focus({ preventScroll: true });
  }
  const extra = kinds.indexOf(kind) > 2;
  return (
    <div className={'workbench' + (sample ? '' : ' form-first')} aria-busy={saving}>
      <div className="card create-card" inert={saving}>
        <div className="picker">
          <div className="between">
            <h2>{t('types')}</h2>
            <button className="text-button muted" onClick={() => show('info')}>
              {t('static')}
              <Info />
            </button>
          </div>
          <div className={'type-grid ' + (more ? 'all-types' : '')} role="group" aria-label={t('types')}>
            {kinds.map((key, i) => {
              const Icon = icons[key];
              return (
                <button
                  key={key}
                  className={'choose-type ' + (i > 2 ? 'old-type' : '')}
                  data-kind={key}
                  aria-pressed={kind === key}
                  onClick={() => {
                    fail(undefined);
                    const saved = codes.find((c) => c.key === keys[key]);
                    if (saved) setCampaign(saved.campaign);
                    select(key);
                  }}
                >
                  <Icon />
                  {t(key)}
                  {kind === key && (
                    <span>
                      <Check />
                    </span>
                  )}
                </button>
              );
            })}
            <button
              className="choose-type more-types"
              title={t('showExtras')}
              aria-expanded={more}
              aria-pressed={!more && extra}
              onClick={() => toggle(!more)}
            >
              {!more && extra ? (
                (() => {
                  const Active = icons[kind];
                  return <Active />;
                })()
              ) : (
                <ChevronDown />
              )}
              {extra && !more ? t(kind) : t('more')}
            </button>
          </div>
        </div>
        <div className="edit-panel" ref={form} tabIndex={-1}>
          <div className="between">
            <h2>{t(`${kind}Head`)}</h2>
            <div className="sample-actions">
              <button
                className="text-button muted"
                disabled={empty && !names[kind]}
                onClick={() => {
                  change(makeDraft(kind, emptyValues(kind)));
                  title({ ...names, [kind]: undefined });
                }}
              >
                {t('clearDraft')}
              </button>
              <button
                className="text-button"
                title={t('example')}
                aria-label={t('example')}
                onClick={() => change(makeDraft(kind, { ...defaults[kind] }))}
              >
                <RotateCcw />
                {t('example')}
              </button>
            </div>
          </div>
          <EditorFields key={kind} draft={draft} set={(values) => change({ ...draft, values })} t={t} />
        </div>
        <div className="edit-foot">
          <label className="private-title field">
            <span>{t('qrName')}</span>
            <input
              name="privateTitle"
              autoComplete="off"
              maxLength={100}
              placeholder={ref(id)}
              value={names[kind] ?? ''}
              onChange={(e) => {
                resetIdentity();
                title({ ...names, [kind]: e.target.value });
              }}
            />
          </label>
          <div className="campaign-row">
            <span>{t('campaign')}</span>
            <CampaignSelect
              campaigns={campaigns}
              campaign={campaign}
              set={(c) => {
                if (c !== campaign) resetIdentity();
                setCampaign(c);
              }}
              t={t}
            />
          </div>
          {stored ? (
            <a className="text-button saved-link" href={'/?detail=' + encodeURIComponent(stored.key)}>
              <Check />
              {t('inLibrary')}
            </a>
          ) : (
            <button
              data-action="save-qr"
              className="btn primary"
              disabled={!payload || pending || saving}
              onClick={() => send(false)}
            >
              {t(saving ? 'busySave' : 'saveQR')}
            </button>
          )}
          <button className="btn jump" disabled={!payload} onClick={() => jump(liveRef.current)}>
            {t('seeQR')}
            {sample ? <ArrowUp /> : <ArrowDown />}
          </button>
        </div>
      </div>
      <div className="card preview-card" ref={liveRef} tabIndex={-1}>
        <div className="between">
          <h2>{t('preview')}</h2>
          <div className="seg" role="group" aria-label={t('qrArt')}>
            <button aria-pressed={!plain} onClick={() => setPlain(false)}>
              {t('card')}
            </button>
            <button aria-pressed={plain} onClick={() => setPlain(true)}>
              {t('plain')}
            </button>
          </div>
        </div>
        <div
          className={'stage ' + themeFor(campaign) + (plain ? ' simple' : '')}
          data-valid={!!payload}
          aria-busy={pending && !previewFailed}
        >
          {payload ? (
            <>
              <div className="ticket-host" ref={ticket} hidden={plain}>
                <Ticket
                  key={campaign}
                  graphic={graphic}
                  payload={payload}
                  campaign={campaign}
                  id={id}
                  label={t('qrPreview')}
                />
              </div>
              {plain && <QRImage graphic={graphic} payload={payload} title={t('qrPreview')} />}
              <button
                className="icon-btn expand"
                disabled={pending}
                aria-label={t('zoom')}
                title={t('zoom')}
                onClick={() => show('zoom')}
              >
                <Maximize2 />
              </button>
            </>
          ) : (
            <div className="invalid-stage" role="status">
              {empty || missing ? (
                <div className="draft-icon">
                  <Glyph />
                </div>
              ) : (
                <TriangleAlert />
              )}
              <b>{t(empty ? 'previewWaiting' : missing ? 'completeFields' : 'invalid')}</b>
              <p>
                {empty
                  ? t('previewHint')
                  : missing
                    ? issues.map((k) => fieldLabel(t, k)).join(' · ')
                    : t('invalidHint')}
              </p>
            </div>
          )}
        </div>
        <div className="test-line">
          {payload ? (
            <>
              <div>
                <span className="hint">{t('onScan')}</span>
                <Action kind={kind} t={t} />
              </div>
              <button
                className="text-button"
                onClick={() => show('scan')}
                disabled={pending}
                data-action="scan"
              >
                <ScanLine />
                {t('scan')}
              </button>
            </>
          ) : (
            <button className="text-button" onClick={() => jump(form.current)}>
              {t('editQR')}
              <ChevronRight />
            </button>
          )}
        </div>
        {error && (
          <p className="notice error" role="alert">
            {t(error.message, error.minutes ?? 1)}
          </p>
        )}
        <div className="actions">
          <button
            className="btn"
            data-action="download"
            disabled={!payload || pending}
            onClick={() => show('download')}
          >
            <Download />
            {t('download')}
          </button>
          <button
            className="btn primary"
            data-action="add"
            disabled={!payload || pending || saving}
            onClick={() => send(true)}
          >
            <Printer />
            {t(stored ? 'viewSheet' : 'addPrint')}
          </button>
        </div>
        {previewFailed && (
          <p role="alert">
            {t('verifyFailed')} <button type="button" className="link" onClick={retry}>{t('retry')}</button>
          </p>
        )}
        {payload && (
          <button className="link jump" onClick={() => jump(form.current)}>
            {sample ? <ArrowDown /> : <ArrowUp />}
            {t('editQR')}
          </button>
        )}
      </div>
      {modal === 'scan' && <ScanDialog f={f} graphic={graphic!} draft={draft} close={close} />}
      {modal === 'zoom' && <Enlarged graphic={graphic} t={t} payload={payload} close={close} />}
      {modal === 'download' && (
        <Formats
          exported={() => mark((prev) => new Set([...prev, key]))}
          graphic={graphic!}
          f={f}
          payload={payload}
          id={id}
          close={close}
          svg={() => new XMLSerializer().serializeToString(ticket.current!.querySelector('svg')!)}
        />
      )}
      {modal === 'info' && (
        <Dialog title={t('static')} close={close} t={t}>
          <p>{t('staticHint')}</p>
          <p>{t('styleHint')}</p>
          <p className="notice">
            <Info />
            {t('localAlert')}
          </p>
        </Dialog>
      )}
    </div>
  );
}

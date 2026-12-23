import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ContactRound,
  Eye,
  EyeOff,
  Globe2,
  Info,
  Link2,
  Mail,
  MapPin,
  TextAlignStart,
  Wifi,
  X,
  ShieldCheck,
  Download,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { Brand } from './brand';
import { QRImage } from './art';
import {
  campaignName,
  group,
  themeFor,
  encodeDraft,
  instant,
  type Graphic,
  tzOffset,
  zones,
  type Draft,
  type Kind,
  type Field,
  type Campaign,
  type Values,
} from './model';
import { download } from './print';
import type { L, Translate } from './i18n';
const AtlasMap = lazy(() => import('./map'));
export const icons = {
  dynamic: Link2,
  event: CalendarDays,
  contact: ContactRound,
  location: MapPin,
  url: Link2,
  wifi: Wifi,
  email: Mail,
  text: TextAlignStart,
};
export function Dialog({
  title,
  t,
  children,
  close,
  wide = '',
  footer,
}: {
  title: string;
  t: Translate;
  children: ReactNode;
  close: () => void;
  wide?: string;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    heading = useId();
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const elem = ref.current!,
      before = document.activeElement;
    const start = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const leave = () => closeRef.current();
    window.addEventListener('popstate', leave);
    elem.showModal();
    return () => {
      window.removeEventListener('popstate', leave);
      elem.close();
      document.body.style.overflow = start;
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className={'modal ' + wide}
      ref={ref}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
        }
      }}
    >
      <div className="modal-head">
        <h2 id={heading}>{title}</h2>
        <button className="icon-btn ghost" aria-label={t('close')} onClick={close}>
          <X />
        </button>
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-actions">{footer}</div>}
    </dialog>
  );
}
export function CampaignSelect({
  campaign,
  t,
  set,
  campaigns,
}: {
  campaign: Campaign;
  campaigns: Campaign[];
  t: Translate;
  set: (c: Campaign) => void;
}) {
  const [creating, show] = useState(false);
  const [name, change] = useState('');
  return (
    <>
      <label className="campaign-select">
        <Brand group={themeFor(campaign)} size={23} />
        <select
          aria-label={t('campaign')}
          value={campaign}
          onChange={(e) => {
            if (e.target.value === 'new') {
              change('');
              show(true);
            } else set(e.target.value as Campaign);
          }}
        >
          {Array.from(new Set([group(), ...campaigns, campaign])).map((c) => (
            <option key={c} value={c}>
              {campaignName(c) || t('none')}
            </option>
          ))}
          <option value="new">+ {t('newGroup')}</option>
        </select>
        <ChevronDown />
      </label>
      {creating && (
        <Dialog title={t('newGroup')} t={t} close={() => show(false)}>
          <form
            className="new-campaign"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) {
                set(group(name.trim()));
                show(false);
              }
            }}
          >
            <label className="field">
              {t('campaign')}
              <input
                value={name}
                onChange={(e) => change(e.target.value)}
                maxLength={200}
                required
                autoFocus
              />
            </label>
            <button className="btn primary" type="submit" disabled={!name.trim()}>
              {t('apply')}
            </button>
          </form>
        </Dialog>
      )}
    </>
  );
}
export function PageBar({
  page,
  pages,
  set,
  t,
}: {
  page: number;
  pages: number;
  set: (i: number) => void;
  t: Translate;
}) {
  return (
    <div className="pages">
      <button className="icon-btn" disabled={!page} aria-label={t('prev')} onClick={() => set(page - 1)}>
        <ArrowLeft />
      </button>
      <span aria-live="polite">{t('pageOf', page + 1, pages)}</span>
      <button
        className="icon-btn"
        disabled={page >= pages - 1}
        aria-label={t('next')}
        onClick={() => set(page + 1)}
      >
        <ArrowRight />
      </button>
    </div>
  );
}
export function fieldLabel(t: Translate, field: Field) {
  return t(
    field === 'email' ? 'emailField' : field === 'url' ? 'urlField' : field === 'text' ? 'textField' : field,
  );
}
function timezoneLabel(zone: string, raw: string) {
  const v = instant(raw, zone),
    offset = typeof v === 'number' ? tzOffset(v, zone) : '';
  return [zone.replaceAll('_', ' '), offset].filter(Boolean).join('  ·  ');
}
function More({ children, open, label }: { children: ReactNode; open: boolean; label: string }) {
  const elem = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (open && elem.current) elem.current.open = true;
  }, [open]);
  return (
    <details className="extra-fields" ref={elem}>
      <summary>
        <ChevronDown />
        {label}
      </summary>
      {children}
    </details>
  );
}
export function EditorFields({
  draft,
  set,
  t,
  compact = false,
}: {
  draft: Draft;
  set: (v: Values) => void;
  t: Translate;
  compact?: boolean;
}) {
  const { values: v, kind } = draft;
  const [revealed, reveal] = useState(false);
  const { errors } = encodeDraft(draft);
  const uid = useId();
  const update = (patch: Values) => set({ ...v, ...patch });
  const field = (f: Field, type = 'text', optional = false, placeholder = '') => {
    const value = v[f] ?? '',
      id = uid + f,
      issue = compact || value ? errors[f] : undefined;
    const attrs = {
      name: f,
      id,
      value,
      'aria-invalid': !!issue,
      'aria-describedby': issue ? id + '-error' : undefined,
      autoComplete: 'off',
      onChange: (e: { target: { value: string } }) =>
        update({ [f]: e.target.value, ...(f === 'lat' || f === 'lon' ? { place: '' } : {}) }),
    };
    return (
      <div className={'field f-' + f} key={f}>
        <label htmlFor={id}>
          {fieldLabel(t, f)}
          {optional && <small>{t('optional')}</small>}
        </label>
        {f === 'zone' ? (
          <div className="decorated">
            <Globe2 />
            <select {...attrs}>
              {![...zones].includes(value) && <option value={value}>{value || '—'}</option>}
              {zones.map((z) => (
                <option value={z} key={z}>
                  {timezoneLabel(z, v.start ?? '')}
                </option>
              ))}
            </select>
          </div>
        ) : f === 'security' ? (
          <select {...attrs}>
            {!['WPA', 'nopass'].includes(value) && (
              <option disabled value={value}>
                {value}
              </option>
            )}
            <option value="WPA">WPA / WPA2</option>
            <option value="nopass">{t('openNetwork')}</option>
          </select>
        ) : f === 'pass' ? (
          <div className="secret">
            <input
              {...attrs}
              type={revealed ? 'text' : 'password'}
              autoComplete="new-password"
              maxLength={100}
            />
            <button
              className="icon-btn ghost"
              type="button"
              aria-label={t(revealed ? 'hideKey' : 'showKey')}
              onClick={() => reveal(!revealed)}
            >
              {revealed ? <EyeOff /> : <Eye />}
            </button>
          </div>
        ) : type === 'area' ? (
          <textarea
            {...attrs}
            rows={f === 'text' ? 6 : f === 'address' ? 2 : 3}
            maxLength={1400}
            placeholder={placeholder}
          />
        ) : (
          <input
            {...attrs}
            type={type}
            maxLength={1400}
            inputMode={['lat', 'lon'].includes(f) ? 'decimal' : undefined}
            placeholder={placeholder}
            spellCheck={f === 'url' ? false : undefined}
          />
        )}
        {issue && (
          <small className="error" id={id + '-error'}>
            {t(issue)}
          </small>
        )}
      </div>
    );
  };
  const more = (children: ReactNode, open: boolean, label: string) => (
    <More open={open} label={label}>
      {children}
    </More>
  );
  return (
    <div className={'editor-fields ' + (compact ? 'compact' : '')} data-kind={kind}>
      {kind === 'event' && (
        <>
          {field('title')}
          <div className="field-pair times">
            {field('start', 'datetime-local')}
            {field('end', 'datetime-local')}
          </div>
          {field('zone')}
          {field('place', 'text', true)}
          {more(field('note', 'area', true), !!(v.note || errors.note), t('note'))}
        </>
      )}
      {kind === 'contact' && (
        <>
          <div className="field-pair">
            {field('name')}
            {field('surname', 'text', true)}
          </div>
          {field('org', 'text', true)}
          <div className="field-pair">
            {field('phone', 'tel', true)}
            {field('email', 'email', true)}
          </div>
          {field('address', 'area', true)}
        </>
      )}
      {kind === 'location' && (
        <>
          <Suspense fallback={<p>{t('preparing')}</p>}>
            <AtlasMap t={t} values={v} onChange={update} />
          </Suspense>
          {more(
            <div className="field-pair">
              {field('lat')}
              {field('lon')}
            </div>,
            !!(compact || errors.lat || errors.lon),
            t('coordinates') + ' · ' + (v.lat || '—') + ', ' + (v.lon || '—'),
          )}
        </>
      )}
      {kind === 'url' && field('url', 'url', false, 'https://example.org')}
      {kind === 'wifi' && (
        <>
          {field('ssid')}
          {field('security')}
          {v.security === 'WPA' && field('pass')}
          <p className="notice">
            <ShieldCheck />
            {t('wifiNotice')}
          </p>
        </>
      )}
      {kind === 'email' && (
        <>
          {field('email', 'email')}
          {field('subject', 'text', true)}
          {field('body', 'area', true)}
        </>
      )}
      {kind === 'text' && field('text', 'area')}
    </div>
  );
}
export function Action({ kind, t }: { kind: Kind; t: Translate }) {
  const Icon = icons[kind];
  return (
    <span className="action">
      <Icon />
      {t(`${kind}Action`)}
    </span>
  );
}
function LocalRead({ payload, t, graphic }: { graphic: Graphic; payload: string; t: Translate }) {
  const [status, report] = useState<'scanCheck' | 'scanMatch' | 'scanFail'>('scanCheck');
  useEffect(() => {
    let mounted = true;
    const run = async () => {
      const { default: decode } = await import('jsqr');
      if (!mounted) return;
      const q = graphic;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      let valid = false;
      for (const factor of [5, 7, 4]) {
        const d = q.size * factor;
        canvas.width = canvas.height = d;
        ctx.scale(factor, factor);
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, q.size, q.size);
        ctx.fillStyle = '#101a2a';
        ctx.fill(new Path2D(q.path));
        valid =
          decode(ctx.getImageData(0, 0, d, d).data, d, d, { inversionAttempts: 'dontInvert' })?.data ===
          payload;
        if (valid) break;
      }
      if (mounted) report(valid ? 'scanMatch' : 'scanFail');
    };
    run().catch(() => {
      if (mounted) report('scanFail');
    });
    return () => {
      mounted = false;
    };
  }, [payload, graphic]);
  return (
    <div role="status" className={'check-read ' + status}>
      <div className="scan-qr">
        <QRImage graphic={graphic} payload={payload} title={t('qrPreview')} />
      </div>
      <span>
        <b>
          {status === 'scanMatch' ? <Check /> : <Info />}
          {t('scanLocal')}
        </b>
        {t(status)}
      </span>
    </div>
  );
}
export function ScanDialog({
  draft,
  f,
  close,
  graphic,
}: {
  graphic: Graphic;
  draft: Draft;
  f: L;
  close: () => void;
}) {
  const { kind, values: v } = draft,
    { t } = f;
  const { payload, start, end } = encodeDraft(draft);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [local, swap] = useState(false),
    [raw, show] = useState(false);
  const target = local ? zone : v.zone || 'UTC';
  const value =
    kind === 'contact'
      ? [v.name, v.surname].filter(Boolean).join(' ')
      : kind === 'event'
        ? v.title
        : kind === 'location'
          ? v.place || t('customPin')
          : kind === 'email'
            ? v.email
            : kind === 'url'
              ? v.url
              : kind === 'wifi'
                ? v.ssid
                : v.text;
  const file = kind === 'event' ? 'ics' : kind === 'contact' ? 'vcf' : '';
  const hint =
    kind === 'contact'
      ? [v.org, v.phone, v.email, v.address]
      : kind === 'event'
        ? [v.place, v.note]
        : kind === 'location'
          ? [payload.slice(4).replace(',', ', ')]
          : kind === 'email'
            ? [v.subject, v.body]
            : kind === 'wifi'
              ? [v.security === 'nopass' ? t('openNetwork') : 'WPA / WPA2 · ••••••••']
              : [];
  return (
    <Dialog
      title={t('onScan')}
      t={t}
      close={close}
      footer={
        <>
          {file && (
            <button
              className="btn"
              onClick={() =>
                download(
                  'QR-Forge.' + file,
                  payload,
                  file === 'ics' ? 'text/calendar;charset=utf-8' : 'text/vcard;charset=utf-8',
                )
              }
            >
              <Download />
              {t('download')} .{file}
            </button>
          )}
          <button className="btn primary" onClick={close}>
            <Check />
            {t('done')}
          </button>
        </>
      }
    >
      <LocalRead graphic={graphic} payload={payload} t={t} />
      <div className="scan-result">
        <Action t={t} kind={kind} />
        <strong>{value}</strong>
        {start !== undefined && end !== undefined && (
          <div className="time-card">
            <span>
              {f.date(start, target)} – {f.date(end, target)}
            </span>
            <small>
              {target.replaceAll('_', ' ')} · {tzOffset(start, target)}
            </small>
            {zone !== v.zone && (
              <button className="link" onClick={() => swap(!local)}>
                <Globe2 />
                {t(local ? 'zoneTime' : 'myTime')}
              </button>
            )}
          </div>
        )}
        {hint.filter(Boolean).map((s, i) => (
          <p key={i}>{s}</p>
        ))}
      </div>
      <p className="hint with-icon">
        <Info />
        {t('scanConfirm')}
      </p>
      <details className="extra-fields" onToggle={(e) => show(e.currentTarget.open)}>
        <summary>
          <ChevronDown />
          {t('scanData')}
        </summary>
        {raw && <pre>{payload}</pre>}
      </details>
    </Dialog>
  );
}
export function Enlarged({
  t,
  payload,
  close,
  graphic,
}: {
  graphic?: Graphic;
  t: Translate;
  payload: string;
  close: () => void;
}) {
  return (
    <Dialog title={t('qrPreview')} t={t} close={close} wide="zoom-modal">
      <QRImage graphic={graphic} payload={payload} title={t('qrPreview')} />
    </Dialog>
  );
}

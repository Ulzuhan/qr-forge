import { useEffect, useRef, useState, useMemo, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CloudUpload,
  Download,
  FileArchive,
  FileSpreadsheet,
  Info,
  Pause,
  Pencil,
  Play,
  Printer,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  group,
  themeFor,
  campaignName,
  originOf,
  importKey,
  batchRef,
  makeDraft,
  kinds,
  ref,
  encodeDraft,
  keyOf,
  type Kind,
  type Code,
  type Campaign,
} from './model';
import {
  autoMap,
  columns,
  example,
  mapOK,
  mapRows,
  maxBytes,
  parse,
  validateRows,
  type Mapping,
  type Column,
  type CSV,
  type ParseError,
  type RecordRow,
  type RowResult,
} from './csv';
import { FileScene, QRImage } from './art';
import { Brand } from './brand';
import { prepareCode } from './render';
import { current, freeID, problem, saveChunk } from './api';
import type { Key } from './i18n';
import { output } from './files';
import { download, savedMatrices } from './print';
import { CampaignSelect, Dialog, EditorFields, fieldLabel, icons } from './ui';
import type { L, Translate } from './i18n';
type Source = { csv: CSV; name: string };
type Step = 'file' | 'columns' | 'review' | 'result';
const steps: Step[] = ['file', 'columns', 'review', 'result'];
type Status = RowResult['status'] | 'all';
const statusLabels = {
  ready: 'readyRows',
  skip: 'skipRows',
  saved: 'savedRows',
  problem: 'problemRows',
  all: 'all',
} as const;
function csvGuide(t: Translate) {
  return (
    <>
      <p>{t('csvGuide')}</p>
      <div className="format-table">
        {kinds.map((k) => (
          <div key={k}>
            <code>{k}</code>
            <span>
              {fieldLabel(t, keyOf[k])}
              {k === 'event'
                ? ' · start · end · zone'
                : k === 'location'
                  ? ' · lon'
                  : k === 'wifi'
                    ? ' · security · pass'
                    : ''}
            </span>
          </div>
        ))}
      </div>
      <p className="hint">{t('csvDates')}</p>
    </>
  );
}
function FilePicker({ t, load, guide }: { t: Translate; load: (source: Source) => void; guide: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<ParseError>();
  const [drag, hover] = useState(false);
  const token = useRef(0);
  function read(name: string, content: string) {
    const csv = parse(content);
    if (typeof csv === 'string') setError(csv);
    else load({ name, csv });
  }
  async function receive(item?: File) {
    if (!item) return;
    const id = ++token.current;
    if (item.size > maxBytes) {
      setError('sizeFile');
      return;
    }
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await item.arrayBuffer());
      if (id === token.current) read(item.name, text);
    } catch {
      if (id === token.current) setError('encodingFile');
    }
  }
  return (
    <div className="import-grid">
      <div className="card file-pane">
        <div
          className={'dropzone ' + (drag ? 'over' : '')}
          onDragOver={(e) => {
            e.preventDefault();
            hover(true);
          }}
          onDragLeave={() => hover(false)}
          onDrop={(e) => {
            e.preventDefault();
            hover(false);
            void receive(e.dataTransfer.files[0]);
          }}
        >
          <FileScene />
          <h2>{t('dropTitle')}</h2>
          <p className="muted">{t('dropHint')}</p>
          <input
            ref={file}
            type="file"
            accept=".csv,.tsv,text/csv,text/tab-separated-values"
            aria-label={t('pick')}
            hidden
            onChange={(e) => {
              void receive(e.currentTarget.files?.[0]);
              e.currentTarget.value = '';
            }}
          />
          <button className="btn primary" data-action="pick" onClick={() => file.current?.click()}>
            <Upload />
            {t('pick')}
          </button>
          {error && (
            <p role="alert" className="error">
              {t(error)}
            </p>
          )}
        </div>
        <div className="between file-links">
          <button
            className="text-button"
            data-action="template"
            onClick={() => download('qr-forge.csv', example(false), 'text/csv;charset=utf-8')}
          >
            <Download />
            {t('template')}
          </button>
          <button className="text-button muted" onClick={guide}>
            <Info />
            {t('formatHelp')}
          </button>
        </div>
      </div>
      <div className="import-aside">
        <div className="card sample-card">
          <div className="brand-pile">
            {(['prisma', 'oliva', 'nube'] as const).map((k) => (
              <Brand group={k} size={40} key={k} />
            ))}
          </div>
          <h2>{t('tryBatch')}</h2>
          <p>{t('batchHint')}</p>
          <div className="sample-list">
            {(['event', 'contact', 'location'] as const).map((k, i) => {
              const Icon = icons[k];
              return (
                <div key={k}>
                  <Icon />
                  <span>{['Prisma Live 2027', 'Inés Núñez', 'València'][i]}</span>
                  <small>{t(k)}</small>
                </div>
              );
            })}
          </div>
          <button
            className="btn"
            data-action="example"
            onClick={() => {
              token.current++;
              read('prisma-demo.csv', example());
            }}
          >
            {t('useExample')}
            <ArrowRight />
          </button>
        </div>
        <p className="hint with-icon">
          <ShieldCheck />
          {t('localCsv')}
        </p>
      </div>
    </div>
  );
}
function MappingForm({
  source,
  t,
  map,
  set,
  fallback,
  select,
  back,
  next,
  guide,
}: {
  source: Source;
  t: Translate;
  map: Mapping;
  set: (m: Mapping) => void;
  fallback: Kind;
  select: (k: Kind) => void;
  back: () => void;
  next: () => void;
  guide: () => void;
}) {
  const { headers, data } = source.csv;
  const extras = columns.slice(3);
  function field(k: Column) {
    const value = map[k] ?? -1;
    const used = Object.entries(map).some(([f, i]) => k !== f && i === value);
    return (
      <label key={k} className="map-field">
        <span>
          {t(k)}
          {(k === 'alias' || k === 'value') && <b> *</b>}
        </span>
        <ArrowRight />
        <select
          data-map={k}
          aria-invalid={used}
          value={value}
          onChange={(e) => {
            const next = { ...map };
            if (e.target.value === '-1') delete next[k];
            else next[k] = Number(e.target.value);
            set(next);
          }}
        >
          <option value={-1}>{t(k === 'type' ? 'selectType' : 'unmapped')}</option>
          {headers.map((name, i) => (
            <option key={i} value={i}>
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <div className="card map-card">
      <div className="between wrap">
        <h2>{t('mapHead')}</h2>
        <div className="filename">
          <FileSpreadsheet />
          <span>{source.name}</span>
          <b>{t('rows', data.length)}</b>
        </div>
      </div>
      <p className="muted">{t('mapHint')}</p>
      <div className="map-form">
        <div className="map-field heading">
          <span>{t('field')}</span>
          <span />
          <span>{t('csvColumn')}</span>
        </div>
        {columns.slice(0, 3).map(field)}
        {map.type === undefined && (
          <label className="map-field">
            <span>{t('types')}</span>
            <ArrowRight />
            <select data-action="fallback" value={fallback} onChange={(e) => select(e.target.value as Kind)}>
              {kinds.map((k) => (
                <option value={k} key={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </label>
        )}
        <details className="extra-fields">
          <summary>
            <ChevronDown />
            {t('extra')} · {extras.filter((k) => map[k] !== undefined).length}
          </summary>
          {extras.map(field)}
        </details>
      </div>
      {!mapOK(map) && (
        <p className="error" role="alert">
          {t('mappingBad')}
        </p>
      )}
      <div className="panel-foot">
        <button className="btn" onClick={back}>
          <ArrowLeft />
          {t('back')}
        </button>
        <button className="text-button muted" onClick={guide}>
          <Info />
          {t('formatHelp')}
        </button>
        <button className="btn primary" data-action="map" disabled={!mapOK(map)} onClick={next}>
          {t('checkRows', data.length)}
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}
function reason(row: RowResult, t: Translate) {
  if (!row.issue) return '';
  const prefix =
    row.field && !['duplicate', 'exists', 'unknownType', 'badAlias'].includes(row.issue)
      ? fieldLabel(t, row.field) + ' · '
      : '';
  return prefix + t(row.issue, row.duplicateOf ?? '');
}
function EditRow({
  rows,
  codes,
  edit,
  close,
  save,
  t,
}: {
  rows: RecordRow[];
  codes: Code[];
  edit: number;
  close: () => void;
  save: (r: RecordRow) => void;
  t: Translate;
}) {
  const [row, change] = useState(() => {
    const original = rows.find((r) => r.idx === edit)!;
    return { ...original, rejected: undefined as RecordRow['rejected'] };
  });
  const values = row.draft.values;
  const checked = validateRows(
    rows.map((r) => (r.idx === edit ? { ...row, skip: false } : r)),
    codes,
  ).find((r) => r.idx === edit)!;
  const { payload } = encodeDraft(row.draft);
  const aliasError = checked.issue && ['duplicate', 'badAlias', 'exists'].includes(checked.issue);
  const validateType = (kind: Kind) => {
    const main = values[keyOf[row.draft.kind]];
    change({
      ...row,
      unknown: undefined,
      draft: makeDraft(kind, {
        [keyOf[kind]]: main,
        ...(kind === 'wifi' ? { security: 'nopass' } : kind === 'event' ? { zone: 'Europe/Madrid' } : {}),
      }),
    });
  };
  return (
    <Dialog
      title={t('editRow', edit)}
      t={t}
      close={close}
      wide="row-editor"
      footer={
        <>
          <button
            className="text-button muted"
            data-action="omit"
            onClick={() => {
              save({ ...rows.find((r) => r.idx === edit)!, skip: !row.skip });
            }}
          >
            {row.skip ? <RotateCcw /> : <X />}
            {t(row.skip ? 'restoreRow' : 'skipRow')}
          </button>
          <button
            className="btn primary"
            data-action="save-row"
            disabled={!!checked.issue}
            onClick={() => save({ ...row, alias: row.alias.trim(), skip: false })}
          >
            <Check />
            {t('save')}
          </button>
        </>
      }
    >
      <div className="field-pair">
        <label className="field">
          <span>{t('alias')}</span>
          <input
            name="alias"
            maxLength={60}
            autoComplete="off"
            value={row.alias}
            aria-invalid={!!aliasError}
            onChange={(e) => change({ ...row, alias: e.target.value })}
          />
          {aliasError && <small className="error">{reason(checked, t)}</small>}
        </label>
        <label className="field">
          <span>{t('type')}</span>
          <select
            value={row.unknown !== undefined ? '' : row.draft.kind}
            aria-invalid={row.unknown !== undefined}
            onChange={(e) => validateType(e.target.value as Kind)}
          >
            {row.unknown !== undefined && (
              <option disabled value="">
                {row.unknown || '—'}
              </option>
            )}
            {kinds.map((k) => (
              <option value={k} key={k}>
                {t(k)}
              </option>
            ))}
          </select>
          {row.unknown !== undefined && <small className="error">{t('unknownType')}</small>}
        </label>
      </div>
      {row.unknown === undefined && (
        <EditorFields
          compact
          key={row.draft.kind}
          t={t}
          draft={row.draft}
          set={(v) => change({ ...row, draft: { ...row.draft, values: v } })}
        />
      )}
      {payload && row.unknown === undefined && (
        <div className="mini-code">
          <QRImage title={t('qrPreview')} payload={payload} />
          <span>
            <CheckCircle2 />
            {t('ready')}
          </span>
        </div>
      )}
    </Dialog>
  );
}
function ReviewTable({
  t,
  list,
  inspect,
  savedOnly = false,
}: {
  t: Translate;
  list: RowResult[];
  inspect: (r: RowResult) => void;
  savedOnly?: boolean;
}) {
  const [page, set] = useState(0);
  const limit = 10,
    pages = Math.ceil(list.length / limit),
    p = Math.max(0, Math.min(page, pages - 1));
  return (
    <div className="review-table">
      <div className="review-header">
        <span>{t('row')}</span>
        <span>{t('alias')}</span>
        <span>{t('type')}</span>
        <span>{t(savedOnly ? 'labelId' : 'status')}</span>
        <span />
      </div>
      {list.slice(p * limit, (p + 1) * limit).map((r) => {
        const Icon = r.unknown === undefined ? icons[r.draft.kind] : CircleAlert;
        return (
          <button
            className={'review-row ' + r.status}
            key={r.idx}
            data-row={r.idx}
            data-status={r.status}
            onClick={() => inspect(r)}
          >
            <span className="idx">
              <span className="sr">{t('row')} </span>
              {r.idx}
            </span>
            <strong>{r.alias || '—'}</strong>
            <span className="row-type">
              <Icon />
              {r.unknown !== undefined ? '—' : t(r.draft.kind)}
            </span>
            <span className="row-status">
              {r.status === 'problem' ? (
                <>
                  <TriangleAlert />
                  {reason(r, t)}
                </>
              ) : r.status === 'skip' ? (
                <>
                  <X />
                  {t('rowSkip')}
                </>
              ) : r.saved ? (
                <>
                  <Check />
                  {ref(r.saved)}
                </>
              ) : (
                <>
                  <CheckCircle2 />
                  {t('rowReady')}
                </>
              )}
            </span>
            <span className="row-open">
              {r.saved ? <ChevronRight /> : <Pencil />}
              <span className="sr">{r.saved ? t('open') : t('editRow', r.idx)}</span>
            </span>
          </button>
        );
      })}
      {!list.length && <p className="no-rows muted">{t('emptyRows')}</p>}
      {pages > 1 && (
        <div className="pages">
          <button className="icon-btn" aria-label={t('prev')} disabled={!p} onClick={() => set(p - 1)}>
            <ArrowLeft />
          </button>
          <span>
            {p + 1} / {pages}
          </span>
          <button
            className="icon-btn"
            aria-label={t('next')}
            disabled={p + 1 >= pages}
            onClick={() => set(p + 1)}
          >
            <ArrowRight />
          </button>
        </div>
      )}
    </div>
  );
}

type BatchProps = {
  owner: string;
  campaigns: Campaign[];
  f: L;
  codes: Code[];
  commit: (c: Code[]) => void;
  print: (ids: number[]) => void;
  sync: (ids: number[]) => void;
  active: boolean;
  sample: boolean;
};
export function Batch({ f, codes, commit, print, sync, active, sample, owner, campaigns }: BatchProps) {
  const { t } = f;
  const [step, to] = useState<Step>(sample ? 'review' : 'file'),
    [source, read] = useState<Source | undefined>(() =>
      sample ? { csv: parse(example()) as CSV, name: 'prisma-demo.csv' } : undefined,
    );
  const [campaign, dest] = useState<Campaign>(group());
  const [map, setMap] = useState<Mapping>(() => (source ? autoMap(source.csv.headers) : {}));
  const [fallback, select] = useState<Kind>('url');
  const [rows, setRows] = useState<RecordRow[]>(() => (source ? mapRows(source.csv, map) : []));
  const [filter, filterBy] = useState<Status>('all');
  const [phase, run] = useState<'idle' | 'busy' | 'paused'>('idle'),
    [edit, editRow] = useState(0),
    [view, show] = useState<RowResult>();
  const [guide, help] = useState(false),
    [failed, fail] = useState<Key>(),
    [busy, pack] = useState(false);
  const heading = useRef<HTMLDivElement>(null);
  const list = useMemo(() => validateRows(rows, codes), [rows, codes]);
  const results = list.filter((r) => r.status === 'saved');
  const ids = results.map((r) => r.saved!);
  const pending = list.filter((r) => r.status === 'ready');
  const problems = list.filter((r) => r.status === 'problem');
  const skipped = list.filter((r) => r.status === 'skip');
  const total = results.length + pending.length;
  const batchNumber = codes.find((c) => c.id === results[0]?.saved)?.batch;
  function go(s: Step) {
    to(s);
    run('idle');
    filterBy('all');
    requestAnimationFrame(() => {
      heading.current?.scrollIntoView({ block: 'start' });
      heading.current?.focus({ preventScroll: true });
    });
  }
  const [warning, warn] = useState<{ key: Key; minutes?: number }>();
  const pause = useRef(false);
  const sending = useRef(false);
  const savedKey = ids.join(',');
  useEffect(() => {
    if (savedKey) sync(savedKey.split(',').map(Number));
  }, [savedKey, sync]);
  useEffect(() => {
    if (!active) pause.current = true;
    return () => {
      pause.current = true;
    };
  }, [active]);
  useEffect(() => {
    if (phase === 'idle') return;
    function alertPending(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', alertPending);
    return () => window.removeEventListener('beforeunload', alertPending);
  }, [phase]);
  function load(s: Source) {
    read(s);
    setMap(autoMap(s.csv.headers));
    select('url');
    setRows([]);
    go('columns');
  }
  const inspect = (row: RowResult) => (row.saved ? show(row) : editRow(row.idx));
  async function start() {
    if (sending.current || !pending.length) return;
    pause.current = false;
    sending.current = true;
    warn(undefined);
    run('busy');
    heading.current?.scrollIntoView({ block: 'start' });
    heading.current?.focus({ preventScroll: true });
    const allocated = new Set(codes.map((c) => c.id));
    let rejected = false;
    try {
      // A pause takes effect between atomic chunks. A lost response leaves
      // exactly the same IDs available for the explicit Resume action.
      for (let offset = 0; offset < pending.length; offset += 8) {
        if (pause.current) {
          run('paused');
          return;
        }
        const block = pending.slice(offset, offset + 8);
        const proposed = block.map((row): Code => ({
          id: freeID(row.key, allocated),
          key: row.key,
          revision: '',
          alias: row.alias,
          campaign,
          kind: row.draft.kind,
          payload: row.payload,
          ...originOf(row.key),
        }));
        const reply = await saveChunk(owner, campaign, proposed);
        const saved: Code[] = [];
        const changes = new Map<number, Partial<RecordRow>>();
        let stopped: 'rate' | 'quota' | undefined;
        reply.results.forEach((response, i) => {
          const row = block[i],
            code = proposed[i];
          switch (response.result) {
            case 'saved':
              saved.push({ ...code, revision: response.revision! });
              changes.set(row.idx, { saved: code.id });
              break;
            case 'quota':
            case 'rate':
              stopped = response.result;
              break;
            default:
              rejected = true;
              changes.set(row.idx, {
                rejected:
                  response.result === 'exists'
                    ? 'exists'
                    : response.result === 'invalid'
                      ? 'invalidRow'
                      : 'conflictRow',
              });
          }
        });
        if (saved.length) commit(saved);
        setRows((prev) => prev.map((r) => (changes.has(r.idx) ? { ...r, ...changes.get(r.idx) } : r)));
        if (stopped) {
          warn({ key: stopped, minutes: Math.max(1, Math.ceil(reply.retryAfter / 60)) });
          run('paused');
          return;
        }
      }
      go(rejected ? 'review' : 'result');
      if (rejected) filterBy('problem');
    } catch (error) {
      warn({ key: problem(error) });
      run('paused');
    } finally {
      sending.current = false;
    }
  }
  const save = (row: RecordRow) => {
    const previous = rows.find((r) => r.idx === row.idx)!;
    if (previous.rejected === 'conflictRow' && !row.skip)
      row = { ...row, key: importKey(originOf(previous.key).batch, row.idx) };
    setRows(rows.map((r) => (r.idx === row.idx ? row : r)));
    editRow(0);
  };
  async function getZip() {
    pack(true);
    fail(undefined);
    try {
      const selected = ids.map((id) => codes.find((c) => c.id === id)!);
      await current(owner, selected);
      for (const c of selected) await prepareCode(c);
      const bytes = await output(selected);
      await current(owner, selected);
      download('qr-batch.zip', bytes, 'application/zip');
    } catch (e) {
      fail(problem(e));
    } finally {
      pack(false);
    }
  }
  let panel: ReactNode;
  if (step === 'columns' && source)
    panel = (
      <MappingForm
        source={source}
        t={t}
        map={map}
        set={setMap}
        fallback={fallback}
        select={select}
        back={() => go('file')}
        next={() => {
          setRows(mapRows(source.csv, map, fallback));
          go('review');
        }}
        guide={() => help(true)}
      />
    );
  else if (step === 'review' && phase !== 'idle')
    panel = (
      <div className="card progress-card">
        <span className="result-icon">{phase === 'paused' ? <Pause /> : <CloudUpload />}</span>
        <h2 aria-live="polite">{t(phase === 'paused' ? 'interrupted' : 'progress')}</h2>
        <progress value={results.length} max={total || 1} aria-label={t('progress')} />
        <strong>
          {results.length} / {total}
        </strong>
        {phase === 'paused' ? (
          <>
            {warning && (
              <p className="error" role="alert">
                {t(warning.key, warning.minutes ?? 1)}
              </p>
            )}
            <p className="muted">{t('resumeHint', results.length, total)}</p>
            <button className="btn primary" data-action="resume" onClick={start}>
              <Play />
              {t('resume')}
            </button>
            {!!results.length && (
              <button className="text-button" onClick={() => go('result')}>
                {t('reviewSaved')}
              </button>
            )}
            <button className="text-button" onClick={() => go('review')}>
              {t('review')}
            </button>
          </>
        ) : (
          <button
            className="btn"
            data-action="pause"
            onClick={() => {
              pause.current = true;
            }}
          >
            <Pause />
            {t('pause')}
          </button>
        )}
      </div>
    );
  else if (step === 'review') {
    const counts = {
      all: list.length,
      ready: pending.length,
      problem: problems.length,
      skip: skipped.length,
      saved: results.length,
    };
    panel = (
      <div className="card review-card">
        <div className="between wrap">
          <h2>{t('reviewTitle')}</h2>
          {results.length ? (
            <span className="result-campaign">
              <Brand group={themeFor(campaign)} size={22} />
              {campaignName(campaign) || t('none')}
            </span>
          ) : (
            <CampaignSelect campaigns={campaigns} t={t} campaign={campaign} set={dest} />
          )}
        </div>
        <div className="batch-filters" role="group" aria-label={t('status')}>
          {(['all', 'ready', 'problem', 'skip', 'saved'] as const).map((k) =>
            counts[k] || filter === k || ['all', 'ready', 'problem'].includes(k) ? (
              <button key={k} data-filter={k} aria-pressed={filter === k} onClick={() => filterBy(k)}>
                {t(statusLabels[k])}
                <b>{counts[k]}</b>
              </button>
            ) : null,
          )}
        </div>
        <ReviewTable
          t={t}
          key={filter}
          list={list.filter((r) => filter === 'all' || r.status === filter)}
          inspect={inspect}
        />
        {problems.length > 0 && (
          <p className="hint with-icon">
            <Info />
            {t('reviewHint')}
          </p>
        )}
        <div className="panel-foot">
          <button className="btn" onClick={() => go(results.length ? 'result' : 'columns')}>
            <ArrowLeft />
            {t(results.length ? 'result' : 'columns')}
          </button>
          <button className="btn primary" disabled={!pending.length} data-action="import" onClick={start}>
            {t('createN', pending.length)}
            <ArrowRight />
          </button>
        </div>
      </div>
    );
  } else if (step === 'result')
    panel = (
      <div className="card result-card">
        <div className="result-head">
          <span className="result-icon success">
            <Check />
          </span>
          <div>
            <h2>
              {t('success', results.length)}{' '}
              {batchNumber && <small className="batch-id">{batchRef(batchNumber)}</small>}
            </h2>
            <p className="muted">{t('successHint', campaignName(campaign) || t('none'))}</p>
          </div>
        </div>
        <div className="result-actions">
          <button className="btn primary" data-action="print-batch" onClick={() => print(ids)}>
            <Printer />
            {t('printBatch')}
          </button>
          <button className="btn" data-action="zip-batch" disabled={busy} onClick={getZip}>
            <FileArchive />
            {t(busy ? 'preparing' : 'zip')}
          </button>
        </div>
        {failed && (
          <p className="error" role="alert">
            {t(failed)}
          </p>
        )}
        <ReviewTable t={t} list={results} inspect={inspect} savedOnly />
        <div className="panel-foot">
          <button
            className="text-button muted"
            data-action="new"
            onClick={() => {
              setRows([]);
              read(undefined);
              go('file');
            }}
          >
            <RotateCcw />
            {t('another')}
          </button>
          {results.length < rows.length && (
            <button
              className="btn"
              data-action="pending"
              onClick={() => {
                go('review');
                filterBy(problems.length ? 'problem' : skipped.length ? 'skip' : 'ready');
              }}
            >
              {t('reviewPending', rows.length - results.length)}
              <ArrowRight />
            </button>
          )}
        </div>
      </div>
    );
  else panel = <FilePicker t={t} load={load} guide={() => help(true)} />;
  return (
    <div className="batch-shell" tabIndex={-1} ref={heading}>
      <ol className="steps">
        {steps.map((s, i) => (
          <li
            key={s}
            aria-current={step === s ? 'step' : undefined}
            className={steps.indexOf(step) > i ? 'passed' : ''}
          >
            <span>{steps.indexOf(step) > i ? <Check /> : i + 1}</span>
            {t(s)}
          </li>
        ))}
      </ol>
      {panel}
      {guide && (
        <Dialog title={t('formatHelp')} t={t} close={() => help(false)}>
          {csvGuide(t)}
        </Dialog>
      )}
      {edit > 0 && (
        <EditRow t={t} rows={rows} codes={codes} edit={edit} close={() => editRow(0)} save={save} />
      )}
      {view && (
        <Dialog title={ref(view.saved!)} t={t} close={() => show(undefined)} wide="zoom-modal">
          <p className="hint">
            {t('rowTitle', view.idx)} · {view.alias} · {t(view.draft.kind)}
          </p>
          <QRImage
            graphic={savedMatrices.get(codes.find((c) => c.id === view.saved)!)}
            payload={view.payload}
            title={t('qrPreview')}
          />
        </Dialog>
      )}
    </div>
  );
}

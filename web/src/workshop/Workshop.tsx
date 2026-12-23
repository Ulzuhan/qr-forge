import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CircleHelp, FileSpreadsheet, Printer, QrCode, ShieldCheck } from 'lucide-react';
import { useNavigation } from '../suite/ToolHeader';
import { folderOptions } from '../lib/api';
import { Brand, ScanPlate } from './brand';
import { Create } from './create';
import { Batch } from './batch';
import { Labels, Guide, type Source } from './labels';
import { fmt, type L, type Key } from './i18n';
import { group, campaignName, themeFor, isKind, type Campaign, type Code, type Kind } from './model';
import { loadCodes, problem } from './api';
import { readSelection } from './handoff';
import './style.css';

const screens = ['create', 'import', 'print'] as const;
const glyphs = { create: QrCode, import: FileSpreadsheet, print: Printer };
type Screen = (typeof screens)[number];
function route() {
  const q = new URLSearchParams(location.search);
  const kind = q.get('type');
  return {
    screen: screens.find((s) => s === q.get('tab')) || 'create',
    kind: isKind(kind) ? kind : ('event' as Kind),
    sample: q.get('example') === 'sample',
    batch: q.get('example') === 'batch',
  };
}
export default function Workshop({ owner, base }: { owner: string; base: string }) {
  const { lang } = useNavigation();
  const f = useMemo(() => fmt(lang), [lang]);
  const [snapshot, loaded] = useState<Code[]>();
  const [failure, fail] = useState<Key>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    document.title = f.t('studio') + ' — QR-Forge';
  }, [f]);
  useEffect(() => {
    const ac = new AbortController();
    loadCodes(base, owner, ac.signal)
      .then((data) => {
        if (!ac.signal.aborted) loaded(data);
      })
      .catch((error) => {
        if (!ac.signal.aborted) fail(problem(error));
      });
    const check = async () => {
      if (document.hidden) return;
      try {
        const current = await folderOptions('', ac.signal);
        if (!ac.signal.aborted && current.owner !== owner) fail('accountChanged');
      } catch (error) {
        if (!ac.signal.aborted && problem(error) === 'accountChanged') fail('accountChanged');
      }
    };
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      ac.abort();
      window.removeEventListener('pageshow', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [owner, base, attempt]);
  if (failure || !snapshot)
    return (
      <div className="qwf">
        <div className="studio-loading">
          <p role="status">{f.t(failure ?? 'load')}</p>
          {failure && (
            <a href="/" className="btn">
              <ArrowLeft />
              {f.t('library')}
            </a>
          )}
          {failure === 'connection' && (
            <button
              className="btn primary"
              onClick={() => {
                fail(undefined);
                retry((n) => n + 1);
              }}
            >
              {f.t('retry')}
            </button>
          )}
        </div>
      </div>
    );
  return <Workbench owner={owner} f={f} initial={snapshot} />;
}

function Workbench({ owner, f, initial }: { owner: string; f: L; initial: Code[] }) {
  const { t } = f;
  const [start] = useState(route);
  const [codes, setCodes] = useState(initial);
  const counts = useMemo(() => {
    const map = new Map<Campaign, number>();
    for (const c of codes) map.set(c.campaign, (map.get(c.campaign) ?? 0) + 1);
    return map;
  }, [codes]);
  const campaigns = useMemo(
    () => [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!),
    [counts],
  );
  const [picked] = useState(() => {
    const refs = readSelection(owner);
    if (!refs) return;
    const lookup = new Map(initial.map((c) => [c.key, c]));
    const ids: number[] = [];
    for (const r of refs) {
      const c = lookup.get(r.id);
      if (!c || c.revision !== r.v) return [];
      ids.push(c.id);
    }
    return ids;
  });
  const [tab, switchTab] = useState<Screen>(start.screen);
  const [kind, select] = useState<Kind>(start.kind);
  const [campaign, design] = useState<Campaign>(group());
  const [source, changeSource] = useState<Source>(picked ? 'selection' : (campaigns[0] ?? group()));
  const [selection, selectCodes] = useState<number[]>(picked ?? []);
  const [batch, batchCodes] = useState<number[]>([]);
  const [usedPrint, mount] = useState(start.screen === 'print');
  const [guide, show] = useState(false);
  const [covered, cover] = useState(false);
  useEffect(() => {
    const menu = (event: Event) => {
      if (event.target instanceof HTMLDetailsElement && event.target.classList.contains('kn-switch')) {
        cover(event.target.open);
      } else if (event.target instanceof HTMLElement && event.target.id === 'kc-app-switcher') {
        cover((event as ToggleEvent).newState === 'open');
      }
    };
    document.addEventListener('toggle', menu, true);
    return () => document.removeEventListener('toggle', menu, true);
  }, []);
  const heading = useRef<HTMLHeadingElement>(null);
  const top = useCallback(() => {
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  }, []);
  function open(s: Screen) {
    if (s === 'print') mount(true);
    if (tab !== s) {
      const u = new URL(location.href);
      u.searchParams.set('tab', s);
      u.searchParams.delete('example');
      if (s === 'create') u.searchParams.set('type', kind);
      else u.searchParams.delete('type');
      history.pushState(history.state, '', u);
    }
    switchTab(s);
    top();
  }
  useEffect(() => {
    function back() {
      const { screen, kind } = route();
      if (screen === 'create') select(kind);
      if (screen === 'print') mount(true);
      switchTab(screen);
      show(false);
      top();
    }
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [top]);
  const commit = useCallback((saved: Code[]) => {
    setCodes((prev) => {
      const next = new Map(prev.map((c) => [c.key, c]));
      for (const code of saved) next.set(code.key, code);
      return [...next.values()];
    });
  }, []);
  function add(code: Code) {
    selectCodes((old) => Array.from(new Set([...old, code.id])));
    changeSource('selection');
    open('print');
  }
  return (
    <div className="qwf" inert={covered}>
      <a href="#qr-studio" className="skip">
        {t('skip')}
      </a>
      <div className="surface">
        <div className="layout">
          <aside className="side">
            <div className="rail">
              <div className="rail-block">
                <div className="eyebrow">{t('studio')}</div>
                <nav aria-label={t('studio')}>
                  {screens.map((s) => {
                    const Icon = glyphs[s];
                    return (
                      <button
                        key={s}
                        data-tab={s}
                        aria-current={s === tab ? 'page' : undefined}
                        onClick={() => open(s)}
                      >
                        <Icon />
                        <span className="wide">{t(s)}</span>
                        <span className="short">{t(`${s}Short`)}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
              {!!campaigns.length && (
                <div className="rail-block rail-campaigns">
                  <div className="eyebrow">{t('campaigns')}</div>
                  {campaigns.slice(0, 7).map((c) => (
                    <button
                      key={c}
                      data-campaign={c}
                      className={tab === 'print' && source === c ? 'chosen' : ''}
                      title={t('printTitle') + ' · ' + (campaignName(c) || t('none'))}
                      onClick={() => {
                        changeSource(c);
                        open('print');
                      }}
                    >
                      <Brand group={themeFor(c)} size={23} />
                      <span>{campaignName(c) || t('none')}</span>
                      <small>{counts.get(c)}</small>
                    </button>
                  ))}
                </div>
              )}
              <div className="rail-bottom">
                <ScanPlate />
                <button onClick={() => show(true)}>
                  <CircleHelp />
                  {t('guide')}
                </button>
              </div>
            </div>
          </aside>
          <div id="qr-studio" className={'studio-main tab-' + tab}>
            <div className="title-row">
              <h1 tabIndex={-1} ref={heading}>
                {t(`${tab}Title`)}
              </h1>
              <a href="/" className="return-link">
                <ArrowLeft />
                {t('library')}
              </a>
            </div>
            <section hidden={tab !== 'create'}>
              <Create
                f={f}
                owner={owner}
                sample={start.sample}
                kind={kind}
                select={(k) => {
                  select(k);
                  const next = new URL(location.href);
                  next.searchParams.set('type', k);
                  history.replaceState(history.state, '', next);
                }}
                campaigns={campaigns}
                campaign={campaign}
                setCampaign={design}
                codes={codes}
                commit={commit}
                add={add}
              />
            </section>
            <section hidden={tab !== 'import'}>
              <Batch
                f={f}
                owner={owner}
                campaigns={campaigns}
                codes={codes}
                active={tab === 'import'}
                commit={commit}
                sample={start.batch}
                print={(ids) => {
                  batchCodes(ids);
                  changeSource('batch');
                  open('print');
                }}
                sync={batchCodes}
              />
            </section>
            {usedPrint && (
              <section hidden={tab !== 'print'}>
                {source === 'selection' && !selection.length && picked && !picked.length && (
                  <p role="alert" className="notice">
                    {t('outdated')}
                  </p>
                )}
                {!codes.length ? (
                  <div className="card empty-codes">
                    <ScanPlate />
                    <h2>{t('noCodes')}</h2>
                    <p>{t('noCodesHint')}</p>
                    <div className="actions">
                      <button className="btn primary" onClick={() => open('create')}>
                        <QrCode />
                        {t('create')}
                      </button>
                      <button className="btn" onClick={() => open('import')}>
                        <FileSpreadsheet />
                        {t('import')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <Labels
                    active={tab === 'print'}
                    f={f}
                    owner={owner}
                    source={source}
                    campaigns={campaigns}
                    setSource={changeSource}
                    codes={codes}
                    selection={selection}
                    batch={batch}
                    select={(ids) => {
                      selectCodes(ids);
                      changeSource('selection');
                    }}
                  />
                )}
              </section>
            )}
            <footer className="mini-footer">
              <span>
                <ShieldCheck />
                {t('localNotice')}
              </span>
              <button onClick={() => show(true)}>
                <CircleHelp />
                {t('guide')}
              </button>
            </footer>
          </div>
        </div>
      </div>
      {guide && <Guide t={t} close={() => show(false)} />}
    </div>
  );
}

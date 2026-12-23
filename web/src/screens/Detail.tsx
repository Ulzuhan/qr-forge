import { structured } from "../lib/structured";
import { LinkRoute, useShortLink } from "../components/LinkRoute";
import { ReportLink } from "../components/ReportLink";
import { useText, errorKey, type Key } from "../lib/i18n";
import { lazy, Suspense, useEffect, useState } from "react";
import { CopyField } from "../components/CopyField";
import { DeleteDialog } from "../components/DeleteDialog";
import { useSaved, SavedTile, DesignLink } from "../studio/Saved";
import { DownloadButtons } from "../components/DownloadButtons";
import { StatusPill, TypePill } from "../components/QrCard";
import { QrTile } from "../components/QrTile";
import { ScanChart } from "../components/ScanChart";
import { fillSeries } from "../lib/series";
import { editarQr, verEstadisticas, type Estadisticas, type Qr } from "../lib/api";
import {
  countryName,
  describeUserAgent,
  flagEmoji,
  formatDate,
  formatDateTime,
  formatDay,
  formatNumber,
  isExpired,
  parseEmailPayload,
  parseWifiPayload,
  timeAgo,
} from "../lib/format";
import { shortUrl } from "../lib/url";
import Link from "../navigation";
import { useNavigation } from "../navigation";
import { Button, ButtonLink } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { Skeleton } from "../ui/Skeleton";
import { flash, useToast } from "../ui/Toast";
import {
  IconArrowLeft,
  IconChart,
  IconChevron,
  IconShield,
  IconClock,
  IconEdit,
  IconExternal,
  IconEye,
  IconEyeOff,
  IconGlobe,
  IconLink,
  IconPower,
  IconRefresh,
  IconTrash,
} from "../ui/icons";

export function Detail({ id, baseUrl }: { id: string; baseUrl: string }) {
  const { t, lang } = useText();
  const [data, setData] = useState<Estadisticas | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showAllScans, setShowAllScans] = useState(false);
  const router = useNavigation();

  useEffect(() => {
    let current = true;
    verEstadisticas(id).then(
      (data) => {
        if (current) setData(data);
      },
      (e) => {
        if (current) setError(errorKey(e));
      },
    );
    return () => {
      current = false;
    };
  }, [id]);

  const link = useShortLink(data?.qr.type === "dynamic" ? data.qr.destinationUrl :
    data?.qr.staticKind === "url" ? data.qr.staticPayload : null);
  if (error) return <LoadError message={error} />;
  if (!data) return <DetailSkeleton />;

  const { qr, total, daily, countries, recent } = data;
  const isStatic = qr.type === "static";
  const value = isStatic ? (qr.staticPayload ?? "") : shortUrl(baseUrl, qr.id);
  const expired = isExpired(qr.expiresAt);
  const initialRows = 10;
  const visibleScans = showAllScans ? recent : recent.slice(0, initialRows);
  const windowScans = daily.reduce((n, d) => n + d.count, 0);
  const series = fillSeries(daily, data.dailySince, data.dailyDays);

  return (
    <div className="container-x workspace">
      <header className="animate-rise">
        <Link href="/" className="link-quiet inline-flex items-center gap-1.5 text-sm">
          <IconArrowLeft size={15} /> {t("back")}
        </Link>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <TypePill qr={qr} />
          <StatusPill qr={qr} />
          <span className="font-mono text-xs text-text-3">{qr.id}</span>
        </div>
        <h1 className="mt-3 wrap-anywhere text-[2rem] leading-[1.05] sm:text-[2.6rem]">{qr.title}</h1>
        {qr.description && <p className="mt-3 max-w-2xl text-text-2">{qr.description}</p>}
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-text-3">
          <Meta
            label={t("created")}
            value={formatDate(qr.createdAt, lang)}
            title={formatDateTime(qr.createdAt, lang)}
          />
          {qr.updatedAt !== qr.createdAt && (
            <Meta
              label={t("updated")}
              value={timeAgo(qr.updatedAt, Date.now(), lang, t("now"))}
              title={formatDateTime(qr.updatedAt, lang)}
            />
          )}
          {qr.expiresAt && (
            <Meta label={t(expired ? "expired" : "expires")} value={formatDateTime(qr.expiresAt, lang)} />
          )}
          {qr.campaign && <Meta label={t("campaign")} value={qr.campaign} />}
        </dl>
      </header>

      {!isStatic && expired && (
        <Notice tone="warn" className="mt-5">
          {t("expireNote")}
        </Notice>
      )}
      <div className="detail-layout">
        <aside className="space-y-4">
<DetailsArt qr={qr} value={value} isStatic={isStatic} expired={expired}/>
          {!isStatic && !expired && (
            <StatusToggle qr={qr} onChange={(next) => setData({ ...data, qr: next })} />
          )}
          <div className="flex justify-center">
            <Button variant="ghost" size="sm" className="hover:!text-danger" onClick={() => setDeleting(true)}>
              <IconTrash size={15} /> {t("deleteCode")}
            </Button>
          </div>
        </aside>
        <div className="space-y-5 min-w-0">
          {isStatic ? <StaticContent qr={qr} linked={!!link} /> : <Destination qr={qr} linked={!!link} />}
          {link && <LinkRoute link={link} dynamic={!isStatic} />}
          {isStatic ? (
            <Notice tone="plain">{t(link ? "linkPrint" : "staticLock")}</Notice>
          ) : (
            <>
              <div className="detail-metrics">
                <div className="stat">
                  <span className="stat-label">{t("total")}</span>
                  <span className="stat-value">{formatNumber(total, lang)}</span>
                  <span className="stat-note">{t("retained")}</span>
                </div>
                <div className="stat">
                  <span className="stat-label">{t("period", data.dailyDays)}</span>
                  <span className="stat-value">{formatNumber(windowScans, lang)}</span>
                  <span className="stat-note">
                    {t(
                      "perDay",
                      (windowScans / data.dailyDays).toLocaleString(lang, { maximumFractionDigits: 1 }),
                    )}
                  </span>
                </div>
                <div className="stat">
                  <span className="stat-label">{t("countries")}</span>
                  <span className="stat-value">{formatNumber(data.countryCount ?? countries.length, lang)}</span>
                  <span className="stat-note">
                    {countries[0] && countryName(countries[0].country, lang, t("unknown"))}
                  </span>
                </div>
                <div className="stat">
                  <span className="stat-label">{t("bestDay")}</span>
                  {(() => {
                    const best = series.reduce(
                      (b, d) => (d.count > b.count ? d : b),
                      series[0] ?? { day: "", count: 0 },
                    );
                    return best && best.count > 0 ? (
                      <>
                        <span className="stat-value">{formatNumber(best.count, lang)}</span>
                        <span className="stat-note">{formatDay(best.day, lang)}</span>
                      </>
                    ) : (
                      <>
                        <span className="stat-value">—</span>
                        <span className="stat-note">{t("noScans")}</span>
                      </>
                    );
                  })()}
                </div>
              </div>

              <section className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">
                    <IconChart size={18} /> {t("daily")}
                  </h2>
                  <span className="font-mono text-xs text-text-3">
                    {series[0]
                      ? `${formatDay(series[0].day, lang)} – ${formatDay(series[series.length - 1].day, lang)}`
                      : ""}{" "}
                    · UTC
                  </span>
                </div>
                <div className="panel-body">
                  {total === 0 ? <EmptyScans /> : <ScanChart series={series} />}
                </div>
                <div className="report-path">
                  <ReportLink id={qr.id} />
                </div>
                <details className="scan-info">
                  <summary>
                    <IconShield size={16} />
                    <span>{t("scanHelp")}</span>
                    <IconChevron size={16} />
                  </summary>
                  <p>{t("scanCountInfo")}</p>
                  <p>{t("scanLimit")}</p>
                  <p>{t("scanInfo")}</p>
                </details>
              </section>

              <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
                <section className="panel">
                  <div className="panel-head">
                    <h2 className="panel-title">
                      <IconGlobe size={18} /> {data.countryCount > countries.length ? t("leadingCountries", countries.length) : t("countries")}
                    </h2>
                  </div>
                  <div className="panel-body">
                    {countries.length === 0 ? (
                      <p className="text-sm text-text-3">{t("noCountry")}</p>
                    ) : (
                      <ul className="space-y-3">
                        {countries.map((c) => {
                          const pct = total ? (c.count / total) * 100 : 0;
                          return (
                            <li key={c.country} className="text-sm">
                              <div className="flex items-center justify-between gap-3">
                                <span className="flex min-w-0 items-center gap-2">
                                  <span aria-hidden>{flagEmoji(c.country)}</span>
                                  <span className="truncate">{countryName(c.country, lang, t("unknown"))}</span>
                                  <span className="font-mono text-xs text-text-3">{c.country}</span>
                                </span>
                                <span className="tabular-nums text-text-2">
                                  {formatNumber(c.count, lang)}{" "}
                                  <span className="text-text-3">· {pct.toFixed(0)}%</span>
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg-3">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-ember to-ember-2"
                                  style={{ width: `${Math.max(2, pct)}%` }}
                                />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <h2 className="panel-title">
                      <IconClock size={18} /> {t("recent")}
                    </h2>
                    <span className="text-xs text-text-3">{recent.length}</span>
                  </div>
                  <div className="panel-body pt-2">
                    {recent.length === 0 ? (
                      <p className="pt-3 text-sm text-text-3">{t("noScans")}</p>
                    ) : (
                      <ol id="recent-scans">
                        {visibleScans.map((s) => (
                          <li key={s.id} className="scan-row">
                            <span className="text-lg leading-none" aria-hidden>
                              {flagEmoji(s.country)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate">
                                {describeUserAgent(s.userAgent, t("device"), t("bot"))}
                              </span>
                              <span className="block text-xs text-text-3">
                                {countryName(s.country, lang, t("unknown"))}
                              </span>
                            </span>
                            <time
                              dateTime={s.scannedAt}
                              title={formatDateTime(s.scannedAt, lang)}
                              className="text-xs text-text-3"
                            >
                              {timeAgo(s.scannedAt, Date.now(), lang, t("now"))}
                            </time>
                          </li>
                        ))}
                      </ol>
                    )}
                    {recent.length > initialRows && (
                      <Button
                        variant="ghost"
                        block
                        aria-expanded={showAllScans}
                        aria-controls="recent-scans"
                        onClick={() => setShowAllScans(!showAllScans)}
                      >
                        {showAllScans ? t("fewerScans") : t("moreScans", recent.length - initialRows)}
                        <IconChevron size={16} className={showAllScans ? "rotate-180" : ""} />
                      </Button>
                    )}
                  </div>
                </section>
              </div>

            </>
          )}
        </div>
      </div>

      <DeleteDialog
        qr={qr}
        open={deleting}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          flash({ tone: "ok", title: t("deleted") });
          router.push("/");
        }}
      />
    </div>
  );
}

function Meta({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="flex flex-wrap gap-1.5 wrap-anywhere" title={title}>
      <dt>{label}</dt>
      <dd className="text-text-2">{value}</dd>
    </div>
  );
}

function Destination({ qr, linked }: { qr: Qr; linked: boolean }) {
  const { t } = useText();
  const url = qr.destinationUrl ?? "";
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">
          <IconLink size={18} /> {t("current")}
        </h2>
      </div>
      <div className="panel-body">
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 basis-56 wrap-anywhere font-mono text-sm leading-relaxed">{url}</p>
          <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
            {t(linked ? "linkVisit" : "open")} <IconExternal size={14} />
          </a>
        </div>
        <p className="hint">{t("unchanged")}</p>
      </div>
    </section>
  );
}

const Summary = lazy(() => import("../workshop/Summary"));

function StaticContent({ qr, linked }: { qr: Qr; linked: boolean }) {
  const { t } = useText();
  const [reveal, setReveal] = useState(false);
  const payload = qr.staticPayload ?? "";
  const wifi = qr.staticKind === "wifi" ? parseWifiPayload(payload) : null;
  const mail = qr.staticKind === "email" ? parseEmailPayload(payload) : null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">
          <IconLink size={18} /> {t("encoded")}
        </h2>
      </div>
      <div className="panel-body">
        {wifi ? (
          <dl className="kv">
            <dt>{t("network")}</dt>
            <dd className="font-medium">{wifi.ssid}</dd>
            <dt>{t("security")}</dt>
            <dd>
              {wifi.security === "nopass" ? t("openNetwork") : wifi.security === "WPA" ? "WPA / WPA2" : "WEP"}
            </dd>
            {wifi.security !== "nopass" && (
              <>
                <dt>{t("password")}</dt>
                <dd className="flex items-center gap-2">
                  <span className="font-mono">
                    {reveal ? wifi.password : "•".repeat(Math.min(12, Math.max(6, wifi.password.length)))}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm"
                    onClick={() => setReveal((v) => !v)}
                    aria-label={t(reveal ? "hidePass" : "showPass")}
                  >
                    {reveal ? <IconEyeOff size={15} /> : <IconEye size={15} />}
                  </button>
                </dd>
              </>
            )}
            <dt>{t("hidden")}</dt>
            <dd>{t(wifi.hidden ? "yes" : "no")}</dd>
          </dl>
        ) : mail ? (
          <dl className="kv">
            <dt>{t("to")}</dt>
            <dd className="font-medium">{mail.to}</dd>
            {mail.subject && (
              <>
                <dt>{t("subject")}</dt>
                <dd>{mail.subject}</dd>
              </>
            )}
            {mail.body && (
              <>
                <dt>{t("message")}</dt>
                <dd className="whitespace-pre-wrap text-text-2">{mail.body}</dd>
              </>
            )}
          </dl>
        ) : structured(qr.staticKind) ? (
          <Suspense fallback={<div className="skeleton h-24" />}>
            <Summary kind={qr.staticKind} raw={payload} />
          </Suspense>
        ) : qr.staticKind === "url" ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 break-all font-mono text-sm leading-relaxed">{payload}</p>
            <a href={payload} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
              {t(linked ? "linkVisit" : "open")} <IconExternal size={14} />
            </a>
          </div>
        ) : (
          <p className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed">{payload}</p>
        )}
        {wifi && (reveal || wifi.security === "nopass") && (
          <div className="mt-3">
            <CopyField value={payload} label={t("encoded")} />
          </div>
        )}
      </div>
    </section>
  );
}

function StatusToggle({ qr, onChange }: { qr: Qr; onChange: (next: Qr) => void }) {
  const { t } = useText();
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const toast = useToast();
  const toggle = async () => {
    setBusy(true);
    try {
      const { revision } = await editarQr(qr, { isActive: !qr.isActive });
      onChange({ ...qr, isActive: !qr.isActive, revision });
      toast({
        tone: "ok",
        title: t(qr.isActive ? "off" : "on"),
      });
    } catch (err) {
      if (errorKey(err) === "conflict") setStale(true);
      else toast({ tone: "danger", title: t(errorKey(err)) });
    } finally {
      setBusy(false);
    }
  };
  if (stale) {
    return (
      <Notice tone="danger">
        {t("conflict")} <a className="underline" href={"/" + qr.id}>{t("latest")}</a>
      </Notice>
    );
  }
  return (
    <div className="redirect-state panel flex items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={`grid size-9 flex-none place-items-center rounded-xl ${qr.isActive ? "bg-ok/12 text-ok" : "bg-bg-3 text-text-3"}`}
          aria-hidden
        >
          <IconPower size={18} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium">{t(qr.isActive ? "on" : "off")}</p>
          <p className="text-xs text-text-3">
            {qr.isActive ? "HTTP 302" : "HTTP 410"}
          </p>
        </div>
      </div>
      <Button size="sm" variant={qr.isActive ? "danger" : "primary"} loading={busy} onClick={toggle}>
        {t(qr.isActive ? "disable" : "enable")}
      </Button>
    </div>
  );
}

function EmptyScans() {
  const { t } = useText();
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <div className="flex h-10 items-end gap-1" aria-hidden>
        {[3, 6, 4, 8, 5, 9, 7].map((h, i) => (
          <span key={i} className="w-2 rounded-sm bg-line-2" style={{ height: `${h * 10}%` }} />
        ))}
      </div>
      <p className="text-sm font-medium">{t("noScans")}</p>
    </div>
  );
}

export function LoadError({ message }: { message: Key }) {
  const { t } = useText();
  return (
    <div className="container-x flex flex-1 flex-col items-center justify-center py-20 text-center">
      <div className="panel max-w-md p-8 animate-rise">
        <h1 className="text-2xl">{t("loadError")}</h1>
        <p className="mt-2 text-sm text-text-2">{t(message)}</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => window.location.reload()}>
            <IconRefresh size={16} /> {t("retry")}
          </Button>
          <ButtonLink href="/" variant="ghost">
            {t("back")}
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  const { t } = useText();
  return (
    <div className="container-x workspace" aria-busy="true" aria-label={t("loading")}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-5 h-6 w-40" />
      <Skeleton className="mt-3 h-10 w-80 max-w-full" />
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <Skeleton className="aspect-[4/5] w-full rounded-3xl" />
        <div className="space-y-6">
          <Skeleton className="h-28 rounded-3xl" />
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}

function DetailsArt({qr,value,isStatic,expired}:{qr:Qr;value:string;isStatic:boolean;expired:boolean}){
 const {t}=useText()
 const saved=useSaved(qr,value,true)
 return (          <div className="panel overflow-hidden">
            <div className="drafting preview-paper">
              <SavedTile saved={saved} label={t("qrFor",qr.title)}><QrTile value={value} label={t("qrFor", qr.title)} /></SavedTile>
            </div>
            <div className="panel-body">
              {!isStatic && (
                <>
                  <p className="label">{t("printed")}</p>
                  <CopyField value={value} label={t("short")} />
                </>
              )}
              {isStatic && qr.staticKind !== "wifi" && <CopyField value={value} label={t("encoded")} />}
              <DesignLink id={qr.id}/>
              <DownloadButtons saved={saved} value={value} filename={"qr-" + qr.id} className="mt-2" />
              <ButtonLink href={"/" + qr.id + "/edit" + (expired && !isStatic ? "#expiry" : "")} variant="primary" block className="mt-3">
                <IconEdit size={16} />
                {t(isStatic ? "edit" : expired ? "changeExpiry" : "change")}
              </ButtonLink>
              <ButtonLink variant="ghost" block className="mt-2" href={"/?detail="+encodeURIComponent(qr.id)+"&duplicate"}>
                {t("copyDesign")}
              </ButtonLink>
            </div>
          </div>
)
}
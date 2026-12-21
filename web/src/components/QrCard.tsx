import type { Qr, QrConCuenta } from "../lib/api";
import { formatNumber, isExpired, parseWifiPayload, parseEmailPayload, formatDate } from "../lib/format";
import { useText } from "../lib/i18n";
import { shortUrl } from "../lib/url";
import { Button, ButtonLink } from "../ui/Button";
import { Pill } from "../ui/Pill";
import { IconBolt, IconBox, IconEdit, IconTrash, IconScan, IconChart, IconEye } from "../ui/icons";
import { CopyButton } from "./CopyField";
import { useSaved, SavedTile, DesignLink } from "../studio/Saved";
import { DownloadButtons } from "./DownloadButtons";
import { QrArt } from "./QrArt";

export function TypePill({ qr }: { qr: Qr }) {
  const { t } = useText();
  return qr.type === "dynamic" ? (
    <Pill tone="ember">
      <IconBolt />
      {t("dynamic")}
    </Pill>
  ) : (
    <Pill tone="cyan">
      <IconBox />
      {t("static")}
      {qr.staticKind && " · " + t(qr.staticKind)}
    </Pill>
  );
}
export function StatusPill({ qr }: { qr: Qr }) {
  const { t } = useText();
  if (qr.type === "static") return null;
  if (!qr.isActive)
    return (
      <Pill tone="muted" dot>
        {t("disabled")}
      </Pill>
    );
  if (isExpired(qr.expiresAt))
    return (
      <Pill tone="warn" dot>
        {t("expired")}
      </Pill>
    );
  return (
    <Pill tone="ok" dot>
      {t("live")}
    </Pill>
  );
}
export function targetOf(qr: Qr) {
  if (qr.type === "dynamic") return qr.destinationUrl ?? "";
  const raw = qr.staticPayload ?? "";
  if (qr.staticKind === "wifi") return parseWifiPayload(raw)?.ssid ?? "";
  if (qr.staticKind === "email") return parseEmailPayload(raw)?.to ?? "";
  return raw;
}
export function printedValue(qr: Qr, base: string) {
  return qr.type === "dynamic" ? shortUrl(base, qr.id) : (qr.staticPayload ?? "");
}

export function Preview({ qr, baseUrl }: { qr: Qr; baseUrl: string }) {
  const { t } = useText();
  const value = printedValue(qr, baseUrl);
  const saved=useSaved(qr,value);
  const dynamic = qr.type === "dynamic";
  return (
    <div className="code-preview">
      <div className="preview-paper drafting">
        <div className="paper">
          <SavedTile saved={saved} label={t("qrFor",qr.title)}><QrArt value={value} label={t("qrFor", qr.title)} /></SavedTile>
        </div>
      </div>
      <div className="preview-data">
        <div className="flex items-center flex-wrap gap-2">
          <TypePill qr={qr} />
          <StatusPill qr={qr} />
        </div>
        <h2>{qr.title}</h2>
        <p className="hint">{t(dynamic ? "destination" : "fixed")}</p>
        <p className="font-mono text-sm line-clamp-3">{targetOf(qr)}</p>
        <p className="hint">{t(dynamic ? "unchanged" : "staticLock")}</p>
        <DesignLink id={qr.id}/>
              <DownloadButtons saved={saved} value={value} filename={"qr-" + qr.id} className="mt-5" />
        <ButtonLink variant="primary" block className="mt-2" href={"/" + qr.id + "/edit"}>
          <IconEdit size={16} />
          {t(dynamic ? "change" : "edit")}
        </ButtonLink>
        <ButtonLink block variant="ghost" href={"/" + qr.id}>
          {dynamic ? <IconChart size={16} /> : <IconEye size={16} />}
          {t(dynamic ? "stats" : "details")}
        </ButtonLink>
      </div>
    </div>
  );
}

export function QrCard({
  qr,
  baseUrl,
  onDelete,
  selected,
  mobile,
  onSelect,
}: {
  qr: QrConCuenta;
  baseUrl: string;
  onDelete: (qr: QrConCuenta) => void;
  selected: boolean;
  mobile: boolean;
  onSelect: () => void;
}) {
  const { lang, t } = useText();
  const dynamic = qr.type === "dynamic";
  const value = printedValue(qr, baseUrl);
  const saved=useSaved(qr,value);
  return (
    <article className="code-item" data-active={selected}>
      <div className="code-row">
        <button
          className="pick"
          type="button"
          aria-pressed={mobile ? undefined : selected}
          aria-expanded={mobile ? selected : undefined}
          title={t("previewFor", qr.title)}
          onClick={onSelect}
        >
          <span className="sr-only">{t("preview")} </span>
          <span className="mini-paper" aria-hidden="true">
            <SavedTile saved={saved} label={t("qrFor",qr.title)}><QrArt value={value} label={t("qrFor", qr.title)} /></SavedTile>
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <TypePill qr={qr} />
              <StatusPill qr={qr} />
            </span>
            <strong className="block truncate">{qr.title}</strong>
            <span className="block truncate font-mono text-xs text-text-2">{targetOf(qr)}</span>
          </span>
        </button>
        <a className="scan-link" href={"/" + qr.id}>
          <span>
            {dynamic ? (
              <>
                <IconScan size={15} />
                {formatNumber(qr.scanCount, lang)} {t(qr.scanCount === 1 ? "scan" : "scans")}
              </>
            ) : (
              t("none")
            )}
          </span>
          <time dateTime={qr.createdAt}>{formatDate(qr.createdAt, lang)}</time>
        </a>
        <div className="inline-flex">
          <ButtonLink
            href={"/" + qr.id}
            variant="ghost"
            size="sm"
            icon
            aria-label={t("details") + " · " + qr.title}
            title={t("details")}
          >
            <IconEye size={17} />
          </ButtonLink>
          <ButtonLink
            href={"/" + qr.id + "/edit"}
            size="sm"
            variant="ghost"
            icon
            aria-label={t("edit") + " " + qr.title}
            title={t("edit")}
          >
            <IconEdit size={16} />
          </ButtonLink>
          <CopyButton text={value} label={t("copy") + " · " + t(dynamic ? "short" : "encoded")} />
          <Button
            size="sm"
            icon
            variant="ghost"
            aria-label={t("remove") + " " + qr.title}
            title={t("remove")}
            className="hover:!text-danger"
            onClick={() => onDelete(qr)}
          >
            <IconTrash size={16} />
          </Button>
        </div>
      </div>
      {mobile && selected && (
        <div className="inline-preview">
          <Preview qr={qr} baseUrl={baseUrl} />
        </div>
      )}
    </article>
  );
}

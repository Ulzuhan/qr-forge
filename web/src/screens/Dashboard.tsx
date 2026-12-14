import { useEffect, useMemo, useState } from "react";
import { DeleteDialog } from "../components/DeleteDialog";
import { QrCard, Preview, targetOf } from "../components/QrCard";
import { listarQrs, type QrConCuenta } from "../lib/api";
import { formatNumber, isExpired } from "../lib/format";
import { useText, errorKey, type Key } from "../lib/i18n";
import { Button, ButtonLink } from "../ui/Button";
import { Select } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Segmented } from "../ui/Segmented";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { IconPlus, IconQr, IconRefresh, IconSearch, IconX, IconScan } from "../ui/icons";

type Filter = "all" | "dynamic" | "static" | "paused";

export function Dashboard({ baseUrl }: { baseUrl: string }) {
  const { lang, t } = useText();
  const [qrs, setQrs] = useState<QrConCuenta[] | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [attempt, retry] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState("newest");
  const [selection, select] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<QrConCuenta | null>(null);
  const toast = useToast();
  useEffect(() => {
    let current = true;
    listarQrs().then(
      (data) => {
        if (current) setQrs(data);
      },
      (e) => {
        if (current) setError(errorKey(e));
      },
    );
    return () => {
      current = false;
    };
  }, [attempt]);
  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase(lang);
    return (qrs ?? [])
      .filter((qr) => {
        if (filter === "paused" && (qr.type !== "dynamic" || (qr.isActive && !isExpired(qr.expiresAt))))
          return false;
        if ((filter === "dynamic" || filter === "static") && filter !== qr.type) return false;
        return (
          !q ||
          [qr.title, qr.id, qr.campaign ?? "", targetOf(qr)].some((s) => s.toLocaleLowerCase(lang).includes(q))
        );
      })
      .sort((a, b) =>
        sort === "scans"
          ? b.scanCount - a.scanCount
          : sort === "title"
            ? a.title.localeCompare(b.title, lang)
            : b.createdAt.localeCompare(a.createdAt),
      );
  }, [qrs, query, filter, sort, lang]);
  const selected = visible.find((qr) => qr.id === selection);
  const active = selected ?? visible[0];
  const total = qrs?.reduce((n, q) => n + (q.type === "dynamic" ? q.scanCount : 0), 0) ?? 0;
  const [mobile, setMobile] = useState(() => matchMedia("(max-width: 960px)").matches);
  useEffect(() => {
    const mq = matchMedia("(max-width: 960px)");
    const sync = () => setMobile(mq.matches);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return (
    <div className="container-x workspace">
      <header className="board-head">
        <div>
          <h1>
            {t("codes")} {qrs && <small>{qrs.length}</small>}
          </h1>
          {qrs && qrs.length > 0 && (
            <p>
              <IconScan size={17} />
              {t("total")} · {formatNumber(total, lang)} <span>/</span> {baseUrl.replace(/^https?:\/\//, "")}
            </p>
          )}
        </div>
        <ButtonLink href="/new" variant="primary">
          <IconPlus size={17} />
          {t("new")}
        </ButtonLink>
      </header>
      {error ? (
        <div className="panel p-8 text-center" role="alert">
          <h2>{t("listError")}</h2>
          <p>{t(error)}</p>
          <Button
            className="mt-4"
            onClick={() => {
              setError(null);
              retry((n) => n + 1);
            }}
          >
            <IconRefresh />
            {t("retry")}
          </Button>
        </div>
      ) : !qrs ? (
        <div aria-label={t("loading")} aria-busy="true">
          <Skeleton className="h-16 mb-4" />
          <Skeleton className="h-96" />
        </div>
      ) : qrs.length === 0 ? (
        <div className="panel text-center py-16 px-5">
          <IconQr size={40} className="mx-auto text-ember" />
          <h2 className="mt-4 text-2xl">{t("first")}</h2>
          <p className="max-w-md mx-auto text-text-2 mt-2">{t("empty")}</p>
          <ButtonLink href="/new" variant="primary" className="mt-5">
            <IconPlus />
            {t("create")}
          </ButtonLink>
        </div>
      ) : (
        <>
          <div className="filters">
            <div className="input-affix min-w-0">
              <IconSearch size={16} />
              <input
                type="search"
                className="input"
                placeholder={t("search")}
                aria-label={t("search")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Segmented<Filter>
              label={t("filter")}
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: t("all") },
                { value: "dynamic", label: t("dynamics") },
                { value: "static", label: t("statics") },
                { value: "paused", label: t("paused") },
              ]}
            />
            <Select aria-label={t("sort")} value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="newest">{t("newest")}</option>
              <option value="scans">{t("most")}</option>
              <option value="title">{t("byTitle")}</option>
            </Select>
          </div>
          {!active ? (
            <Notice tone="plain">
              {t("noMatch")}{" "}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                <IconX size={14} />
                {t("reset")}
              </Button>
            </Notice>
          ) : (
            <div className="board">
              <div className="panel code-list">
                {visible.map((qr) => (
                  <QrCard
                    key={qr.id}
                    mobile={mobile}
                    qr={qr}
                    baseUrl={baseUrl}
                    onDelete={setToDelete}
                    selected={(mobile ? selected : active)?.id === qr.id}
                    onSelect={() => select(mobile && selected?.id === qr.id ? null : qr.id)}
                  />
                ))}
              </div>
              {!mobile && (
                <aside className="panel inspector" aria-label={t("preview")}>
                  <Preview qr={active} baseUrl={baseUrl} />
                </aside>
              )}
            </div>
          )}
        </>
      )}
      <DeleteDialog
        qr={toDelete}
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onDeleted={(id) => {
          setQrs((list) => list?.filter((q) => q.id !== id) ?? null);
          setToDelete(null);
          toast({ tone: "ok", title: t("deleted") });
        }}
      />
    </div>
  );
}

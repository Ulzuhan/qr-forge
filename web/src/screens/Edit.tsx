import { useState, useEffect } from "react";
import { QrEditor } from "../components/QrEditor";
import { PageHeader } from "../components/PageHeader";
import { DeleteDialog } from "../components/DeleteDialog";
import { verQr, type Qr } from "../lib/api";
import { useText, errorKey, type Key } from "../lib/i18n";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";
import { flash } from "../ui/Toast";
import { IconArrowLeft, IconTrash } from "../ui/icons";
import { LoadError } from "./Detail";
export function Edit({ id, baseUrl }: { id: string; baseUrl: string }) {
  const { t } = useText();
  const [qr, setQr] = useState<Qr | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    let current = true;
    verQr(id).then(
      (data) => {
        if (current) setQr(data);
      },
      (e) => {
        if (current) setError(errorKey(e));
      },
    );
    return () => {
      current = false;
    };
  }, [id]);
  if (error) return <LoadError message={error} />;
  return (
    <div className="container-x workspace">
      <PageHeader
        above={
          <a href={"/" + id} className="back">
            <IconArrowLeft size={15} />
            {t("backQr")}
          </a>
        }
        title={qr?.title ?? t("loading")}
      />
      {qr ? (
        <>
          <QrEditor mode="edit" baseUrl={baseUrl} qr={qr} />
          <Button variant="ghost" className="mt-8 hover:!text-danger" onClick={() => setDeleting(true)}>
            <IconTrash size={16} />
            {t("deleteCode")}
          </Button>
          <DeleteDialog
            qr={qr}
            open={deleting}
            onClose={() => setDeleting(false)}
            onDeleted={() => {
              flash({ tone: "ok", title: t("deleted") });
              window.location.assign("/");
            }}
          />
        </>
      ) : (
        <Skeleton className="h-96 mt-6" />
      )}
    </div>
  );
}

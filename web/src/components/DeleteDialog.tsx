import { useState } from "react";
import { borrarQr, type Qr } from "../lib/api";
import { useText, errorKey, type Key } from "../lib/i18n";
import { Button, ButtonLink } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Notice } from "../ui/Notice";

export function DeleteDialog({
  qr,
  open,
  onClose,
  onDeleted,
}: {
  qr: Qr | null;
  open: boolean;
  onClose: () => void;
  onDeleted: (id: string) => void;
}) {
  const { t } = useText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  function close() {
    if (!busy) {
      setError(null);
      onClose();
    }
  }
  async function confirm() {
    if (!qr || busy) return;
    setBusy(true);
    setError(null);
    try {
      await borrarQr(qr);
      onDeleted(qr.id);
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={t("deleteQ")}
      description={
        <>
          <strong>{qr?.title}</strong> · {t("irreversible")}
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>
            {t("keep")}
          </Button>
          {qr && error === "conflict" ? (
            <ButtonLink variant="primary" href={"/" + qr.id}>{t("latest")}</ButtonLink>
          ) : (
            <Button variant="danger-solid" onClick={confirm} loading={busy}>
              {t("deleteCode")}
            </Button>
          )}
        </>
      }
    >
      <Notice tone={qr?.type === "dynamic" ? "warn" : "plain"}>
        {t(qr?.type === "dynamic" ? "lose" : "keepPrint")}
      </Notice>
      {error && (
        <Notice tone="danger" className="mt-3">
          {t(error)}
        </Notice>
      )}
    </Dialog>
  );
}

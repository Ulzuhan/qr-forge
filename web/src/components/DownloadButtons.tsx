import { useText } from "../lib/i18n";
import { useState } from "react";
import { downloadQr } from "../lib/qr";
import { Button } from "../ui/Button";
import { IconDownload } from "../ui/icons";
import { useToast } from "../ui/Toast";

/** PNG a 1024 px para pantalla y papel; SVG para lo que se escala sin perder. */
export function DownloadButtons({
  value,
  filename,
  className,
}: {
  value: string;
  filename: string;
  className?: string;
}) {
  const [busy, setBusy] = useState<"png" | "svg" | null>(null);
  const { t } = useText();
  const toast = useToast();
  const run = async (format: "png" | "svg") => {
    setBusy(format);
    try {
      await downloadQr(value, filename, format);
    } catch {
      toast({ tone: "danger", title: t("cannotDownload") });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className={`grid grid-cols-2 gap-2 ${className ?? ""}`}>
      <Button onClick={() => run("png")} loading={busy === "png"} aria-label={t("download") + " PNG"}>
        {busy !== "png" && <IconDownload size={16} />}
        PNG
      </Button>
      <Button onClick={() => run("svg")} loading={busy === "svg"} aria-label={t("download") + " SVG"}>
        {busy !== "svg" && <IconDownload size={16} />}
        SVG
      </Button>
    </div>
  );
}

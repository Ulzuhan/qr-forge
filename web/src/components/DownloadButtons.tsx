import { useText } from "../lib/i18n";
import { useState } from "react";
import { scan, download } from "../studio/art";
import { downloadQr } from "../lib/qr";
import { Button } from "../ui/Button";
import { IconDownload } from "../ui/icons";
import { useToast } from "../ui/Toast";

/** PNG a 1024 px para pantalla y papel; SVG para lo que se escala sin perder. */
export function DownloadButtons({
  saved,
  value,
  filename,
  className,
}: {
  saved: import("../studio/Saved").Saved;
  value: string;
  filename: string;
  className?: string;
}) {
  const [busy, setBusy] = useState<"png" | "svg" | "pdf" | null>(null);
  const { t } = useText();
  const toast = useToast();
  const run = async (format: "png" | "svg" | "pdf") => {
    setBusy(format);
    try {
      if (saved.art) {
        if ((await scan(saved.art, value)).issue) throw new Error("design");
        await download(saved.art, format.toUpperCase(), filename);
      } else if (format !== "pdf") await downloadQr(value, filename, format);
    } catch {
      toast({ tone: "danger", title: t("cannotDownload") });
    } finally {
      setBusy(null);
    }
  };
  if (saved.loading) return <div aria-busy="true" className="h-10" />;
  if (saved.failed) return <p role="alert">{t("cannotDownload")}</p>;
  return (
    <div
      className={`grid ${saved.art ? "grid-cols-3" : "grid-cols-2"} gap-2 ${className ?? ""}`}
    >
      <Button
        onClick={() => run("png")}
        loading={busy === "png"}
        aria-label={t("download") + " PNG"}
      >
        {!saved.art && busy !== "png" && <IconDownload size={16} />}
        PNG
      </Button>
      <Button
        onClick={() => run("svg")}
        loading={busy === "svg"}
        aria-label={t("download") + " SVG"}
      >
        {!saved.art && busy !== "svg" && <IconDownload size={16} />}
        SVG
      </Button>
      {saved.art && (
        <Button
          onClick={() => run("pdf")}
          loading={busy === "pdf"}
          aria-label={t("download") + " PDF"}
        >
          PDF
        </Button>
      )}
    </div>
  );
}

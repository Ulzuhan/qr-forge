import { ChartNoAxesCombined } from "lucide-react";
import { useText } from "../lib/i18n";

export function ReportLink({ id, className = "" }: { id?: string; className?: string }) {
  const { t } = useText();
  const href = "/reports/scans" + (id ? "#focus=" + encodeURIComponent("q:" + id) : "");
  return (
    <a
      className={"scan-report-link " + className}
      data-report
      href={href}
      aria-label={t("analytics")}
      title={t("analytics")}
    >
      <ChartNoAxesCombined size={18} aria-hidden />
      <span>{t("analytics")}</span>
    </a>
  );
}

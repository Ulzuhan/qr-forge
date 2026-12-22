import type { Qr } from "../lib/api";
import { isExpired } from "../lib/format";
import { useText } from "../lib/i18n";
import { Pill } from "../ui/Pill";
import { IconBolt, IconBox } from "../ui/icons";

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

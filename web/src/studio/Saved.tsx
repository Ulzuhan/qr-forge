import { useEffect, useMemo, useState } from "react";
import type { Qr } from "../lib/api";
import { getDesign } from "./data";
import { draw, type Style } from "./art";
import { useText } from "../lib/i18n";
import { translator } from "./i18n";
import { ButtonLink } from "../ui/Button";
import { Paintbrush } from "lucide-react";

export function useSaved(qr: Qr, value: string, check = false) {
  const [record, loaded] = useState<{
    id: string;
    style: Style | null;
    failed?: boolean;
  }>();
  const { id, revision } = qr;
  const enabled = check || qr.hasDesign;
  useEffect(() => {
    if (!enabled) return;
    const ctl = new AbortController();
    getDesign(id, ctl.signal)
      .then((v) => {
        if (!ctl.signal.aborted)
          loaded({ id, style: v.style, failed: v.qr.revision !== revision });
      })
      .catch(() => {
        if (!ctl.signal.aborted) loaded({ id, style: null, failed: true });
      });
    return () => ctl.abort();
  }, [enabled, id, revision]);
  const current = enabled && record?.id === id ? record : null;
  const style = current?.style;
  const art = useMemo(
    () => (style ? draw(style, value) : null),
    [style, value],
  );
  return {
    art,
    loading: !!enabled && !current,
    failed: !!current?.failed || (!!style && !art),
  };
}
export type Saved = ReturnType<typeof useSaved>;
export function DesignLink({ id }: { id: string }) {
  const { lang } = useText();
  return (
    <ButtonLink block className="mt-3" href={"/" + id + "/design"}>
      <Paintbrush size={16} />
      {translator(lang)("design")}
    </ButtonLink>
  );
}
export function SavedTile({
  saved,
  label,
  children,
}: {
  saved: Saved;
  label: string;
  children: React.ReactNode;
}) {
  if (saved.loading)
    return <span className="block aspect-square" aria-busy="true" />;
  if (saved.failed) return <span aria-label={label}>—</span>;
  if (!saved.art) return children;
  return (
    <img
      className="w-full h-auto object-contain"
      alt={label}
      src={saved.art.url}
    />
  );
}

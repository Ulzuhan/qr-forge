import { createContext, useContext, useEffect, useState } from "react";
import { ArrowUpRight, ChevronRight, Flag, Link2, QrCode } from "lucide-react";
import { useText } from "../lib/i18n";
import { manageURL, shortLink, type ShortLink } from "../lib/linkup";

export const LinkUpOrigin = createContext("");
export function useShortLink(address: string | null) {
  return shortLink(address, useContext(LinkUpOrigin));
}

function appearance() {
  return document.querySelector<HTMLElement>(".kn [data-kn-mode][aria-pressed=true]")?.dataset.knMode
    ?? document.documentElement.dataset.theme;
}

export function LinkRoute({ link, dynamic }: { link: ShortLink; dynamic: boolean }) {
  const { lang, t } = useText();
  const [theme, setTheme] = useState(appearance);
  useEffect(() => {
    const sync = () => setTheme(appearance());
    sync();
    document.addEventListener("kc:appearance", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      document.removeEventListener("kc:appearance", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, []);
  return (
    <section className="link-route" aria-label={t("routeName")}>
      <div className="route-path" aria-live="polite" aria-atomic="true">
        <span><QrCode size={17} aria-hidden />{dynamic ? "QR-Forge" : "QR"}</span>
        <ChevronRight size={16} aria-hidden />
        <span><Link2 size={17} aria-hidden />LinkUp</span>
        <ChevronRight size={16} aria-hidden />
        <span><Flag size={16} aria-hidden />{t("destination")}</span>
      </div>
      <p>{t(dynamic ? "routeDynamic" : "routeStatic")}</p>
      <a href={manageURL(link, lang, theme)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
        {t("routeManage")}<ArrowUpRight size={16} aria-hidden />
      </a>
    </section>
  );
}

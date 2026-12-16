import { useText } from "../lib/i18n";
import { useNavigation } from "../suite/ToolHeader";
import catalog from "../suite/catalog.json";

export function KaiCorpFooter({ current, showLinks = false }: { current: string; showLinks?: boolean }) {
  const { lang, t } = useText();
  const { text } = useNavigation();
  const labs = "https://kaicorplabs.com" + (lang === "en" ? "" : "/" + lang);
  const services = catalog.services.filter((s) => s.in_switcher);
  return (
    <footer className="mt-auto border-t border-line">
      <div className="container-x qr-footer">
        <a href={labs + "/"}>
          <img src="/kaicorp-mark.png" alt="" width={18} height={18} />
          {t("built")} <strong>KaiCorp Labs</strong>
        </a>
        <nav aria-label={text("toolsLabel")}>
          {showLinks && (
            <>
              {services.map((s) =>
                current === s.slug ? (
                  <strong key={s.slug} aria-current="page">
                    {s.name}
                  </strong>
                ) : (
                  <a key={s.slug} href={s.app_path ? s.url + s.app_path + "?lang=" + lang : s.url + (lang === "en" ? "" : "/?lang=" + lang)}>
                    {s.name}
                  </a>
                ),
              )}
              <a href={"https://account.kaicorplabs.com/?lang=" + lang}>{text("myAccount")}</a>
              <a href={labs + "/privacy/"}>{t("privacy")}</a>
            </>
          )}
          <a href="https://github.com/Ulzuhan/qr-forge">{t("source")}</a>
        </nav>
      </div>
    </footer>
  );
}

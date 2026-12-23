/**
 * El punto de entrada del navegador.
 *
 * Go compone el documento con la sesión ya resuelta y deja en `#app` lo que el
 * navegador no puede deducir: qué pantalla toca, quién ha entrado, cuál es el
 * origen impreso y, si viene de LinkUp, la intención ya validada. React monta
 * la pantalla que corresponda; las rutas siguen siendo las de siempre y una
 * recarga directa funciona porque el servidor las sirve.
 */
import { ToolHeader, SignIn, useNavigation, choose } from "./suite/ToolHeader";
import { useText } from "./lib/i18n";
import { lazy, Suspense, StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";

import "./styles.css";

import { KaiCorpAccountMenu } from "./components/kaicorp-account-menu";
import { KaiCorpFooter } from "./components/kaicorp-footer";
import { contexto } from "./lib/api";
import { LinkUpOrigin } from "./components/LinkRoute";
import { Dashboard } from "./screens/Dashboard";
import { Detail } from "./screens/Detail";
import { Edit } from "./screens/Edit";
import { Landing } from "./screens/Landing";
import { NewQr } from "./screens/NewQr";
import { NotFound } from "./screens/NotFound";
import { ToastProvider } from "./ui/Toast";
import { IconPlus } from "./ui/icons";

const Analytics = lazy(() => import("./analytics/Analytics"));
const Workshop = lazy(() => import("./workshop/Workshop"));
const Studio = lazy(() => import("./studio/Studio"));
const ctx = contexto();
// Apply explicit preferences on bookmarked private pages once. Consume the
// LinkUp handoff after reading it so sharing the editor cannot copy a title.
if (ctx.email && location.pathname !== "/") {
  const url = new URL(location.href);
  const lang = url.searchParams.get("lang");
  const theme = url.searchParams.get("kc_theme");
  if (lang && ["es", "en", "de", "fr"].includes(lang)) {
    choose(lang);
    url.searchParams.delete("lang");
  }
  if (theme && ["light", "dark", "system"].includes(theme)) {
    document.dispatchEvent(new CustomEvent("kc:set-theme", {detail: theme}));
    url.searchParams.delete("kc_theme");
  }
  if (ctx.pagina === "new" && url.searchParams.get("from") === "linkup") {
    for (const key of ["from", "url", "title"]) url.searchParams.delete(key);
    const root = document.getElementById("app");
    for (const key of ["intentFrom", "intentUrl", "intentTitle"]) {
      if (root) delete root.dataset[key];
    }
  }
  if (url.href !== location.href) history.replaceState(history.state,"",url);
}

function Screen() {
  switch (ctx.pagina) {
    case "workshop":
      return (
        <Suspense fallback={<div aria-busy="true" className="skeleton h-96" />}>
          <Workshop owner={ctx.reportOwner} base={ctx.publicUrl} />
        </Suspense>
      );
    case "analytics":
      return (
        <Suspense fallback={<div aria-busy="true" className="skeleton h-96" />}>
          <Analytics owner={ctx.reportOwner} />
        </Suspense>
      );
    case "dashboard":
      return <Dashboard baseUrl={ctx.publicUrl} owner={ctx.reportOwner} />;
    case "new":
      return <NewQr owner={ctx.reportOwner} baseUrl={ctx.publicUrl} initial={ctx.intencion} />;
    case "design":
      return <Suspense fallback={<div aria-busy="true" className="skeleton h-96"/>}><Studio id={ctx.qrId} baseUrl={ctx.publicUrl}/></Suspense>;
    case "detail":
      return <Detail id={ctx.qrId} baseUrl={ctx.publicUrl} />;
    case "edit":
      return <Edit id={ctx.qrId} baseUrl={ctx.publicUrl} />;
    case "notfound":
      return <NotFound signedIn={Boolean(ctx.email)} />;
    default:
      return <Landing baseUrl={ctx.publicUrl} sessionUrl={ctx.sessionUrl} />;
  }
}

function App() {
  const { text, labels } = useNavigation();
  const { lang, t } = useText();
  useEffect(() => {
    document.documentElement.lang = lang;
    const titles: Record<string, string> = {
      landing: t("featureDynamic"),
      dashboard: t("codes"),
      new: t("createTitle"),
      notfound: t("missing"),
    };
    if (titles[ctx.pagina]) document.title = titles[ctx.pagina] + " — QR-Forge";
  }, [lang, t]);
  return (
    <ToastProvider>
      <ToolHeader current="qr-forge" languageNote="" showSwitcher={ctx.enlacesPie} signedIn={Boolean(ctx.email)}>
        {ctx.email ? (
          <>
            {ctx.pagina !== "dashboard" && ctx.pagina !== "new" && ctx.pagina !== "analytics" && (
              <a className="top-action" href="/new" aria-label={text("newQR")}>
                <IconPlus size={15} />
                <span>{text("newQR")}</span>
              </a>
            )}
            <KaiCorpAccountMenu labels={labels} email={ctx.email} accountUrl={ctx.cuentaUrl} />
          </>
        ) : (
          <SignIn />
        )}
      </ToolHeader>

      <main className="flex flex-1 flex-col">
        <LinkUpOrigin.Provider value={ctx.linkUpUrl}>
          <Screen />
        </LinkUpOrigin.Provider>
      </main>

      <KaiCorpFooter current="qr-forge" showLinks={ctx.enlacesPie} />
    </ToastProvider>
  );
}

const root = document.getElementById("app");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

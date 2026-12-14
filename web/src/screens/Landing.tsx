import { DestinationDemo } from "../components/DestinationDemo";
import { clearLandingSessionSuppression, useLandingSession } from "../lib/use-landing-session";
import { useText } from "../lib/i18n";
import { ButtonLink } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { IconArrowRight, IconBolt, IconBox, IconPrinter } from "../ui/icons";

const features = [
  [IconBolt, "featureDynamic", "dynDesc"],
  [IconBox, "featureStatic", "statDesc"],
  [IconPrinter, "featurePrint", "printDesc"],
] as const;

function Access({ sessionUrl }: { sessionUrl: string | null }) {
  const { t, lang } = useText();
  const login = "/api/auth/login";
  const register = new URL("https://account.kaicorplabs.com/registro");
  register.searchParams.set("lang", lang);
  if (location.origin === "https://qr.kaicorplabs.com") register.searchParams.set("next", location.origin + "/");
  const state = useLandingSession(sessionUrl, login);
  if (state && state.kind !== "continue")
    return (
      <>
        <ButtonLink variant="primary" size="lg" href={state.accountUrl}>
          {t(state.kind)}
          <IconArrowRight />
        </ButtonLink>
        <p className="hint">
          {t("signedIn", state.name)}{" "}
          {state.kind === "pending" ? t("waiting") : state.kind === "invite_only" ? t("invitation") : ""}
        </p>
      </>
    );
  return (
    <>
      <ButtonLink variant="primary" size="lg" onClick={clearLandingSessionSuppression} href={login}>
        {state ? t("continueAs", state.name) : t("enter")} <IconArrowRight size={17} />
      </ButtonLink>
      {!state && (
        <a className="link-quiet" href={register.href}>
          {t("request")}
        </a>
      )}
    </>
  );
}

export function Landing({ baseUrl, sessionUrl }: { baseUrl: string; sessionUrl: string | null }) {
  const { t } = useText();
  return (
    <div className="container-x qr-landing">
      {new URLSearchParams(location.search).get("error") === "signin" && (
        <Notice tone="warn" className="mt-6">
          {t("failed")}
        </Notice>
      )}
      <section className="hero">
        <div>
          <p className="eyebrow">KaiCorp Labs / QR-Forge</p>
          <h1>
            {t("hero")}
            <br />
            <span>{t("hero2")}</span>
          </h1>
          <p className="hero-intro">{t("lead")}</p>
          <div className="access">
            <Access sessionUrl={sessionUrl} />
          </div>
        </div>
        <DestinationDemo baseUrl={baseUrl} />
      </section>
      <div className="benefits">
        {features.map(([Icon, title, body]) => (
          <section key={title}>
            <span>
              <Icon size={20} />
            </span>
            <h2>{t(title)}</h2>
            <p>{t(body)}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

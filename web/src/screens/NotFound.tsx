import { useText } from "../lib/i18n";
import { ButtonLink } from "../ui/Button";
import { IconArrowLeft } from "../ui/icons";
export function NotFound({ signedIn }: { signedIn: boolean }) {
  const { t } = useText();
  return (
    <div className="container-x flex flex-1 flex-col items-center justify-center py-20 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 text-3xl">{t("missing")}</h1>
      <p className="mt-3 text-text-2">{t("missingNote")}</p>
      <ButtonLink href="/" variant="primary" className="mt-8">
        <IconArrowLeft size={16} />
        {t(signedIn ? "back" : "home")}
      </ButtonLink>
    </div>
  );
}

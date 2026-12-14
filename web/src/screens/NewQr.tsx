import { PageHeader } from "../components/PageHeader";
import { QrEditor, type Initial } from "../components/QrEditor";
import { useText } from "../lib/i18n";
import { IconArrowLeft } from "../ui/icons";
export function NewQr({ baseUrl, initial }: { baseUrl: string; initial: Initial | null }) {
  const { t } = useText();
  return (
    <div className="container-x workspace">
      <PageHeader
        above={
          <a className="back" href="/">
            <IconArrowLeft size={15} />
            {t("back")}
          </a>
        }
        title={t("createTitle")}
      />
      <QrEditor mode="create" baseUrl={baseUrl} initial={initial} />
    </div>
  );
}

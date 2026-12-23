import { PageHeader } from "../components/PageHeader";
import { QrEditor, type Initial } from "../components/QrEditor";
import { useText } from "../lib/i18n";
import { QrCode } from "lucide-react";
import { IconArrowLeft } from "../ui/icons";
export function NewQr({ baseUrl, initial, owner }: {
  baseUrl: string; initial: Initial | null; owner: string;
}) {
  const { t } = useText();
  return (
    <div className="container-x workspace">
      <PageHeader
        above={
          <div className="flex flex-wrap items-center gap-5">
            <a className="back" href="/">
              <IconArrowLeft size={15} />
              {t("back")}
            </a>
            <a className="back" href="/studio/codes">
              <QrCode size={15} />
              {t("workshop")}
            </a>
          </div>
        }
        title={t("createTitle")}
      />
      <QrEditor mode="create" owner={owner} baseUrl={baseUrl} initial={initial} />
    </div>
  );
}

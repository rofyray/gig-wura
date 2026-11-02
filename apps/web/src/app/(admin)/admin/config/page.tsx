import { getTranslations } from "next-intl/server";
import { getDatabase, platformConfig } from "@gigwura/db";
import { configValues, configHistory } from "@gigwura/server/admin/config";
import { hasScope } from "@gigwura/server/admin/context";
import { getAdminContext } from "../../../../server/admin/context";
import { saveConfig, restoreConfig } from "../../../../server/admin/actions";
import { ConfigEditor } from "../../_components/config-editor";
export default async function ConfigPage() {
  const actor = await getAdminContext("finance");
  const t = await getTranslations("admin.nav");
  const [config] = await getDatabase().select().from(platformConfig);
  return (
    <>
      <h1>{t("config")}</h1>
      {config && (
        <ConfigEditor
          saveConfig={saveConfig}
          restoreConfig={restoreConfig}
          config={configValues(config)}
          version={config.version}
          history={await configHistory()}
          editable={hasScope(actor.scopes, "super")}
        />
      )}
    </>
  );
}

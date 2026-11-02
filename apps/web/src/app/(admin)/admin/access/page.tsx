import { getTranslations } from "next-intl/server";
import { createAdminManagement } from "@gigwura/server/admin/management";
import { getAdminContext, withAdmin } from "../../../../server/admin/context";
import { setAdminScopes } from "../../../../server/admin/actions";
import { JsonEditor } from "../../_components/json-editor";
export default async function AccessPage() {
  await getAdminContext("super");
  const rows = await withAdmin("super", (id) =>
    createAdminManagement().list(id),
  );
  const t = await getTranslations("admin.accessManager");
  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("refresh")}</p>
      {rows.map((row) => (
        <details key={row.id}>
          <summary>{row.email}</summary>
          <JsonEditor
            initial={{ userId: row.id, scopes: row.scopes, reason: "" }}
            action={setAdminScopes}
          />
        </details>
      ))}
      <h2>{t("grant")}</h2>
      <JsonEditor
        initial={{ userId: "", scopes: ["support"], reason: "" }}
        action={setAdminScopes}
      />
    </>
  );
}

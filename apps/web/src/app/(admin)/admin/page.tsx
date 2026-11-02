import { getTranslations } from "next-intl/server";
import { getAdminContext } from "../../../server/admin/context";
export default async function AdminPage() {
  await getAdminContext();
  const t = await getTranslations("admin");
  return (
    <>
      <h1>{t("nav.overview")}</h1>
      <p>{t("shell.intro")}</p>
    </>
  );
}

import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { adminNavigation } from "@gigwura/server/admin/context";
import { getAdminContext } from "../../../../server/admin/context";
/** Scoped shell destinations; owning operational queues are delivered in L-ADM-B. */
export default async function QueueShell({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const entry = adminNavigation.find(
    (item) => item.path === `/admin/${section}`,
  );
  if (!entry) notFound();
  await getAdminContext(entry.scope);
  const t = await getTranslations("admin");
  return (
    <>
      <h1>{t(`nav.${entry.key}`)}</h1>
      <p>{t("shell.intro")}</p>
    </>
  );
}

import { getT } from "@/lib/i18n";
export default async function Loading() {
  const t = await getT();
  return (
    <main className="gw-route-loading" aria-busy="true">
      <p role="status">{t("common.label.loading")}</p>
      <div aria-hidden="true" />
      <div aria-hidden="true" />
    </main>
  );
}

import { getT } from "@/lib/i18n";
export default async function Offline() {
  const t = await getT();
  return (
    <main>
      <h1>{t("errors.offline")}</h1>
    </main>
  );
}

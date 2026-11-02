import { getT } from "@/lib/i18n";
export default async function Home() {
  const t = await getT();
  return (
    <main>
      <h1>{t("landing.hero.title")}</h1>
      <p>{t("landing.hero.subtitle")}</p>
    </main>
  );
}

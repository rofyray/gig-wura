import { getTranslations } from "next-intl/server";
import "@/components/trust/trust.css";
export default async function Guidelines() {
  const t = await getTranslations();
  return (
    <main className="gw-trust-page">
      <article className="gw-trust-card">
        <h1>{t("trust.guidelines.title")}</h1>
        <p>{t("trust.guidelines.intro")}</p>
        <h2>{t("trust.guidelines.prohibited")}</h2>
        <p>{t("trust.guidelines.body")}</p>
        <p>{t("trust.guidelines.payments")}</p>
        <p>{t("trust.guidelines.reporting")}</p>
        <a href="/browse">{t("nav.tab.explore")}</a>
      </article>
    </main>
  );
}

import { PublicFrame } from "@/components/landing/PublicFrame";
import { getT } from "@/lib/i18n";
import { publicMetadata } from "@/server/search/queries";

const policies = [
  ["/legal/terms", "legal.terms.title"],
  ["/legal/privacy", "legal.privacy.title"],
  ["/legal/refunds", "legal.refunds.title"],
  ["/legal/guidelines", "legal.guidelines.title"],
  ["/how-securepay-works", "legal.pilot.securepay.title"],
  ["/how-ranking-works", "ranking.title"],
] as const;

export async function policyMetadata(prefix: string, path: string) {
  const t = await getT();
  return publicMetadata(t(`${prefix}.title`), t("legal.pilot.notice"), path);
}

export async function PolicyPage({
  titleKey,
  sectionPrefix,
  sections,
}: {
  titleKey: string;
  sectionPrefix: string;
  sections: string[];
}) {
  const t = await getT();
  return (
    <PublicFrame>
      <article className="dis-ranking">
        <header className="dis-title">
          <h1>{t(`${titleKey}.title`)}</h1>
          <p>
            {t(
              titleKey === "legal.privacy"
                ? "legal.pilot.privacy.intro"
                : `${titleKey}.intro`,
            )}
          </p>
          <p>{t("legal.lastUpdated", { date: "2 November 2026" })}</p>
          <p>{t("legal.pilot.version")}</p>
        </header>
        <aside className="gw-card" aria-label={t("legal.pilot.version")}>
          <p>{t("legal.pilot.notice")}</p>
        </aside>
        {sections.map((section) => (
          <section key={section}>
            <h2>{t(`${sectionPrefix}.${section}.title`)}</h2>
            <p>{t(`${sectionPrefix}.${section}.body`)}</p>
          </section>
        ))}
        <section>
          <h2>{t("legal.pilot.disclosures.title")}</h2>
          <p>{t("legal.pilot.disclosures.body")}</p>
        </section>
        <nav aria-label={t("legal.pilot.navigation")}>
          <ul>
            {policies.map(([href, key]) => (
              <li key={href}>
                <a href={href}>{t(key)}</a>
              </li>
            ))}
          </ul>
        </nav>
      </article>
    </PublicFrame>
  );
}

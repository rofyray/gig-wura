import { getT } from "@/lib/i18n";
import { PublicFrame } from "@/components/landing/PublicFrame";
import { SearchBox } from "@/components/search/SearchBox";
import { ServiceCard } from "@/components/search/Cards";
import { suggestAction } from "@/server/search/actions";
import { serviceTaxonomy } from "@gigwura/server/services/index";
import { searchServices } from "@gigwura/server/search/index";
import { publicMetadata } from "@/server/search/queries";
export async function generateMetadata() {
  const t = await getT();
  return publicMetadata(t("landing.hero.title"), t("landing.hero.body"), "/");
}
export default async function Home() {
  const t = await getT(),
    tax = await serviceTaxonomy(),
    featured = await Promise.all(
      tax.categories.map((c) => searchServices({ category: c.id })),
    );
  return (
    <PublicFrame>
      <section className="dis-hero">
        <p className="dis-eyebrow">{t("landing.hero.eyebrow")}</p>
        <h1>{t("landing.hero.title")}</h1>
        <p>{t("landing.hero.body")}</p>
        <SearchBox suggest={suggestAction} />
        <p>{t("landing.hero.trustLine")}</p>
      </section>
      <section className="dis-section">
        <h2>{t("landing.categories.title")}</h2>
        <div className="dis-grid">
          {tax.categories.map((c) => (
            <a
              key={c.id}
              className="dis-category"
              data-category={c.id}
              href={`/browse/${c.slug}`}
            >
              <h3>{t(c.nameKey)}</h3>
              <p>{t(c.descriptionKey)}</p>
            </a>
          ))}
        </div>
      </section>
      <section className="dis-section">
        <div className="dis-section-heading">
          <h2>{t("discover.browse.services")}</h2>
          <a href="/search">{t("landing.hero.ctaClient")}</a>
        </div>
        <div className="dis-grid">
          {featured
            .flatMap((x) => x.items.slice(0, 1))
            .map((x) => (
              <ServiceCard key={x.id} service={x} />
            ))}
        </div>
      </section>
      <section className="dis-section">
        <h2>{t("landing.how.title")}</h2>
        <div className="dis-grid">
          {[1, 2, 3].map((n) => (
            <article className="dis-card" key={n}>
              <span className="dis-avatar" aria-hidden>
                {n}
              </span>
              <h3>{t(`landing.how.step${n}.title`)}</h3>
              <p>{t(`landing.how.step${n}.body`)}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="dis-section dis-trust">
        <h2>{t("landing.securepay.title")}</h2>
        <p>{t("landing.securepay.body")}</p>
        <p>{t("landing.securepay.pinWarning")}</p>
      </section>
      <section className="dis-section dis-grid">
        <article className="dis-card">
          <h2>{t("landing.forClients.title")}</h2>
          <p>{t("landing.forClients.body")}</p>
          <a className="gw-button" data-tone="primary" href="/jobs/new">
            {t("landing.forClients.cta")}
          </a>
        </article>
        <article className="dis-card">
          <h2>{t("concierge.title")}</h2>
          <p>{t("concierge.subtitle")}</p>
          <a className="gw-button" data-tone="primary" href="/concierge">
            {t("discover.empty.concierge")}
          </a>
        </article>
        <article className="dis-card">
          <h2>{t("landing.forFreelancers.title")}</h2>
          <p>{t("landing.forFreelancers.body")}</p>
          <a
            className="gw-button"
            data-tone="primary"
            href="/sign-up?mode=freelancer"
          >
            {t("landing.forFreelancers.cta")}
          </a>
        </article>
      </section>
    </PublicFrame>
  );
}

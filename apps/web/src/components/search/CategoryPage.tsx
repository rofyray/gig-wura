import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n";
import { PublicFrame } from "../landing/PublicFrame";
import { serviceTaxonomy } from "@gigwura/server/services/index";
import {
  searchServices,
  searchFreelancers,
} from "@gigwura/server/search/index";
import { ServiceCard, FreelancerCard } from "./Cards";
export async function categoryData(category: string, sub?: string) {
  const tax = await serviceTaxonomy();
  const c = tax.categories.find((x) => x.slug === category);
  const s = sub
    ? tax.subcategories.find((x) => x.categoryId === c?.id && x.slug === sub)
    : undefined;
  if (!c || (sub && !s)) notFound();
  return {
    c,
    s,
    subcategories: tax.subcategories.filter((x) => x.categoryId === c.id),
  };
}
export async function CategoryPage({
  category,
  sub,
}: {
  category: string;
  sub?: string;
}) {
  const t = await getT(),
    { c, s, subcategories } = await categoryData(category, sub);
  const [services, people] = await Promise.all([
    searchServices({ category: c.id, ...(s ? { sub: s.id } : {}) }),
    searchFreelancers({ category: c.id, ...(s ? { sub: s.id } : {}) }),
  ]);
  return (
    <PublicFrame>
      <div className="dis-hero">
        <p className="dis-eyebrow">{t("landing.categories.title")}</p>
        <h1>{t(s?.nameKey ?? c.nameKey)}</h1>
        <p>{t(c.descriptionKey)}</p>
        <div className="dis-actions">
          <a
            className="gw-button"
            data-tone="primary"
            href={`/search?category=${c.id}${s ? `&sub=${s.id}` : ""}`}
          >
            {t("landing.hero.ctaClient")}
          </a>
          <a className="gw-button" data-tone="primary" href="/jobs/new">
            {t("landing.forClients.cta")}
          </a>
        </div>
      </div>
      <nav className="dis-chips">
        {subcategories.map((x) => (
          <a
            key={x.id}
            href={`/browse/${c.slug}/${x.slug}`}
            aria-current={s?.id === x.id ? "page" : undefined}
          >
            {t(x.nameKey)}
          </a>
        ))}
      </nav>
      <section className="dis-section">
        <h2>{t("discover.browse.services")}</h2>
        <div className="dis-grid">
          {services.items.slice(0, 6).map((x) => (
            <ServiceCard key={x.id} service={x} />
          ))}
        </div>
      </section>
      <section className="dis-section">
        <h2>{t("discover.browse.freelancers")}</h2>
        <div className="dis-grid">
          {people.items.slice(0, 3).map((x) => (
            <FreelancerCard key={x.id} person={x} />
          ))}
        </div>
      </section>
      <section className="dis-section dis-trust">
        <h2>{t("concierge.title")}</h2>
        <p>{t("concierge.subtitle")}</p>
        <a className="gw-button" data-tone="primary" href="/concierge">
          {t("discover.empty.concierge")}
        </a>
      </section>
    </PublicFrame>
  );
}

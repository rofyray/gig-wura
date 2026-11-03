import Link from "next/link";
import { Suspense } from "react";
import {
  Calculator,
  Megaphone,
  Headset,
  Receipt,
  ShieldCheck,
} from "@phosphor-icons/react/dist/ssr";
import { formatGHS } from "@gigwura/shared/money";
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
    featuredPromise = Promise.all(
      tax.categories.map((c) => searchServices({ category: c.id })),
    );
  const accounting = tax.categories.find(
    (category) => category.id === "accounting-finance",
  );
  const categoryIcons = {
    "accounting-finance": Calculator,
    "digital-marketing": Megaphone,
    "admin-va": Headset,
  };
  return (
    <PublicFrame homepage>
      <section className="dis-hero">
        <div className="dis-hero-copy">
          <p className="dis-eyebrow">{t("landing.hero.eyebrow")}</p>
          <h1>
            {t("landing.hero.titleLead")}{" "}
            <span>{t("landing.hero.titleAccent")}</span>
          </h1>
          <p className="dis-hero-body">{t("landing.hero.body")}</p>
          <SearchBox suggest={suggestAction} />
          {process.env.NEXT_PUBLIC_DEMO_MODE !== "true" && (
            <p className="dis-hero-proof">
              <ShieldCheck size={20} weight="duotone" aria-hidden />
              {t("landing.hero.trustLine")}
            </p>
          )}
        </div>
        <aside className="dis-spotlight">
          <div className="dis-spotlight-heading">
            <p className="dis-eyebrow">
              {t("landing.categories.accounting.title")}
            </p>
            <Receipt size={44} weight="duotone" aria-hidden />
          </div>
          <div className="dis-spotlight-copy">
            <h2>{t("landing.hero.spotlightTitle")}</h2>
            <p>{t("landing.hero.spotlightBody")}</p>
          </div>
          <Suspense
            fallback={
              <AccountingLink
                href={
                  accounting
                    ? `/browse/${accounting.slug}`
                    : "/search?category=accounting-finance"
                }
                label={t("landing.categories.accounting.title")}
              />
            }
          >
            <Spotlight results={featuredPromise} />
          </Suspense>
        </aside>
      </section>
      <section className="dis-section">
        <h2>{t("landing.categories.title")}</h2>
        <div className="dis-grid">
          {tax.categories.map((c) => {
            const Icon =
              categoryIcons[c.id as keyof typeof categoryIcons] ?? Receipt;
            return (
              <Link
                key={c.id}
                className="dis-category"
                data-category={c.id}
                href={`/browse/${c.slug}`}
              >
                <Icon size={30} weight="duotone" aria-hidden />
                <h3>{t(c.nameKey)}</h3>
                <p>{t(c.descriptionKey)}</p>
              </Link>
            );
          })}
        </div>
      </section>
      <Suspense fallback={null}>
        <FeaturedServices results={featuredPromise} />
      </Suspense>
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
          <Link className="gw-button" data-tone="primary" href="/jobs/new">
            {t("landing.forClients.cta")}
          </Link>
        </article>
        <article className="dis-card">
          <h2>{t("concierge.title")}</h2>
          <p>{t("concierge.subtitle")}</p>
          <Link className="gw-button" data-tone="primary" href="/concierge">
            {t("discover.empty.concierge")}
          </Link>
        </article>
        <article className="dis-card">
          <h2>{t("landing.forFreelancers.title")}</h2>
          <p>{t("landing.forFreelancers.body")}</p>
          <Link
            className="gw-button"
            data-tone="primary"
            href="/sign-up?mode=freelancer"
          >
            {t("landing.forFreelancers.cta")}
          </Link>
        </article>
      </section>
    </PublicFrame>
  );
}

function AccountingLink({ href, label }: { href: string; label: string }) {
  return (
    <Link className="dis-spotlight-link" href={href}>
      <Calculator size={26} weight="regular" aria-hidden />
      <span>{label}</span>
    </Link>
  );
}
type Results = Promise<Awaited<ReturnType<typeof searchServices>>[]>;
async function Spotlight({ results }: { results: Results }) {
  const t = await getT(),
    featured = await results;
  const spotlight = featured
    .flatMap((result) => result.items)
    .find((service) => service.category === "accounting-finance");
  return spotlight ? (
    <Link className="dis-spotlight-service" href={`/s/${spotlight.slug}`}>
      <span className="dis-avatar" aria-hidden>
        {spotlight.freelancer.name.slice(0, 1)}
      </span>
      <span>
        <strong>{spotlight.title}</strong>
        <small>{spotlight.freelancer.name}</small>
      </span>
      <b>
        {t(
          spotlight.billing === "monthly"
            ? "common.label.perMonth"
            : "common.label.from",
          { amount: formatGHS(spotlight.price) },
        )}
      </b>
    </Link>
  ) : (
    <AccountingLink
      href="/search?category=accounting-finance"
      label={t("landing.categories.accounting.title")}
    />
  );
}
async function FeaturedServices({ results }: { results: Results }) {
  const t = await getT(),
    featured = await results;
  return (
    featured.some((result) => result.items.length > 0) && (
      <section className="dis-section">
        <div className="dis-section-heading">
          <h2>{t("discover.browse.services")}</h2>
          <Link href="/search">{t("landing.hero.ctaClient")}</Link>
        </div>
        <div className="dis-grid">
          {featured
            .flatMap((x) => x.items.slice(0, 1))
            .map((x) => (
              <ServiceCard key={x.id} service={x} />
            ))}
        </div>
      </section>
    )
  );
}

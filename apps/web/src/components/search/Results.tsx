import { Filters } from "./Filters";
import { CategoryFilters } from "./CategoryFilters";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n";
import {
  searchServices,
  searchFreelancers,
} from "@gigwura/server/search/index";
import { filtersFromParams } from "@gigwura/server/search/input";
import { serviceTaxonomy } from "@gigwura/server/services/index";
import { regions } from "@gigwura/shared/regions";
import { languages } from "@gigwura/shared/languages";
import { formatGHS, toPesewas } from "@gigwura/shared/money";
import { badge_type } from "@gigwura/shared/enums";
import { ServiceCard, FreelancerCard } from "./Cards";
import { SearchBox } from "./SearchBox";
import { suggestAction } from "@/server/search/actions";
import { getSessionUser } from "@/server/auth/session";
export type SearchParams = Record<string, string | string[] | undefined>;
export async function Results({
  params,
  heading,
}: {
  params: SearchParams;
  heading?: string;
}) {
  const t = await getT();
  const parsed = (() => {
    try {
      return filtersFromParams(params);
    } catch {
      return null;
    }
  })();
  if (!parsed) notFound();
  const filters = parsed;
  const talent = params.type === "freelancers",
    tax = await serviceTaxonomy();
  if (
    filters.category &&
    filters.sub &&
    !tax.subcategories.some(
      (s) => s.id === filters.sub && s.categoryId === filters.category,
    )
  ) {
    const normalized = new URLSearchParams(
      Object.entries(params).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" &&
          entry[0] !== "sub" &&
          entry[0] !== "page",
      ),
    );
    redirect(`/search?${normalized}`);
  }
  const [result, user] = await Promise.all([
    talent ? searchFreelancers(filters) : searchServices(filters),
    getSessionUser(),
  ]);
  const url = (updates: Record<string, string | undefined>) => {
    const p = new URLSearchParams(
      Object.entries(params).filter(
        (x): x is [string, string] => typeof x[1] === "string",
      ),
    );
    for (const [k, v] of Object.entries(updates)) {
      if (v === undefined) p.delete(k);
      else p.set(k, v);
    }
    return "/search?" + p.toString();
  };
  const filterLabel = (key: string, value: string) => {
    if (key === "verified")
      return value === "true" ? t("discover.filters.verified") : null;
    if (key === "available")
      return value === "true" ? t("discover.filters.availability") : null;
    if (key === "category")
      return t(
        tax.categories.find((c) => c.id === value)?.nameKey ??
          "discover.filters.category",
      );
    if (key === "sub")
      return t(
        tax.subcategories.find((c) => c.id === value)?.nameKey ??
          "services.editor.subcategory",
      );
    if (key === "region")
      return `${t("discover.filters.region")}: ${t(`common.region.${value}`)}`;
    if (key === "language")
      return `${t("discover.filters.language")}: ${t(`common.language.${value}`)}`;
    if (key === "badge")
      return badge_type.includes(value as (typeof badge_type)[number])
        ? t(`common.badge.${value}`)
        : t("discover.filters.credential");
    if (key === "billing") return t(`services.editor.billing.${value}.label`);
    if (key === "maxDelivery")
      return t("common.label.deliveryDays", { count: Number(value) });
    if (key === "minPrice" || key === "maxPrice")
      return `${t(key === "minPrice" ? "discover.filters.priceMin" : "discover.filters.priceMax")}: ${formatGHS(toPesewas(value))}`;
    if (key === "minRating")
      return `${t("discover.filters.rating.label")}: ${value}`;
    return null;
  };
  const select = (
    name: string,
    label: string,
    options: { value: string; label: string }[],
  ) => (
    <div className="dis-field" key={name}>
      <label htmlFor={`filter-${name}`}>{label}</label>
      <select
        id={`filter-${name}`}
        name={name}
        defaultValue={String(params[name] ?? "")}
      >
        <option value="">{t("discover.filters.any")}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <>
      <div className="dis-title">
        <h1>{heading ?? t("discover.browse.title")}</h1>
        <SearchBox
          initial={filters.q}
          suggest={suggestAction}
          context={Object.fromEntries(
            Object.entries(params).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string",
            ),
          )}
        />
      </div>
      <nav className="dis-tabs">
        <a
          aria-current={!talent ? "page" : undefined}
          href={url({ type: "services", page: undefined })}
        >
          {t("discover.browse.services")}
        </a>
        <a
          aria-current={talent ? "page" : undefined}
          href={url({
            type: "freelancers",
            page: undefined,
            billing: undefined,
            maxDelivery: undefined,
          })}
        >
          {t("discover.browse.freelancers")}
        </a>
        <a href="/how-ranking-works">{t("discover.sort.howItWorks")}</a>
      </nav>
      <div className="dis-chips">
        {Object.entries(params)
          .filter(
            ([k, v]) =>
              !["type", "page", "q", "sort"].includes(k) &&
              typeof v === "string" &&
              v &&
              filterLabel(k, v) !== null,
          )
          .map(([k, v]) => (
            <a
              key={k}
              aria-label={`${t("common.action.remove")}: ${filterLabel(k, String(v))}`}
              href={url({ [k]: undefined, page: undefined })}
            >
              {filterLabel(k, String(v))} ×
            </a>
          ))}
      </div>
      <div className="dis-results">
        <Filters label={t("discover.filters.title")}>
          <form action="/search" className="dis-filter-form">
            <input type="hidden" name="q" value={filters.q} />
            <input
              type="hidden"
              name="type"
              value={talent ? "freelancers" : "services"}
            />
            <CategoryFilters
              key={`${filters.category ?? ""}/${filters.sub ?? ""}`}
              initialCategory={filters.category ?? ""}
              initialSub={filters.sub ?? ""}
              categoryLabel={t("discover.filters.category")}
              subLabel={t("services.editor.subcategory")}
              anyLabel={t("discover.filters.any")}
              categories={tax.categories.map((c) => ({
                value: c.id,
                label: t(c.nameKey),
              }))}
              subcategories={tax.subcategories.map((s) => ({
                value: s.id,
                category: s.categoryId,
                label: t(s.nameKey),
              }))}
            />
            {(["minPrice", "maxPrice"] as const).map((name) => (
              <label className="dis-field" key={name}>
                {t(
                  name === "minPrice"
                    ? "discover.filters.priceMin"
                    : "discover.filters.priceMax",
                )}
                <input
                  type="number"
                  name={name}
                  min={0}
                  step="0.01"
                  defaultValue={(params[name] as string) ?? ""}
                />
              </label>
            ))}
            {!talent &&
              select(
                "maxDelivery",
                t("discover.filters.delivery.label"),
                [3, 7, 14].map((n) => ({
                  value: String(n),
                  label: t(`discover.filters.delivery.${n}`),
                })),
              )}
            {select("minRating", t("discover.filters.rating.label"), [
              { value: "4", label: t("discover.filters.rating.4") },
            ])}
            {select(
              "badge",
              t("discover.filters.credential"),
              badge_type.map((b) => ({
                value: b,
                label: t(`common.badge.${b}`),
              })),
            )}
            {select(
              "language",
              t("discover.filters.language"),
              languages.map((l) => ({ value: l.value, label: t(l.labelKey) })),
            )}
            {select(
              "region",
              t("discover.filters.region"),
              regions.map((r) => ({ value: r.value, label: t(r.labelKey) })),
            )}
            {!talent &&
              select("billing", t("discover.filters.billing"), [
                {
                  value: "one_off",
                  label: t("services.editor.billing.one_off.label"),
                },
                {
                  value: "monthly",
                  label: t("services.editor.billing.monthly.label"),
                },
              ])}
            {(["verified", "available"] as const).map((name) => (
              <label className="dis-check" key={name}>
                <input
                  type="checkbox"
                  name={name}
                  value="true"
                  defaultChecked={params[name] === "true"}
                />
                {t(
                  name === "verified"
                    ? "discover.filters.verified"
                    : "discover.filters.availability",
                )}
              </label>
            ))}
            {select("sort", t("discover.sort.label"), [
              { value: "relevance", label: t("discover.sort.relevance") },
              { value: "rating", label: t("discover.sort.rating") },
              { value: "price_low", label: t("discover.sort.priceLow") },
              { value: "newest", label: t("discover.sort.newest") },
              {
                value: "response_time",
                label: t("discover.sort.responseTime"),
              },
            ])}
            <button className="gw-button" data-tone="primary" type="submit">
              {t("discover.filters.apply")}
            </button>
            <a
              href={url({
                category: undefined,
                sub: undefined,
                minPrice: undefined,
                maxPrice: undefined,
                maxDelivery: undefined,
                minRating: undefined,
                badge: undefined,
                language: undefined,
                region: undefined,
                billing: undefined,
                verified: undefined,
                available: undefined,
                page: undefined,
              })}
            >
              {t("discover.filters.clear")}
            </a>
          </form>
        </Filters>
        <section>
          <h2 className="gw-sr-only">
            {t(
              talent
                ? "discover.browse.freelancers"
                : "discover.browse.services",
            )}
          </h2>
          {result.items.length ? (
            <div className="dis-grid">
              {result.items.map((item) =>
                "slug" in item ? (
                  <ServiceCard key={item.id} service={item} />
                ) : (
                  <FreelancerCard
                    key={item.id}
                    person={item}
                    invite={user?.status === "active" && user.isClient}
                  />
                ),
              )}
            </div>
          ) : (
            <div className="dis-empty">
              <h2>{t("discover.empty.title")}</h2>
              <p>{t("discover.empty.body")}</p>
              <a className="gw-button" data-tone="primary" href="/concierge">
                {t("discover.empty.concierge")}
              </a>
            </div>
          )}
          <nav className="dis-pager">
            {filters.page > 1 && (
              <a
                className="gw-button"
                data-tone="primary"
                href={url({ page: String(filters.page - 1) })}
              >
                {t("discover.pagination.previous")}
              </a>
            )}
            {result.hasMore && (
              <a
                className="gw-button"
                data-tone="primary"
                href={url({ page: String(filters.page + 1) })}
              >
                {t("discover.pagination.more")}
              </a>
            )}
          </nav>
        </section>
      </div>
    </>
  );
}

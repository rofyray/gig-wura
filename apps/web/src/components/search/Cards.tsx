import { headers } from "next/headers";
import { getT } from "@/lib/i18n";
import { formatGHS } from "@gigwura/shared/money";
import type {
  FreelancerResult,
  ServiceResult,
} from "@gigwura/server/search/index";
import { badge_type, ghana_region, language_code } from "@gigwura/shared/enums";
function publicImage(bucket: string, path: string | null | undefined) {
  if (
    !path ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    path.includes("..") ||
    path.includes("://")
  )
    return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
export async function FreelancerCard({
  person,
  invite = false,
}: {
  person: FreelancerResult;
  invite?: boolean;
}) {
  const t = await getT();
  const avatar =
    (await headers()).get("save-data") === "on"
      ? null
      : publicImage("avatars", person.avatar);
  return (
    <article className="dis-card dis-person">
      {avatar ? (
        <img
          className="dis-avatar"
          src={avatar}
          alt=""
          width={48}
          height={48}
          loading="lazy"
        />
      ) : (
        <div className="dis-avatar" aria-hidden>
          {person.name.slice(0, 1)}
        </div>
      )}
      <div>
        <h3>
          <a href={`/f/${person.handle}`}>{person.name}</a>
        </h3>
        <p>{person.headline}</p>
      </div>
      <div className="dis-badges">
        {person.verified && (
          <span className="dis-stamp">{t("common.label.verified")}</span>
        )}
        {person.badges
          .filter(
            (b) =>
              badge_type.includes(b.type as (typeof badge_type)[number]) &&
              b.type !== "verified_id",
          )
          .map((b) => (
            <span key={b.type}>{t(`common.badge.${b.type}`)}</span>
          ))}
        {person.newcomer && <span>{t("discover.newcomer")}</span>}
      </div>
      {person.region &&
        ghana_region.includes(
          person.region as (typeof ghana_region)[number],
        ) && <p>{t(`common.region.${person.region}`)}</p>}
      <p>
        {person.languages
          .filter((l) =>
            language_code.includes(l.code as (typeof language_code)[number]),
          )
          .map((l) => t(`common.language.${l.code}`))
          .join(" · ")}
      </p>
      <p>
        {person.ratingCount
          ? t("common.label.rating", {
              rating: person.rating,
              count: person.ratingCount,
            })
          : t("common.label.noReviewsYet")}
      </p>
      {person.price !== null && (
        <strong>
          {t("common.label.from", { amount: formatGHS(person.price) })}
        </strong>
      )}
      <p className="dis-muted">
        {t(
          person.availability === "limited"
            ? "profile.public.availability.limited"
            : "profile.public.availability.available",
        )}
      </p>
      {invite && (
        <a
          className="gw-button"
          data-tone="primary"
          href={`/jobs?invite=${person.id}`}
        >
          {t("jobs.detail.invite")}
        </a>
      )}
    </article>
  );
}
export async function ServiceCard({ service }: { service: ServiceResult }) {
  const t = await getT();
  const cover =
    (await headers()).get("save-data") === "on" ||
    service.cover?.kind !== "image"
      ? null
      : publicImage(
          "service-media",
          service.cover.thumbPath ??
            service.cover.thumb_path ??
            service.cover.path,
        );
  return (
    <article className="dis-card dis-service" data-category={service.category}>
      <div className="dis-category-line" />
      {cover && (
        <img
          className="dis-cover"
          src={cover}
          alt=""
          width={400}
          height={240}
          loading="lazy"
        />
      )}
      <div className="dis-card-top">
        <span>{service.freelancer.name}</span>
        {service.freelancer.verified && (
          <span className="dis-stamp">{t("common.label.verified")}</span>
        )}
      </div>
      <h3>
        <a href={`/s/${service.slug}`}>{service.title}</a>
      </h3>
      <p className="dis-muted">{service.freelancer.headline}</p>
      {service.newcomer && <p>{t("discover.newcomer")}</p>}
      <div className="dis-card-bottom">
        <strong>
          {t(
            service.billing === "monthly"
              ? "common.label.perMonth"
              : "common.label.from",
            { amount: formatGHS(service.price) },
          )}
        </strong>
        <span>
          {service.freelancer.ratingCount
            ? t("common.label.rating", {
                rating: service.freelancer.rating,
                count: service.freelancer.ratingCount,
              })
            : t("common.label.noReviewsYet")}
        </span>
      </div>
    </article>
  );
}

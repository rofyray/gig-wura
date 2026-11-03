import { BoundReportBlockControls } from "@/components/trust/bound";
import { PublicReviews } from "@/components/reviews/PublicReviews";
import { Badge } from "@/components/profile/Badge";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { getPublicProfile } from "@/server/users/publicProfile";
import { getSessionUser } from "@/server/auth/session";
import { formatGHS, toPesewas } from "@gigwura/shared/money";
import {
  ShareProfile,
  PortfolioMedia,
} from "@/components/profile/PublicIslands";
import "@/components/onboarding/flow.css";
export const revalidate = 300;
type Props = { params: Promise<{ handle: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const p = await getPublicProfile(handle);
  return {
    title: `${p.display_name} | GigWura`,
    description: p.headline ?? p.bio?.slice(0, 160) ?? "",
    openGraph: {
      title: p.display_name,
      description: p.headline ?? "",
      url: `/f/${p.handle}`,
      type: "profile",
    },
    twitter: {
      card: "summary_large_image",
      title: p.display_name,
      description: p.headline ?? "",
    },
  };
}
function mediaUrl(bucket: string, path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
export default async function Page({ params }: Props) {
  const p = await getPublicProfile((await params).handle),
    t = await getTranslations(),
    user = await getSessionUser();
  return (
    <main className="gw-flow">
      <header className="gw-flow-header">
        {p.avatar_path ? (
          <img
            src={mediaUrl("avatars", p.avatar_path)}
            alt={p.display_name}
            className="gw-flow-image"
            width={96}
            height={96}
            fetchPriority="high"
          />
        ) : (
          <span className="gw-avatar" aria-hidden>
            {p.display_name.slice(0, 1)}
          </span>
        )}
        <h1>{p.display_name}</h1>
        <p>{p.headline}</p>
        <div className="gw-flow-nav">
          {p.badges.map((badge) => (
            <Badge
              key={badge.type}
              id={`badge-${p.user_id}-${badge.type}`}
              label={t(`common.badge.${badge.type}`)}
              explanation={t(`badges.explanations.${badge.type}`)}
              verified={badge.type === "verified_id"}
            />
          ))}
        </div>
        {p.region && (
          <p>
            {t("common.label.basedIn", {
              city: p.city ?? "",
              region: t(`common.region.${p.region}`),
            })}
          </p>
        )}
        <p>
          {t(`profile.public.availability.${p.availability.status}`, {
            date: p.availability.return_date ?? "…",
          })}
        </p>
        {p.availability.message && <p>{p.availability.message}</p>}
        <ShareProfile title={p.display_name} />
        {user?.isClient && (
          <div className="gw-flow-actions">
            <Link
              className="gw-button"
              data-tone="primary"
              href={`/messages/new?freelancer=${p.user_id}`}
            >
              {t("profile.public.message")}
            </Link>
            <Link
              className="gw-button"
              data-tone="outline"
              href={`/jobs?invite=${p.user_id}`}
            >
              {t("onboarding.extra.inviteToJob")}
            </Link>
          </div>
        )}
      </header>
      <section className="gw-flow-card">
        <h2>{t("profile.public.about")}</h2>
        <p style={{ whiteSpace: "pre-wrap" }}>{p.bio}</p>
        <h3>{t("onboarding.freelancer.skills")}</h3>
        <ul className="gw-flow-nav">
          {p.skills?.map((skill) => (
            <li key={skill} className="gw-pill">
              {skill}
            </li>
          ))}
        </ul>
        <h3>{t("profile.public.tools")}</h3>
        <p>{p.tools?.join(", ")}</p>
        <h3>{t("profile.public.languages")}</h3>
        <ul>
          {p.languages.map((language) => (
            <li key={language.code}>
              {t(`common.language.${language.code}`)} ·{" "}
              {t(`common.languageLevel.${language.level}`)}
            </li>
          ))}
        </ul>
        {(
          [
            ["hourly_guide_pesewas", "hourly"],
            ["project_from_pesewas", "project"],
            ["monthly_from_pesewas", "monthly"],
          ] as const
        ).map(
          ([key, label]) =>
            p[key] !== null && (
              <p key={key}>
                {t(`onboarding.freelancer.rates.${label}`)}{" "}
                <strong>
                  {formatGHS(toPesewas((p[key] / 100).toFixed(2)))}
                </strong>
              </p>
            ),
        )}
      </section>
      <section>
        <h2>{t("profile.public.portfolio")}</h2>
        <div className="gw-flow-grid">
          {p.portfolio.map((item) => (
            <article className="gw-flow-card" key={item.id}>
              <PortfolioMedia
                title={item.title}
                media={item.media.map((m) => ({
                  url: mediaUrl("portfolio", m.path),
                  thumb: mediaUrl("portfolio", m.thumb_path ?? m.path),
                  kind: m.kind,
                }))}
              />
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              {item.link && (
                <a href={item.link} target="_blank" rel="noreferrer">
                  {t("profile.portfolio.link")}
                </a>
              )}
            </article>
          ))}
        </div>
      </section>
      <section className="gw-flow-card">
        <h2>{t("profile.public.experience")}</h2>
        {p.experience.map((item, index) => (
          <article key={index}>
            <h3>{item.title}</h3>
            <p>
              {item.organisation} · {item.startDate}
              {item.endDate ? ` – ${item.endDate}` : ""}
            </p>
            <p>{item.description}</p>
          </article>
        ))}
        <h3>{t("onboarding.freelancer.education")}</h3>
        {p.education.map((item, index) => (
          <p key={index}>
            {item.qualification} · {item.institution}
          </p>
        ))}
        <h3>{t("onboarding.freelancer.certifications")}</h3>
        {p.certifications.map((item, index) => (
          <p key={index}>
            {item.name} · {item.issuer}
          </p>
        ))}
      </section>
      <section className="gw-flow-card">
        <h2>{t("profile.public.services")}</h2>
        {p.services.map((service) => (
          <p key={service.id}>
            <Link href={`/s/${service.slug}`}>{service.title}</Link>
          </p>
        ))}
      </section>
      <section className="gw-flow-card">
        <h2>{t("profile.public.reviews")}</h2>
        {p.reviews.length ? (
          <PublicReviews userId={p.user_id} />
        ) : (
          <p>{t("common.label.noReviewsYet")}</p>
        )}
      </section>
      {user?.status === "active" && user.id !== p.user_id && (
        <BoundReportBlockControls
          targetType="user"
          targetId={p.user_id}
          userId={p.user_id}
          name={p.display_name}
        />
      )}
    </main>
  );
}

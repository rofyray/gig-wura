import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { freelancerProfileDraftSchema } from "@gigwura/shared/schemas/profiles";
import { readBadges } from "@gigwura/server/kyc/access";
import { Badge } from "../../../components/profile/Badge";
import { PortfolioMedia } from "../../../components/profile/PublicIslands";
import { application_reason } from "@gigwura/shared/enums";
import {
  storagePathSchema,
  httpUrlSchema,
} from "@gigwura/shared/schemas/common";
import {
  serviceDraftSchema,
  requirementSchema,
} from "@gigwura/shared/schemas/marketplace";
import { storedTierSchema } from "@gigwura/server/services/validation";
import { createAdminQueues } from "@gigwura/server/admin/queues";
import { maskContactInfo } from "@gigwura/server/messaging/contactInfo";
import { withAdmin } from "../../../server/admin/context";
import {
  decideApplication,
  resolveIdentity,
  reviewCredential,
  moderateService,
  moderateJob,
} from "../../../server/admin/actions";
import { ReviewForm } from "./review-form";
import { AmountCell } from "./primitives";
function mediaUrl(bucket: string, path: string, prefix: string) {
  if (!storagePathSchema.safeParse(path).success || !path.startsWith(prefix))
    return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base
    ? `${base}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`
    : null;
}
export async function ApplicationDetail({
  id,
  superAdmin,
}: {
  id: string;
  superAdmin: boolean;
}) {
  const item = await withAdmin("moderation", (actor) =>
      createAdminQueues().application(actor, id),
    ),
    t = await getTranslations(),
    label = (key: string) => t(`admin.operations.${key}`);
  const profile = item.profile;
  const avatar = profile.avatarPath
    ? mediaUrl("avatars", profile.avatarPath, `${profile.id}/`)
    : null;
  return (
    <div className="admin-detail">
      <section aria-label={label("preview")}>
        <p className="admin-eyebrow">{label("preview")}</p>
        {avatar && (
          <img
            src={avatar}
            alt={profile.displayName}
            width={96}
            height={96}
            className="admin-avatar"
          />
        )}
        <h2>{profile.displayName}</h2>
        <div className="admin-tools">
          {readBadges(profile.badges).map((badge) => (
            <Badge
              key={badge.type}
              id={`admin-badge-${profile.id}-${badge.type}`}
              label={t(`common.badge.${badge.type}`)}
              explanation={t(`badges.explanations.${badge.type}`)}
              verified={badge.type === "verified_id"}
            />
          ))}
        </div>
        <p>{profile.headline}</p>
        <p className="admin-prose">{profile.bio}</p>
        <dl>
          <dt>{label("location")}</dt>
          <dd>
            {[
              profile.city,
              profile.region ? t(`common.region.${profile.region}`) : null,
            ]
              .filter(Boolean)
              .join(", ") || label("noValue")}
          </dd>
          <dt>{label("skills")}</dt>
          <dd>{profile.skills?.join(", ") || label("noValue")}</dd>
          <dt>{label("tools")}</dt>
          <dd>{profile.tools?.join(", ") || label("noValue")}</dd>
          <dt>{label("status")}</dt>
          <dd>{t(`status.application.${profile.status}`)}</dd>
        </dl>
        <h3>{t("profile.public.languages")}</h3>
        <ul>
          {freelancerProfileDraftSchema.shape.languages
            .safeParse(profile.languages)
            .data?.map((language) => (
              <li key={language.code}>
                {t(`common.language.${language.code}`)} ·{" "}
                {t.has(`common.languageLevel.${language.level}`)
                  ? t(`common.languageLevel.${language.level}`)
                  : language.level}
              </li>
            ))}
        </ul>
        {(
          [
            ["hourlyGuidePesewas", "hourly"],
            ["projectFromPesewas", "project"],
            ["monthlyFromPesewas", "monthly"],
          ] as const
        ).map(
          ([key, label]) =>
            profile[key] !== null && (
              <p key={key}>
                {t(`onboarding.freelancer.rates.${label}`)}{" "}
                <AmountCell amount={profile[key]} />
              </p>
            ),
        )}
        <h3>{label("portfolio")}</h3>
        {item.portfolio.map((work) => (
          <article key={work.id}>
            <h4>{work.title}</h4>
            <p>{work.description}</p>
            <PortfolioMedia
              title={work.title}
              media={(
                z
                  .array(
                    z.object({
                      path: storagePathSchema,
                      kind: z.enum(["image", "pdf"]),
                      thumb_path: storagePathSchema.optional(),
                    }),
                  )
                  .safeParse(work.media).data ?? []
              ).flatMap((media) => {
                const url = mediaUrl("portfolio", media.path, `${profile.id}/`);
                return url
                  ? [
                      {
                        url,
                        thumb:
                          mediaUrl(
                            "portfolio",
                            media.thumb_path ?? media.path,
                            `${profile.id}/`,
                          ) ?? url,
                        kind: media.kind,
                      },
                    ]
                  : [];
              })}
            />
            {httpUrlSchema.safeParse(work.link).success && (
              <a href={String(work.link)} target="_blank" rel="noreferrer">
                {t("profile.portfolio.link")}
              </a>
            )}
          </article>
        ))}
        <h3>{t("profile.public.experience")}</h3>
        {freelancerProfileDraftSchema.shape.experience
          .safeParse(profile.experience)
          .data?.map((entry, index) => (
            <article key={index}>
              <h4>{entry.title}</h4>
              <p>
                {entry.organisation} · {entry.startDate}
                {entry.endDate ? ` – ${entry.endDate}` : ""}
              </p>
              <p>{entry.description}</p>
            </article>
          ))}
        <h3>{t("onboarding.freelancer.education")}</h3>
        {freelancerProfileDraftSchema.shape.education
          .safeParse(profile.education)
          .data?.map((entry, index) => (
            <p key={index}>
              {entry.qualification} · {entry.institution}
            </p>
          ))}
        <h3>{t("onboarding.freelancer.certifications")}</h3>
        {freelancerProfileDraftSchema.shape.certifications
          .safeParse(profile.certifications)
          .data?.map((entry, index) => (
            <p key={index}>
              {entry.name} · {entry.issuer}
            </p>
          ))}
      </section>
      <section>
        <h3>{label("checks")}</h3>
        <p>{t(`status.kyc.${profile.kycStatus}`)}</p>
        {item.identity && <Checks checks={item.identity.checks} />}
        <p>
          {t("admin.operations.duplicateIdentity", {
            count: item.duplicates.identity,
          })}
        </p>
        <p>
          {t("admin.operations.duplicatePayout", {
            count: item.duplicates.payout,
          })}
        </p>
        <h3>{label("credentials")}</h3>
        {item.credentials.map((c) => (
          <p key={c.id}>
            {t(`credentials.body.${c.body}`)} ·{" "}
            {t(`admin.operations.${c.status}`)}
          </p>
        ))}
        <h3>{label("safety")}</h3>
        <ul>
          {item.safety.map((flag) => (
            <li key={flag.type}>
              {t.has(`admin.safetyFlags.${flag.type}`)
                ? t(`admin.safetyFlags.${flag.type}`)
                : label("safety")}{" "}
              · {flag.count}
            </li>
          ))}
        </ul>
        <p>
          {item.safety.length
            ? t("admin.operations.safetyEvents", {
                count: item.safety.reduce((sum, row) => sum + row.count, 0),
              })
            : label("noFlags")}
        </p>
      </section>
      {profile.status === "submitted" && (
        <>
          {profile.kycStatus !== "verified" && !superAdmin && (
            <p>{label("overrideHint")}</p>
          )}
          <ReviewForm
            kind="applications"
            id={id}
            decisions={
              profile.kycStatus === "verified" || superAdmin
                ? ["approved", "changes_requested", "rejected"]
                : ["changes_requested", "rejected"]
            }
            allowOverride={superAdmin && profile.kycStatus !== "verified"}
            codes={application_reason.map((value) => ({
              value,
              label: t(`application.reason.${value}`),
            }))}
            action={decideApplication}
          />
        </>
      )}
    </div>
  );
}
async function Checks({ checks }: { checks: Record<string, unknown> }) {
  const t = await getTranslations("admin.operations");
  return (
    <dl>
      {Object.entries(checks).map(([key, value]) => (
        <div className="admin-definition" key={key}>
          <dt>{t(key)}</dt>
          <dd>{t(String(value))}</dd>
        </div>
      ))}
    </dl>
  );
}
export async function VerificationDetail({
  id,
  kind,
}: {
  id: string;
  kind: "kyc" | "credentials";
}) {
  const item = await withAdmin("moderation", (actor) =>
      createAdminQueues().verification(actor, id, kind),
    ),
    t = await getTranslations(),
    label = (key: string) => t(`admin.operations.${key}`);
  if (item.kind === "kyc")
    return (
      <div className="admin-detail">
        <h2>{item.profileName}</h2>
        <dl>
          <dt>{label("verifiedName")}</dt>
          <dd>{item.verifiedName || label("noValue")}</dd>
          <dt>{label("maskedId")}</dt>
          <dd>{item.maskedIdNumber || label("noValue")}</dd>
          <dt>{label("attempt")}</dt>
          <dd>{item.attempt}</dd>
        </dl>
        <Checks checks={item.checks} />
        <p>
          {t("admin.operations.duplicateIdentity", {
            count: item.duplicates.identity,
          })}
        </p>
        <p>
          {t("admin.operations.duplicatePayout", {
            count: item.duplicates.payout,
          })}
        </p>
        {item.status === "manual_review" && (
          <ReviewForm
            kind="kyc"
            id={id}
            decisions={["verified", "failed"]}
            action={resolveIdentity}
          />
        )}
      </div>
    );
  const register =
    item.body === "ACCA"
      ? "https://www.accaglobal.com/gb/en/member/find-an-accountant/directory-of-member.html"
      : item.body === "ICAG"
        ? "https://www.icagh.org/members-in-good-standing/"
        : null;
  return (
    <div className="admin-detail">
      <h2>{item.profileName}</h2>
      <p>{t(`credentials.body.${item.body}`)}</p>
      <dl>
        <dt>{label("memberNumber")}</dt>
        <dd>{item.memberNumber}</dd>
        <dt>{label("practising")}</dt>
        <dd>{label(String(item.claimsPractisingLicence))}</dd>
      </dl>
      {register && (
        <p>
          <a href={register} target="_blank" rel="noreferrer">
            {label("register")}
          </a>
        </p>
      )}
      {item.evidencePath && (
        <p>
          <a
            href={`/admin/verification/evidence?id=${item.id}`}
            target="_blank"
            rel="noreferrer"
          >
            {label("evidence")}
          </a>
        </p>
      )}
      {item.status === "submitted" && (
        <ReviewForm
          kind="credentials"
          id={id}
          decisions={["verified", "rejected"]}
          defaultExpiry={`${new Date().getUTCFullYear()}-12-31`}
          practising={item.body === "ICAG" && item.claimsPractisingLicence}
          action={reviewCredential}
        />
      )}
    </div>
  );
}
export async function ServiceDetail({ id }: { id: string }) {
  const item = await withAdmin("moderation", (actor) =>
      createAdminQueues().service(actor, id),
    ),
    t = await getTranslations(),
    label = (key: string) => t(`admin.operations.${key}`);
  const tiers = z.array(storedTierSchema).safeParse(item.tiers),
    gallery = serviceDraftSchema.shape.gallery.safeParse(item.gallery),
    requirements = z.array(requirementSchema).safeParse(item.requirements),
    contact = maskContactInfo(`${item.title} ${item.description ?? ""}`, {
      hasContract: false,
    }).masked;
  return (
    <div className="admin-detail">
      <h2>{item.title}</h2>
      <p className="admin-prose">{item.description}</p>
      {contact && <p role="status">{label("contactFlag")}</p>}
      <div className="admin-gallery">
        {gallery.success &&
          gallery.data.map((media, index) => {
            const url = mediaUrl(
              "service-media",
              media.path,
              `${item.id}/${item.freelancerId}/`,
            );
            return url ? (
              <a key={media.path} href={url} target="_blank" rel="noreferrer">
                {media.kind === "image" ? (
                  <img
                    src={url}
                    alt={`${item.title} ${index + 1}`}
                    width={240}
                    height={160}
                  />
                ) : (
                  label("portfolio")
                )}
              </a>
            ) : null;
          })}
      </div>
      <h3>{label("tiers")}</h3>
      {tiers.success &&
        tiers.data.map((tier) => (
          <article className="admin-package" key={tier.key}>
            <h4>{tier.name}</h4>
            <p>{tier.summary}</p>
            <AmountCell amount={tier.price_pesewas} />
            <p>
              {t("admin.operations.deliveryDays", { days: tier.delivery_days })}
            </p>
            <ul>
              {tier.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </article>
        ))}
      <h3>{label("requirements")}</h3>
      {requirements.success &&
        requirements.data.map((requirement) => (
          <p key={requirement.id}>{requirement.prompt}</p>
        ))}
      {item.status === "pending_review" && (
        <ReviewForm
          kind="services"
          id={id}
          decisions={["published", "changes_requested"]}
          codes={[
            "contact_details",
            "unclear_scope",
            "wrong_category",
            "image_quality",
            "restricted",
            "prohibited",
          ].map((value) => ({
            value,
            label: t(`services.moderation.reason.${value}`),
          }))}
          action={moderateService}
        />
      )}
    </div>
  );
}

export async function JobDetail({ id }: { id: string }) {
  const { createAdminModeration } =
    await import("@gigwura/server/admin/moderation");
  const item = await withAdmin("moderation", (actor) =>
      createAdminModeration().job(actor, id),
    ),
    t = await getTranslations();
  return (
    <div className="admin-detail">
      <h2>{item.title}</h2>
      <p className="admin-prose">{item.description}</p>
      <p>{t(`status.job.${item.status}`)}</p>
      <p>{item.skills?.join(", ")}</p>
      {item.budgetMinPesewas !== null && (
        <AmountCell amount={item.budgetMinPesewas} />
      )}
      <span> — </span>
      {item.budgetMaxPesewas !== null && (
        <AmountCell amount={item.budgetMaxPesewas} />
      )}
      <p>
        {maskContactInfo(`${item.title} ${item.description ?? ""}`, {
          hasContract: false,
        }).masked
          ? t("admin.operations.contactFlag")
          : null}
      </p>
      {item.actionsAvailable ? (
        <ReviewForm
          kind="jobs"
          id={id}
          decisions={
            item.status === "open" ? ["keep", "close"] : ["open", "rejected"]
          }
          codes={[
            "contact_details",
            "unclear_scope",
            "wrong_category",
            "restricted",
            "prohibited",
          ].map((value) => ({
            value,
            label: t(`services.moderation.reason.${value}`),
          }))}
          action={moderateJob}
        />
      ) : (
        <p>{t("admin.operations.unavailable")}</p>
      )}
    </div>
  );
}

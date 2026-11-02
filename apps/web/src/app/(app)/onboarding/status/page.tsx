import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { loadOnboarding } from "@/components/onboarding/load";
import { z } from "zod";
export default async function Page() {
  const { freelancer: p } = await loadOnboarding();
  if (!p || p.applicationStatus === "draft") redirect("/onboarding/freelancer");
  const t = await getTranslations();
  const state =
    p.applicationStatus === "changes_requested"
      ? "changes"
      : p.applicationStatus;
  const details = z
    .object({
      reasons: z.array(z.string()).optional(),
      note: z.string().optional(),
    })
    .parse(p.application ?? {});
  return (
    <section className="gw-flow">
      <h1>{t(`application.${state}.title`)}</h1>
      <div className="gw-flow-card">
        <p>
          {t.rich(`application.${state}.body`, {
            hours: 48,
            link: (chunks) => <Link href="/support">{chunks}</Link>,
          })}
        </p>
        {details.reasons?.map((reason) => (
          <p key={reason}>{t(`application.reason.${reason}`)}</p>
        ))}
        {details.note && (
          <>
            <h2>{t("application.note")}</h2>
            <p>{details.note}</p>
          </>
        )}
        <div className="gw-flow-actions">
          {state === "changes" && (
            <Link
              href="/onboarding/freelancer"
              className="gw-button"
              data-tone="primary"
            >
              {t("common.action.edit")}
            </Link>
          )}
          {state === "approved" && (
            <Link href={`/f/${p.handle}`}>{t("profile.edit.viewPublic")}</Link>
          )}
          {["approved", "submitted"].includes(state) && (
            <Link
              href="/services/new"
              className="gw-button"
              data-tone="primary"
            >
              {t(
                state === "approved"
                  ? "application.approved.publish"
                  : "application.submitted.draftService",
              )}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

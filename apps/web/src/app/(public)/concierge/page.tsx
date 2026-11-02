import { headers } from "next/headers";
import { getT } from "@/lib/i18n";
import { PublicFrame } from "@/components/landing/PublicFrame";
import { ConciergeForm } from "@/components/concierge/ConciergeForm";
import { createRequestAction } from "@/server/concierge/actions";
import { getSessionUser } from "@/server/auth/session";
import { serviceTaxonomy } from "@gigwura/server/services/index";
import { publicMetadata } from "@/server/search/queries";
import { SupportLink } from "@/components/support/SupportLink";
export async function generateMetadata() {
  const t = await getT();
  return publicMetadata(
    t("concierge.title"),
    t("concierge.subtitle"),
    "/concierge",
  );
}
export default async function Page() {
  const t = await getT(),
    tax = await serviceTaxonomy(),
    user = await getSessionUser(),
    h = await headers();
  return (
    <PublicFrame>
      <div className="dis-concierge">
        <section className="dis-title">
          <h1>{t("concierge.title")}</h1>
          <p>{t("concierge.subtitle")}</p>
          <SupportLink />
        </section>
        <ConciergeForm
          action={createRequestAction}
          guest={!user}
          siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null}
          nonce={h.get("x-nonce") ?? ""}
          categories={tax.categories.map((c) => ({
            id: c.id,
            name: t(c.nameKey),
          }))}
        />
      </div>
    </PublicFrame>
  );
}

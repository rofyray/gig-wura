import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n";
import { PublicFrame } from "@/components/landing/PublicFrame";
import { getVerifiedAuthContext } from "@/server/auth/session";
import { withAuthContext } from "@gigwura/server/auth/context";
import { getConciergeRequest } from "@gigwura/server/concierge/index";
import { publicFreelancerCards } from "@gigwura/server/search/index";
import { FreelancerCard } from "@/components/search/Cards";
import { MessageButton } from "@/components/concierge/MessageButton";
import { ClaimRequest } from "@/components/concierge/ClaimRequest";
import {
  messageConciergeAction,
  claimConciergeAction,
} from "@/server/concierge/actions";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params,
    ctx = await getVerifiedAuthContext();
  if (!ctx) redirect(`/sign-in?next=${encodeURIComponent(`/concierge/${id}`)}`);
  const request = await withAuthContext(ctx, () =>
    getConciergeRequest(id, ctx.userId),
  ).catch(() => null);
  if (!request)
    return (
      <PublicFrame>
        <ClaimRequest id={id} claim={claimConciergeAction} />
      </PublicFrame>
    );
  const t = await getT();
  const people = await publicFreelancerCards(
    request.shortlist.map((s) => s.freelancerId),
  );
  return (
    <PublicFrame>
      <div className="dis-title">
        <h1>{t("concierge.shortlist.title")}</h1>
        <p>{t("concierge.shortlist.body", { need: request.need })}</p>
        <strong>{request.reference}</strong>
      </div>
      {!people.length && <p>{t("concierge.shortlist.empty")}</p>}
      <h2 className="gw-sr-only">{t("discover.browse.freelancers")}</h2>
      <div className="dis-grid">
        {people
          .filter((p) => p !== undefined)
          .map((p) => (
            <section key={p.id}>
              <FreelancerCard person={p} />
              <MessageButton
                id={id}
                freelancerId={p.id}
                action={messageConciergeAction}
              />
              <MessageButton
                id={id}
                freelancerId={p.id}
                action={messageConciergeAction}
                intent="offer"
              />
            </section>
          ))}
      </div>
    </PublicFrame>
  );
}

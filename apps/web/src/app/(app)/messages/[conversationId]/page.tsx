import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getTranslations } from "next-intl/server";
import { getDatabase, users, offers } from "@gigwura/db";
import { and, desc, eq, or } from "drizzle-orm";
import { requireParticipant } from "@gigwura/server/messaging/conversations";
import { listMessages } from "@gigwura/server/messaging/readState";
import { serviceConfig } from "@gigwura/server/services/index";
import { getSessionUser } from "@/server/auth/session";
import { WorkroomShell } from "@/components/workroom/shell";
import { Chat } from "@/components/messages/chat";
import { OfferCard } from "@/components/contracts/offer-card";
import { OfferComposer } from "@/components/contracts/offer-composer";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ conversationId: string }>;
  searchParams: Promise<{ conciergeRequestId?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const { conversationId } = await params;
  if (!z.uuid().safeParse(conversationId).success) notFound();
  const db = getDatabase(),
    t = await getTranslations(),
    c = await requireParticipant(db, user.id, conversationId).catch(() => null);
  if (!c) notFound();
  const other = c.userA === user.id ? c.userB : c.userA,
    [counterpart] = await db.select().from(users).where(eq(users.id, other)),
    messages = await listMessages(user.id, c.id),
    config = await serviceConfig(db);
  const context = z
      .object({
        jobId: z.uuid().optional(),
        serviceId: z.uuid().optional(),
        proposalId: z.uuid().optional(),
      })
      .safeParse(c.context),
    query = await searchParams,
    concierge = z.uuid().safeParse(query.conciergeRequestId);
  const sent = await db
    .select()
    .from(offers)
    .where(
      or(
        and(eq(offers.clientId, c.userA), eq(offers.freelancerId, c.userB)),
        and(eq(offers.clientId, c.userB), eq(offers.freelancerId, c.userA)),
      ),
    )
    .orderBy(desc(offers.createdAt))
    .limit(25);
  return (
    <WorkroomShell>
      <header className="workroom-heading">
        <h1>{counterpart?.displayName}</h1>
        {c.contractId && (
          <Link href={`/workroom/${c.contractId}`}>{t("nav.workroom")}</Link>
        )}
      </header>
      {context.success && context.data.jobId && (
        <Link href={`/j/${context.data.jobId}`}>{t("nav.jobs")}</Link>
      )}
      {context.success && context.data.serviceId && (
        <p className="workroom-meta">{t("nav.services")}</p>
      )}
      {c.kind === "pair" && (user.isFreelancer || concierge.success) && (
        <OfferComposer
          clientId={user.isFreelancer ? other : user.id}
          freelancerId={user.isFreelancer ? user.id : other}
          {...(context.success && context.data.serviceId
            ? { serviceId: context.data.serviceId }
            : {})}
          {...(concierge.success ? { conciergeRequestId: concierge.data } : {})}
          platformFeeBps={config.platformFeeBps}
          processingFeeBps={config.processingFeeBps}
          noticeDays={config.timers.retainer_notice_days}
        />
      )}
      {sent.map((offer) => (
        <OfferCard key={offer.id} offer={offer} userId={user.id} />
      ))}
      <Chat
        conversationId={c.id}
        contractId={c.contractId}
        userId={user.id}
        initial={messages}
      />
    </WorkroomShell>
  );
}

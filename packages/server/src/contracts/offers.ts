import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import {
  getDatabase,
  users,
  freelancerProfiles,
  clientProfiles,
  offers,
  contracts,
  milestones,
  proposals,
  jobs,
  services,
  conciergeRequests,
  type Transaction,
  type Database,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { z } from "zod";
import { clock } from "../clock";
import { serviceConfig, requireServiceCategory } from "../services";
import {
  isBlockedBetween,
  getOrCreatePairConversation,
  createContractConversation,
  postSystemMessage,
} from "../messaging";
import { createOfferFromProposalTx } from "../proposals/offers";
import { markProposalHired } from "../proposals";
import { markJobFilled } from "../jobs";
import { notify } from "../notify";
import { enqueueTask, cancelTasks } from "../scheduler";
import { addActivity } from "./common";
import {
  sendOfferSchema,
  validateTerms,
  dateOnly,
  dateFrom,
  shiftDays,
  cycleDates,
} from "./terms";
type Offer = typeof offers.$inferSelect;
async function parties(
  tx: Transaction,
  clientId: string,
  freelancerId: string,
) {
  if (clientId === freelancerId) throw new DomainError("FORBIDDEN");
  const people = await tx
    .select()
    .from(users)
    .where(
      and(
        eq(users.status, "active"),
        inArray(users.id, [clientId, freelancerId]),
      ),
    )
    .orderBy(users.id)
    .for("share");
  const client = people.find((p) => p.id === clientId),
    freelancer = people.find((p) => p.id === freelancerId);
  const [cp] = await tx
    .select()
    .from(clientProfiles)
    .where(eq(clientProfiles.userId, clientId));
  const [fp] = await tx
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, freelancerId));
  if (
    !client?.isClient ||
    !cp?.entityType ||
    !freelancer?.isFreelancer ||
    !fp?.published ||
    fp.applicationStatus !== "approved" ||
    fp.kycStatus !== "verified"
  )
    throw new DomainError("FORBIDDEN");
  if (await isBlockedBetween(clientId, freelancerId, tx))
    throw new DomainError("BLOCKED");
  return { client, freelancer, cp: { ...cp, entityType: cp.entityType }, fp };
}
async function context(
  tx: Transaction,
  offer: Pick<
    Offer,
    | "source"
    | "clientId"
    | "freelancerId"
    | "proposalId"
    | "jobId"
    | "serviceId"
    | "conciergeRequestId"
  >,
  fp: typeof freelancerProfiles.$inferSelect,
) {
  if (offer.source === "proposal") {
    const [job] = await tx.select().from(jobs).where(eq(jobs.id, offer.jobId!));
    const [proposal] = await tx
      .select()
      .from(proposals)
      .where(eq(proposals.id, offer.proposalId!));
    if (
      !job ||
      job.clientId !== offer.clientId ||
      job.status !== "open" ||
      !proposal ||
      proposal.jobId !== job.id ||
      proposal.freelancerId !== offer.freelancerId ||
      !["submitted", "shortlisted"].includes(proposal.status)
    )
      throw new DomainError("ILLEGAL_TRANSITION");
    await requireServiceCategory(
      tx,
      job.categoryId,
      job.subcategoryId,
      fp.badges,
    );
    return job.contractType;
  }
  if (offer.source === "concierge") {
    if (!offer.conciergeRequestId) throw new DomainError("FORBIDDEN");
    const [request] = await tx
      .select()
      .from(conciergeRequests)
      .where(eq(conciergeRequests.id, offer.conciergeRequestId))
      .for("share");
    const shortlist = z
      .array(z.object({ freelancerId: z.uuid() }))
      .parse(request?.shortlist ?? []);
    if (
      !request ||
      request.clientId !== offer.clientId ||
      !["sent", "hired"].includes(request.status) ||
      !shortlist.some((p) => p.freelancerId === offer.freelancerId)
    )
      throw new DomainError("FORBIDDEN");
  }
  if (offer.serviceId) {
    const [service] = await tx
      .select()
      .from(services)
      .where(eq(services.id, offer.serviceId));
    if (
      !service ||
      service.freelancerId !== offer.freelancerId ||
      service.status !== "published"
    )
      throw new DomainError("FORBIDDEN");
    await requireServiceCategory(
      tx,
      service.categoryId,
      service.subcategoryId,
      fp.badges,
    );
  }
}
async function pair(tx: Transaction, offer: Offer) {
  return getOrCreatePairConversation(
    offer.clientId,
    offer.freelancerId,
    {
      ...(offer.proposalId ? { proposalId: offer.proposalId } : {}),
      ...(offer.jobId ? { jobId: offer.jobId } : {}),
      ...(offer.serviceId ? { serviceId: offer.serviceId } : {}),
      ...(offer.conciergeRequestId
        ? { conciergeRequestId: offer.conciergeRequestId }
        : {}),
    },
    tx,
  );
}
export async function sendOffer(
  actorId: string,
  raw: unknown,
  db: Database | Transaction = getDatabase(),
) {
  const input = sendOfferSchema.parse(raw);
  return db.transaction(async (tx) => {
    const config = await serviceConfig(tx),
      terms = validateTerms(input.terms, config, dateOnly(clock.now()));
    if (input.source === "proposal") {
      const [ref] = await tx
        .select()
        .from(proposals)
        .where(eq(proposals.id, input.proposalId));
      if (!ref) throw new DomainError("FORBIDDEN");
      const identity = await parties(tx, actorId, ref.freelancerId);
      await context(
        tx,
        {
          source: "proposal",
          clientId: actorId,
          freelancerId: ref.freelancerId,
          proposalId: ref.id,
          jobId: ref.jobId,
          serviceId: null,
          conciergeRequestId: null,
        },
        identity.fp,
      );
      const result = await createOfferFromProposalTx(
        tx,
        ref.id,
        terms,
        actorId,
      );
      const [offer] = await tx
        .select()
        .from(offers)
        .where(eq(offers.id, result.offerId));
      return offer!;
    }
    const clientId = input.clientId,
      freelancerId =
        input.source === "custom_offer" ? actorId : input.freelancerId;
    if (actorId !== freelancerId && actorId !== clientId)
      throw new DomainError("FORBIDDEN");
    const identity = await parties(tx, clientId, freelancerId);
    const row = {
      clientId,
      freelancerId,
      createdBy:
        actorId === clientId ? ("client" as const) : ("freelancer" as const),
      source: input.source,
      terms,
      serviceId:
        input.source === "custom_offer" ? (input.serviceId ?? null) : null,
      conciergeRequestId:
        input.source === "concierge" ? input.conciergeRequestId : null,
      proposalId: null,
      jobId: null,
    };
    await context(tx, row, identity.fp);
    const [offer] = await tx
      .insert(offers)
      .values({
        ...row,
        expiresAt: shiftDays(clock.now(), config.timers.offer_expiry_days),
      })
      .returning();
    const conversation = await pair(tx, offer!);
    await postSystemMessage(tx, conversation.id, "offer_sent", {
      offerId: offer!.id,
      title: terms.title,
    });
    await enqueueTask(tx, "expire_offer", offer!.id, offer!.expiresAt);
    await notify(
      tx,
      actorId === clientId ? freelancerId : clientId,
      "offer_received",
      {
        offerId: offer!.id,
        conversationId: conversation.id,
        title: terms.title,
        name:
          actorId === clientId
            ? identity.client.displayName
            : identity.freelancer.displayName,
        date: offer!.expiresAt.toISOString(),
      },
    );
    return offer!;
  });
}
/** The job/proposal precede the offer, matching every P4 proposal mutation. */
async function lockOffer(tx: Transaction, id: string) {
  const [ref] = await tx
    .select()
    .from(offers)
    .where(eq(offers.id, z.uuid().parse(id)));
  if (!ref) throw new DomainError("FORBIDDEN");
  if (ref.jobId)
    await tx.select().from(jobs).where(eq(jobs.id, ref.jobId)).for("update");
  if (ref.proposalId)
    await tx
      .select()
      .from(proposals)
      .where(eq(proposals.id, ref.proposalId))
      .for("update");
  const [offer] = await tx
    .select()
    .from(offers)
    .where(eq(offers.id, id))
    .for("update");
  return offer!;
}
export async function acceptOffer(
  actorId: string,
  offerId: string,
  db: Database | Transaction = getDatabase(),
) {
  return db.transaction(async (tx) => {
    const offer = await lockOffer(tx, offerId);
    const recipient =
      offer.createdBy === "client" ? offer.freelancerId : offer.clientId;
    if (actorId !== recipient) throw new DomainError("FORBIDDEN");
    if (offer.status === "accepted" && offer.contractId)
      return { contractId: offer.contractId };
    if (offer.expiresAt <= clock.now()) throw new DomainError("OFFER_EXPIRED");
    if (offer.status !== "sent") throw new DomainError("ILLEGAL_TRANSITION");
    const { cp, fp, client, freelancer } = await parties(
        tx,
        offer.clientId,
        offer.freelancerId,
      ),
      kind = await context(tx, offer, fp),
      config = await serviceConfig(tx);
    const terms = validateTerms(offer.terms, config, dateOnly(clock.now()));
    if (kind && terms.type !== kind) throw new DomainError("VALIDATION");
    const dates =
      terms.type === "monthly"
        ? cycleDates(terms.monthly.firstCycleStartDate)
        : null;
    const [contract] = await tx
      .insert(contracts)
      .values({
        clientId: offer.clientId,
        freelancerId: offer.freelancerId,
        source: offer.source,
        jobId: offer.jobId,
        serviceId: offer.serviceId,
        offerId: offer.id,
        title: terms.title,
        description: terms.description,
        type: terms.type,
        state: "active",
        revisionsPerDelivery: terms.revisionsPerDelivery,
        platformFeeBps: config.platformFeeBps,
        processingFeeBps: config.processingFeeBps,
        configVersion: config.version,
        clientEntityType: cp.entityType,
        valuePesewas:
          terms.type === "monthly"
            ? terms.monthly.amountPesewas
            : terms.milestones.reduce((sum, m) => sum + m.amountPesewas, 0),
        startedAt: clock.now(),
        monthly:
          terms.type === "monthly"
            ? {
                amount_pesewas: terms.monthly.amountPesewas,
                deliverables: terms.monthly.deliverables,
                notice_days: terms.monthly.noticeDays,
                cycle_count: 1,
                next_cycle_start_date: dates!.next,
                paused_at: null,
                ends_after_cycle: null,
              }
            : null,
      })
      .returning();
    const rows: (typeof milestones.$inferInsert)[] =
      terms.type === "monthly"
        ? [
            {
              contractId: contract!.id,
              seq: 1,
              kind: "cycle",
              title: terms.title,
              amountPesewas: terms.monthly.amountPesewas,
              state: "awaiting_funding",
              cycleStart: dates!.start,
              cycleEnd: dates!.end,
              checklist: terms.monthly.deliverables.map((text) => ({
                text,
                done: false,
              })),
            },
          ]
        : terms.milestones.map((m, i) => ({
            contractId: contract!.id,
            seq: i + 1,
            kind: "milestone",
            title: m.title,
            description: m.description ?? null,
            amountPesewas: m.amountPesewas,
            dueDate: m.dueDate ?? null,
            state: i === 0 ? "awaiting_funding" : "scheduled",
          }));
    const created = await tx.insert(milestones).values(rows).returning();
    await tx
      .update(contracts)
      .set({ currentMilestoneId: created[0]!.id })
      .where(eq(contracts.id, contract!.id));
    if (dates)
      for (const day of [0, 7])
        await enqueueTask(
          tx,
          "remind_funding",
          created[0]!.id,
          shiftDays(dateFrom(dates.start), day),
          day + 1,
        );
    if (dates)
      await enqueueTask(
        tx,
        "open_cycle",
        contract!.id,
        shiftDays(dateFrom(dates.next), -3),
        2,
      );
    if (offer.proposalId) {
      await markProposalHired(tx, offer.proposalId);
      await markJobFilled(tx, offer.jobId!);
    }
    await tx
      .update(offers)
      .set({
        status: "accepted",
        contractId: contract!.id,
        respondedAt: clock.now(),
      })
      .where(and(eq(offers.id, offer.id), eq(offers.status, "sent")));
    await cancelTasks(tx, "expire_offer", offer.id, { skipLocked: true });
    const conversation = await createContractConversation(tx, contract!.id);
    await addActivity(tx, contract!.id, "contract_created", {
      id: actorId,
      role: actorId === offer.clientId ? "client" : "freelancer",
    });
    await postSystemMessage(tx, conversation.id, "contract_created", {
      title: terms.title,
      contractId: contract!.id,
    });
    const original = await pair(tx, offer);
    await postSystemMessage(tx, original.id, "offer_accepted", {
      offerId,
      contractId: contract!.id,
      title: terms.title,
    });
    for (const [uid, name] of [
      [offer.clientId, freelancer.displayName],
      [offer.freelancerId, client.displayName],
    ])
      await notify(tx, uid!, "contract_started", {
        contractId: contract!.id,
        title: terms.title,
        name: name!,
      });
    await notify(tx, offer.clientId, "milestone_awaiting_funding", {
      contractId: contract!.id,
      milestoneId: created[0]!.id,
      title: created[0]!.title,
      amount: created[0]!.amountPesewas,
    });
    return { contractId: contract!.id };
  });
}
async function respondOffer(
  actorId: string,
  offerId: string,
  status: "withdrawn" | "declined",
  reason: string,
  db: Database | Transaction,
) {
  return db.transaction(async (tx) => {
    const offer = await lockOffer(tx, offerId),
      creator =
        offer.createdBy === "client" ? offer.clientId : offer.freelancerId;
    if (
      (status === "withdrawn"
        ? creator
        : creator === offer.clientId
          ? offer.freelancerId
          : offer.clientId) !== actorId
    )
      throw new DomainError("FORBIDDEN");
    const [user] = await tx.select().from(users).where(eq(users.id, actorId));
    if (user?.status !== "active") throw new DomainError("SUSPENDED");
    if (offer.status === status) return;
    if (offer.status !== "sent") throw new DomainError("ILLEGAL_TRANSITION");
    await tx
      .update(offers)
      .set({ status, respondedAt: clock.now() })
      .where(eq(offers.id, offerId));
    await cancelTasks(tx, "expire_offer", offerId, { skipLocked: true });
    const conversation = await pair(tx, offer);
    await postSystemMessage(
      tx,
      conversation.id,
      status === "withdrawn" ? "offer_withdrawn" : "offer_declined",
      { offerId, reason },
    );
  });
}
export const withdrawOffer = (
  actorId: string,
  offerId: string,
  db: Database | Transaction = getDatabase(),
) => respondOffer(actorId, offerId, "withdrawn", "", db);
export const declineOffer = (
  actorId: string,
  offerId: string,
  reason: string,
  db: Database | Transaction = getDatabase(),
) =>
  respondOffer(
    actorId,
    offerId,
    "declined",
    z.string().trim().min(1).max(500).parse(reason),
    db,
  );
export async function expireOffer(tx: Transaction, offerId: string) {
  const offer = await lockOffer(tx, offerId);
  if (offer.status !== "sent" || offer.expiresAt > clock.now()) return;
  await tx
    .update(offers)
    .set({ status: "expired", respondedAt: clock.now() })
    .where(eq(offers.id, offerId));
  const conversation = await pair(tx, offer);
  await postSystemMessage(tx, conversation.id, "offer_expired", { offerId });
}
export { createOfferFromProposal } from "../proposals/offers";

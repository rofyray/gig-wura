import "server-only";
import { and, eq, gt } from "drizzle-orm";
import {
  users,
  offers,
  proposals,
  getDatabase,
  type Transaction,
} from "@gigwura/db";
import { offerTermsSchema } from "@gigwura/shared/schemas/contracts";
import { DomainError } from "@gigwura/shared/errors";
import { clock } from "../clock";
import { ownedJob, jobConfig, shiftedDate } from "../jobs/common";
import { touchJob } from "../jobs/service";
import { isBlockedBetween } from "../messaging/blocks";
import { notify } from "../notify";
import { enqueueTask } from "../scheduler/queue";
import { z } from "zod";
/** P4 adapter; P5 owns offer acceptance, contract creation and money movement. */
export async function createOfferFromProposalTx(
  tx: Transaction,
  proposalId: string,
  raw: unknown,
  clientId: string,
) {
  const terms = offerTermsSchema.parse(raw);
  const [reference] = await tx
    .select()
    .from(proposals)
    .where(eq(proposals.id, z.uuid().parse(proposalId)));
  if (!reference) throw new DomainError("FORBIDDEN");
  const job = await ownedJob(tx, clientId, reference.jobId);
  const [proposal] = await tx
    .select()
    .from(proposals)
    .where(eq(proposals.id, proposalId))
    .for("update");
  if (!proposal) throw new DomainError("FORBIDDEN");
  if (
    job.status !== "open" ||
    !["submitted", "shortlisted"].includes(proposal.status)
  )
    throw new DomainError("ILLEGAL_TRANSITION");
  if (terms.type !== job.contractType) throw new DomainError("VALIDATION");
  if (await isBlockedBetween(clientId, proposal.freelancerId, tx))
    throw new DomainError("BLOCKED");
  const config = await jobConfig(tx);
  const amounts =
    terms.type === "monthly"
      ? [terms.monthly.amountPesewas]
      : terms.milestones.map((m) => m.amountPesewas);
  if (
    amounts.some(
      (n) =>
        n < config.limits.min_milestone_pesewas ||
        n > config.limits.max_milestone_pesewas,
    )
  )
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const [existing] = await tx
    .select({ id: offers.id })
    .from(offers)
    .where(
      and(
        eq(offers.proposalId, proposalId),
        eq(offers.status, "sent"),
        gt(offers.expiresAt, clock.now()),
      ),
    )
    .limit(1);
  if (existing) return { offerId: existing.id };
  const expiresAt = shiftedDate(clock.now(), config.timers.offer_expiry_days);
  const [offer] = await tx
    .insert(offers)
    .values({
      clientId,
      freelancerId: proposal.freelancerId,
      createdBy: "client",
      source: "proposal",
      proposalId,
      jobId: job.id,
      terms,
      status: "sent",
      expiresAt,
    })
    .returning({ id: offers.id });
  await enqueueTask(tx, "expire_offer", offer!.id, expiresAt);
  await touchJob(tx, job.id);
  const [client] = await tx
    .select({ displayName: users.displayName })
    .from(users)
    .where(eq(users.id, clientId));
  await notify(tx, proposal.freelancerId, "offer_received", {
    name: client?.displayName ?? "",
    title: terms.title,
    date: expiresAt.toISOString(),
    offerId: offer!.id,
    jobId: job.id,
  });
  return { offerId: offer!.id };
}
export async function createOfferFromProposal(
  proposalId: string,
  terms: unknown,
  clientId: string,
) {
  return getDatabase().transaction((tx) =>
    createOfferFromProposalTx(tx, proposalId, terms, clientId),
  );
}

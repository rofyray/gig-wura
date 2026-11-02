import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  proposals,
  jobs,
  jobInvites,
  freelancerProfiles,
  proposalAllowances,
  safetyEvents,
  type Transaction,
} from "@gigwura/db";
import {
  proposalInputSchema,
  type ProposalInput,
} from "@gigwura/shared/schemas/marketplace";
import { decline_reason } from "@gigwura/shared/enums";
import { assertTransition } from "@gigwura/shared/state/proposal";
import { DomainError } from "@gigwura/shared/errors";
import { clock } from "../clock";
import { createKycService } from "../kyc/service";
import { notify } from "../notify";
import { maskContactInfo } from "../messaging/contactInfo";
import { isBlockedBetween } from "../messaging/blocks";
import { getOrCreatePairConversation } from "../messaging/conversations";
import { activeUser, jobConfig, lockedJob, monthPeriod } from "../jobs/common";
import { touchJob } from "../jobs/service";
import { validateJobAttachments } from "../jobs/attachments";
import { proposalPricing } from "./pricing";

async function proposalValues(
  tx: Transaction,
  freelancerId: string,
  input: ProposalInput,
) {
  const config = await jobConfig(tx);
  const masked = maskContactInfo(input.coverLetter, { hasContract: false });
  // Masking must not break the persisted minimum cover-letter constraint.
  if (masked.text.length < 50) throw new DomainError("VALIDATION");
  if (
    input.attachments.some(
      (a) => !a.path.startsWith(`${input.jobId}/${freelancerId}/`),
    )
  )
    throw new DomainError("FORBIDDEN");
  await validateJobAttachments(
    tx,
    input.jobId,
    freelancerId,
    input.attachments,
  );
  if (masked.masked)
    await tx.insert(safetyEvents).values({
      type: "contact_info_masked",
      userId: freelancerId,
      refs: { job_id: input.jobId },
      detail: { kinds: masked.matches, surface: "proposal" },
    });
  return {
    coverLetter: masked.text,
    timelineDays: input.timelineDays,
    attachments: input.attachments,
    ...proposalPricing(
      input.pricing,
      config.limits.min_milestone_pesewas,
      config.limits.max_milestone_pesewas,
      config.platformFeeBps,
    ),
  };
}
export async function submitProposal(
  tx: Transaction,
  freelancerId: string,
  raw: unknown,
) {
  const parsed = proposalInputSchema.safeParse(raw);
  if (!parsed.success) throw new DomainError("VALIDATION");
  const input = parsed.data;
  const job = await lockedJob(tx, input.jobId);
  if (job.status !== "open") throw new DomainError("ILLEGAL_TRANSITION");
  if (job.clientId === freelancerId) throw new DomainError("FORBIDDEN");
  if (job.proposalCount >= job.proposalCap)
    throw new DomainError("JOB_PROPOSAL_CAP_REACHED");
  const user = await activeUser(tx, freelancerId, "freelancer");
  const [profile] = await tx
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, freelancerId));
  if (!profile?.published) throw new DomainError("FORBIDDEN");
  if (await isBlockedBetween(freelancerId, job.clientId, tx))
    throw new DomainError("BLOCKED");
  await createKycService({ db: tx }).assertSubcategoryAllowed(
    freelancerId,
    job.subcategoryId,
  );
  const [invite] = await tx
    .select()
    .from(jobInvites)
    .where(
      and(
        eq(jobInvites.jobId, job.id),
        eq(jobInvites.freelancerId, freelancerId),
      ),
    );
  if (job.visibility === "invite_only" && !invite)
    throw new DomainError("FORBIDDEN");
  if (input.pricing.kind !== job.contractType)
    throw new DomainError("VALIDATION");
  const [existing] = await tx
    .select({ id: proposals.id })
    .from(proposals)
    .where(
      and(
        eq(proposals.jobId, job.id),
        eq(proposals.freelancerId, freelancerId),
      ),
    );
  if (existing) throw new DomainError("ILLEGAL_TRANSITION");
  const values = await proposalValues(tx, freelancerId, input);
  if (!invite) {
    const config = await jobConfig(tx),
      period = monthPeriod();
    await tx
      .insert(proposalAllowances)
      .values({
        userId: freelancerId,
        period,
        limit: config.limits.proposal_monthly_allowance,
      })
      .onConflictDoNothing();
    const [allowance] = await tx
      .select()
      .from(proposalAllowances)
      .where(
        and(
          eq(proposalAllowances.userId, freelancerId),
          eq(proposalAllowances.period, period),
        ),
      )
      .for("update");
    if (!allowance || allowance.used >= allowance.limit)
      throw new DomainError("PROPOSAL_ALLOWANCE_EXCEEDED");
    await tx
      .update(proposalAllowances)
      .set({ used: allowance.used + 1 })
      .where(
        and(
          eq(proposalAllowances.userId, freelancerId),
          eq(proposalAllowances.period, period),
        ),
      );
  }
  const [proposal] = await tx
    .insert(proposals)
    .values({
      ...values,
      jobId: job.id,
      clientId: job.clientId,
      freelancerId,
      freelancerSnapshot: {
        display_name: user.displayName,
        handle: profile.handle,
        avatar_path: user.avatarPath,
        region: profile.region,
        badges: profile.badges,
      },
    })
    .returning();
  await tx
    .update(jobs)
    .set({ proposalCount: job.proposalCount + 1, updatedAt: clock.now() })
    .where(eq(jobs.id, job.id));
  await notify(tx, job.clientId, "proposal_received", {
    name: user.displayName,
    job: job.title,
    jobId: job.id,
    proposalId: proposal!.id,
  });
  return proposal!;
}

async function lockProposal(tx: Transaction, proposalId: string) {
  z.uuid().parse(proposalId);
  // Always lock job before proposal, including P5 acceptance, to match close/submit.
  const [ref] = await tx
    .select({ jobId: proposals.jobId })
    .from(proposals)
    .where(eq(proposals.id, proposalId));
  if (!ref) throw new DomainError("FORBIDDEN");
  const job = await lockedJob(tx, ref.jobId);
  const [proposal] = await tx
    .select()
    .from(proposals)
    .where(eq(proposals.id, proposalId))
    .for("update");
  if (!proposal) throw new DomainError("FORBIDDEN");
  return { job, proposal };
}
async function transition(
  tx: Transaction,
  proposalId: string,
  to: "shortlisted" | "declined" | "withdrawn" | "hired",
  userId?: string,
  reason?: (typeof decline_reason)[number],
) {
  const { job, proposal } = await lockProposal(tx, proposalId);
  if (job.status !== "open") throw new DomainError("ILLEGAL_TRANSITION");
  if (userId) {
    const owner = to === "withdrawn" ? proposal.freelancerId : job.clientId;
    if (owner !== userId) throw new DomainError("FORBIDDEN");
    await activeUser(tx, userId);
  }
  assertTransition(proposal.status, to);
  const [updated] = await tx
    .update(proposals)
    .set({
      status: to,
      updatedAt: clock.now(),
      ...(reason ? { declineReason: reason } : {}),
    })
    .where(
      and(eq(proposals.id, proposalId), eq(proposals.status, proposal.status)),
    )
    .returning();
  if (!updated) throw new DomainError("ILLEGAL_TRANSITION");
  if (to !== "withdrawn") {
    await touchJob(tx, job.id);
    await notify(tx, proposal.freelancerId, "proposal_status", {
      jobId: job.id,
      proposalId,
      status: to,
      reason: reason ?? "",
      job: job.title,
    });
  }
  return updated;
}
export async function shortlistProposal(
  tx: Transaction,
  clientId: string,
  proposalId: string,
) {
  return transition(tx, proposalId, "shortlisted", clientId);
}
export async function declineProposal(
  tx: Transaction,
  clientId: string,
  proposalId: string,
  reason: (typeof decline_reason)[number],
) {
  return transition(
    tx,
    proposalId,
    "declined",
    clientId,
    z.enum(decline_reason).parse(reason),
  );
}
export async function withdrawProposal(
  tx: Transaction,
  freelancerId: string,
  proposalId: string,
) {
  return transition(tx, proposalId, "withdrawn", freelancerId);
}
export async function markProposalHired(tx: Transaction, proposalId: string) {
  return transition(tx, proposalId, "hired");
}
export async function editProposal(
  tx: Transaction,
  freelancerId: string,
  proposalId: string,
  raw: unknown,
) {
  const input = proposalInputSchema.parse(raw),
    { job, proposal } = await lockProposal(tx, proposalId);
  if (proposal.freelancerId !== freelancerId || input.jobId !== job.id)
    throw new DomainError("FORBIDDEN");
  await activeUser(tx, freelancerId, "freelancer");
  if (
    job.status !== "open" ||
    !["submitted", "shortlisted"].includes(proposal.status)
  )
    throw new DomainError("ILLEGAL_TRANSITION");
  if (input.pricing.kind !== job.contractType)
    throw new DomainError("VALIDATION");
  const [updated] = await tx
    .update(proposals)
    .set({
      ...(await proposalValues(tx, freelancerId, input)),
      updatedAt: clock.now(),
    })
    .where(
      and(eq(proposals.id, proposalId), eq(proposals.status, proposal.status)),
    )
    .returning();
  return updated!;
}
export async function messageProposal(
  tx: Transaction,
  clientId: string,
  proposalId: string,
) {
  const { job, proposal } = await lockProposal(tx, proposalId);
  if (job.clientId !== clientId) throw new DomainError("FORBIDDEN");
  await activeUser(tx, clientId, "client");
  if (await isBlockedBetween(clientId, proposal.freelancerId, tx))
    throw new DomainError("BLOCKED");
  await touchJob(tx, job.id);
  return getOrCreatePairConversation(
    clientId,
    proposal.freelancerId,
    { jobId: job.id, proposalId },
    tx,
  );
}

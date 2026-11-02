import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  jobs,
  proposals,
  jobInvites,
  clientProfiles,
  freelancerProfiles,
  templates,
  payments,
  type Transaction,
} from "@gigwura/db";
import { jobDraftSchema } from "@gigwura/shared/schemas/marketplace";
import { DomainError } from "@gigwura/shared/errors";
import { assertTransition } from "@gigwura/shared/state/job";
import { clock } from "../clock";
import { maskContactInfo } from "../messaging/contactInfo";
import { isBlockedBetween } from "../messaging/blocks";
import { notify } from "../notify";
import { enqueueTask } from "../scheduler/queue";
import { requireAdminScope } from "../auth/admin";
import { writeAudit } from "../admin/action";
import { jobDraftFromRow } from "./draft";
import { validateJobAttachments } from "./attachments";
import {
  activeUser,
  jobConfig,
  lockedJob,
  ownedJob,
  shiftedDate,
  validCategory,
} from "./common";

export async function saveJobDraft(
  tx: Transaction,
  clientId: string,
  raw: unknown,
  jobId?: string,
) {
  const parsed = jobDraftSchema.safeParse(raw);
  if (!parsed.success) throw new DomainError("VALIDATION");
  const input = parsed.data;
  if (jobId) {
    const job = await ownedJob(tx, clientId, jobId);
    if (job.status !== "draft") throw new DomainError("ILLEGAL_TRANSITION");
  } else await activeUser(tx, clientId, "client");
  const config = await jobConfig(tx);
  await validCategory(tx, input.categoryId, input.subcategoryId);
  if (
    input.budgetMinPesewas < config.limits.min_milestone_pesewas ||
    input.budgetMaxPesewas > config.limits.max_milestone_pesewas
  )
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  if (input.templateId) {
    const [template] = await tx
      .select({ id: templates.id })
      .from(templates)
      .where(
        and(eq(templates.id, input.templateId), eq(templates.kind, "job")),
      );
    if (!template) throw new DomainError("VALIDATION");
  }
  // Private objects must belong to this job. Draft creation precedes uploads.
  if (input.attachments.some((a) => !jobId || !a.path.startsWith(`${jobId}/`)))
    throw new DomainError("FORBIDDEN");
  if (jobId)
    await validateJobAttachments(tx, jobId, clientId, input.attachments);
  const values = {
    ...input,
    // This is a full draft replacement; Drizzle omits undefined update values.
    startBy: input.startBy ?? null,
    durationDays: input.durationDays ?? null,
    locationRegion: input.locationRegion ?? null,
    templateId: input.templateId ?? null,
    updatedAt: clock.now(),
    lastClientActivityAt: clock.now(),
  };
  const [saved] = jobId
    ? await tx
        .update(jobs)
        .set(values)
        .where(and(eq(jobs.id, jobId), eq(jobs.status, "draft")))
        .returning()
    : await tx
        .insert(jobs)
        .values({ ...values, clientId })
        .returning();
  if (!saved) throw new DomainError("ILLEGAL_TRANSITION");
  return saved;
}

export async function touchJob(tx: Transaction, jobId: string) {
  const now = clock.now();
  await tx
    .update(jobs)
    .set({ lastClientActivityAt: now, updatedAt: now })
    .where(eq(jobs.id, jobId));
  // Existing tasks check current activity before acting; never cancel a row locked by a sweeper.
  const config = await jobConfig(tx);
  await enqueueTask(
    tx,
    "stale_job_nudge",
    jobId,
    shiftedDate(now, config.timers.job_stale_days),
    now.getTime(),
  );
}

export async function submitJob(
  tx: Transaction,
  clientId: string,
  jobId: string,
) {
  const job = await ownedJob(tx, clientId, jobId);
  assertTransition(job.status, "pending_review");
  // Drafts may also be written through RLS: revalidate every publication boundary.
  let draft;
  try {
    draft = jobDraftFromRow(job);
  } catch {
    throw new DomainError("VALIDATION");
  }
  await saveJobDraft(tx, clientId, draft, jobId);
  const description = job.description ?? "";
  if (maskContactInfo(description, { hasContract: false }).masked)
    throw new DomainError("VALIDATION");
  const scam =
    /(?:pay|send|deposit)\s+(?:an?\s+)?(?:registration|application|security|training)\s+fee|guaranteed\s+(?:investment|crypto)\s+returns/i.test(
      description,
    );
  const [updated] = await tx
    .update(jobs)
    .set({
      status: "pending_review",
      lastClientActivityAt: clock.now(),
      updatedAt: clock.now(),
    })
    .where(and(eq(jobs.id, jobId), eq(jobs.status, "draft")))
    .returning();
  if (!updated) throw new DomainError("ILLEGAL_TRANSITION");
  if (scam) {
    const [rejected] = await tx
      .update(jobs)
      .set({
        status: "rejected",
        moderation: { reason_codes: ["suspicious_request"], automatic: true },
        updatedAt: clock.now(),
      })
      .where(and(eq(jobs.id, jobId), eq(jobs.status, "pending_review")))
      .returning();
    return rejected!;
  }
  const user = await activeUser(tx, clientId, "client");
  const [payment] = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.clientId, clientId), eq(payments.status, "success")))
    .limit(1);
  if (user.phoneVerifiedAt && payment)
    return openApprovedJob(tx, updated, {
      automatic: true,
      review_required: true,
    });
  await notify(tx, clientId, "job_status", {
    jobId,
    job: job.title,
    status: "pending_review",
    note: "",
  });
  return updated;
}

async function openApprovedJob(
  tx: Transaction,
  job: typeof jobs.$inferSelect,
  moderation: Record<string, unknown>,
) {
  const config = await jobConfig(tx);
  const user = await activeUser(tx, job.clientId, "client");
  const [client] = await tx
    .select()
    .from(clientProfiles)
    .where(eq(clientProfiles.userId, job.clientId));
  const [updated] = await tx
    .update(jobs)
    .set({
      status: "open",
      proposalCap: config.limits.proposal_cap_per_job,
      clientSnapshot: {
        display_name: user.displayName,
        region: client?.region ?? null,
        verified_phone: !!user.phoneVerifiedAt,
        verified_payment: true,
      },
      moderation,
      publishedAt: clock.now(),
      lastClientActivityAt: clock.now(),
      updatedAt: clock.now(),
    })
    .where(and(eq(jobs.id, job.id), eq(jobs.status, "pending_review")))
    .returning();
  if (!updated) throw new DomainError("ILLEGAL_TRANSITION");
  await touchJob(tx, job.id);
  await notify(tx, job.clientId, "job_status", {
    jobId: job.id,
    job: job.title,
    status: "open",
    note: "",
  });
  return updated;
}

export async function moderateJob(
  tx: Transaction,
  adminId: string,
  jobId: string,
  decision: "open" | "rejected",
  reasonCodes: string[] = [],
  note = "",
) {
  z.enum(["open", "rejected"]).parse(decision);
  z.array(z.string().max(100)).max(10).parse(reasonCodes);
  z.string().max(2000).parse(note);
  const scopes = await requireAdminScope(adminId, "moderation", tx);
  const job = await lockedJob(tx, jobId);
  assertTransition(job.status, decision);
  const config = await jobConfig(tx);
  const user = await activeUser(tx, job.clientId, "client");
  const [client] = await tx
    .select()
    .from(clientProfiles)
    .where(eq(clientProfiles.userId, job.clientId));
  const [updated] = await tx
    .update(jobs)
    .set({
      status: decision,
      proposalCap: config.limits.proposal_cap_per_job,
      clientSnapshot: {
        display_name: user.displayName,
        region: client?.region ?? null,
        verified_phone: client?.verifiedPhone ?? false,
        verified_payment: client?.verifiedPayment ?? false,
      },
      moderation: { reason_codes: reasonCodes, note },
      publishedAt: decision === "open" ? clock.now() : null,
      lastClientActivityAt: clock.now(),
      updatedAt: clock.now(),
    })
    .where(and(eq(jobs.id, jobId), eq(jobs.status, "pending_review")))
    .returning();
  if (!updated) throw new DomainError("ILLEGAL_TRANSITION");
  if (decision === "open") await touchJob(tx, jobId);
  await writeAudit(
    tx,
    { adminId, scopes },
    "job.moderate",
    { table: "jobs", id: jobId },
    { status: job.status },
    { status: decision, reasonCodes },
    note,
  );
  await notify(tx, job.clientId, "job_status", {
    jobId,
    job: job.title,
    status: decision,
    note,
  });
  return updated;
}

/** Reviews D-020 auto-open jobs without adding an illegal open → rejected edge. */
export async function reviewPublishedJob(
  tx: Transaction,
  jobId: string,
  decision: "keep" | "close",
  reasonCodes: string[],
  note: string,
  adminId: string,
) {
  z.enum(["keep", "close"]).parse(decision);
  z.array(z.string().max(100)).max(10).parse(reasonCodes);
  z.string().max(2000).parse(note);
  const scopes = await requireAdminScope(adminId, "moderation", tx);
  const job = await lockedJob(tx, jobId);
  const moderation = z
    .record(z.string(), z.unknown())
    .catch({})
    .parse(job.moderation);
  if (job.status !== "open" || moderation.review_required !== true)
    throw new DomainError("ILLEGAL_TRANSITION");
  if (decision === "close") await endJob(tx, jobId, "closed");
  const [reviewed] = await tx
    .update(jobs)
    .set({
      moderation: {
        ...moderation,
        review_required: false,
        review_decision: decision,
        reason_codes: reasonCodes,
        note,
        reviewed_at: clock.now().toISOString(),
      },
      updatedAt: clock.now(),
    })
    .where(eq(jobs.id, jobId))
    .returning();
  await writeAudit(
    tx,
    { adminId, scopes },
    "job.review_published",
    { table: "jobs", id: jobId },
    { status: job.status, review_required: true },
    { status: reviewed!.status, review_required: false, decision, reasonCodes },
    note,
  );
  return reviewed!;
}

export async function endJob(
  tx: Transaction,
  jobId: string,
  status: "closed" | "filled" | "cancelled",
  expired = false,
) {
  const job = await lockedJob(tx, jobId);
  assertTransition(job.status, status);
  const [updated] = await tx
    .update(jobs)
    .set({
      status,
      closedAt: clock.now(),
      updatedAt: clock.now(),
      ...(expired ? {} : { lastClientActivityAt: clock.now() }),
    })
    .where(and(eq(jobs.id, jobId), eq(jobs.status, "open")))
    .returning();
  if (!updated) throw new DomainError("ILLEGAL_TRANSITION");
  const closed = await tx
    .update(proposals)
    .set({ status: "closed", updatedAt: clock.now() })
    .where(
      and(
        eq(proposals.jobId, jobId),
        inArray(proposals.status, ["submitted", "shortlisted"]),
      ),
    )
    .returning();
  for (const proposal of closed)
    await notify(tx, proposal.freelancerId, "proposal_status", {
      jobId,
      proposalId: proposal.id,
      status: "closed",
      reason: expired ? "job_expired" : "job_closed",
      job: job.title,
    });
  await notify(tx, job.clientId, "job_status", {
    jobId,
    job: job.title,
    status,
    note: "",
  });
  return updated;
}
export async function markJobFilled(tx: Transaction, jobId: string) {
  return endJob(tx, jobId, "filled");
}
export async function closeJob(
  tx: Transaction,
  clientId: string,
  jobId: string,
) {
  await ownedJob(tx, clientId, jobId);
  return endJob(tx, jobId, "closed");
}
export async function cancelJob(
  tx: Transaction,
  clientId: string,
  jobId: string,
) {
  await ownedJob(tx, clientId, jobId);
  return endJob(tx, jobId, "cancelled");
}
export async function keepJobOpen(
  tx: Transaction,
  clientId: string,
  jobId: string,
) {
  const job = await ownedJob(tx, clientId, jobId);
  if (job.status !== "open") throw new DomainError("ILLEGAL_TRANSITION");
  await touchJob(tx, jobId);
}

export async function inviteToJob(
  tx: Transaction,
  clientId: string,
  jobId: string,
  freelancerId: string,
  source: "client" | "concierge" = "client",
) {
  z.uuid().parse(freelancerId);
  z.enum(["client", "concierge"]).parse(source);
  const job = await ownedJob(tx, clientId, jobId);
  if (job.status !== "open") throw new DomainError("ILLEGAL_TRANSITION");
  if (clientId === freelancerId) throw new DomainError("FORBIDDEN");
  await activeUser(tx, freelancerId, "freelancer");
  const [profile] = await tx
    .select({ published: freelancerProfiles.published })
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, freelancerId));
  if (!profile?.published) throw new DomainError("FORBIDDEN");
  if (await isBlockedBetween(clientId, freelancerId, tx))
    throw new DomainError("BLOCKED");
  const [inserted] = await tx
    .insert(jobInvites)
    .values({ jobId, freelancerId, invitedBy: clientId, source })
    .onConflictDoNothing()
    .returning();
  if (inserted)
    await notify(tx, freelancerId, "job_invited", { jobId, job: job.title });
  await touchJob(tx, jobId);
  return { invited: true };
}

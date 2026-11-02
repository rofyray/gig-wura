import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import {
  disputes,
  contractRequests,
  contracts,
  milestones,
  scheduledTasks,
  getDatabase,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { z } from "zod";
import { clock } from "../clock";
import { heldAmount } from "../securepay/records";
import { applyDisputeSplit } from "../securepay/release";
import {
  cancelTasks,
  enqueueTask,
  registerTaskHandler,
  type TaskHandler,
} from "../scheduler/queue";
import { requireAdminScope } from "../auth/admin";
import {
  active,
  participant,
  lockContract,
  quota,
  trustConfig,
  DAY,
  event,
  notifyBoth,
  audit,
  type Connection,
} from "../trust/common";
import { advanceContract } from "../contracts/index";
import { validateEvidence } from "./uploads";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
export const reasons = [
  "not_delivered",
  "not_as_agreed",
  "no_response",
  "changed_plans",
  "mutual",
  "other",
] as const;
export const openDisputeSchema = z.strictObject({
  contractId: z.uuid(),
  milestoneId: z.uuid(),
  requestId: z.uuid().optional(),
  reasonCode: z.enum(reasons),
  statement: z.string().trim().min(50).max(3000),
  evidence: z.array(attachmentSchema).max(10).default([]),
});
export type OpenDisputeInput = z.infer<typeof openDisputeSchema>;
export async function openDisputeInTx(
  tx: Transaction,
  userId: string,
  data: OpenDisputeInput,
  escalation: false | "timeout" | "declined" = false,
) {
  const escalated = escalation === "timeout";
  const { contract: c, milestones: rows } = await lockContract(
    tx,
    data.contractId,
  );
  const againstId = participant(c, userId),
    m = rows.find((r) => r.id === data.milestoneId);
  if (
    !m ||
    !["active", "paused", "in_dispute"].includes(c.state) ||
    ![
      "funded",
      "submitted",
      "revision_requested",
      "partially_refunded",
    ].includes(m.state)
  )
    throw new DomainError("ILLEGAL_TRANSITION");
  if (
    (
      await tx
        .select({ id: disputes.id })
        .from(disputes)
        .where(eq(disputes.milestoneId, m.id))
    ).length
  )
    throw new DomainError("ILLEGAL_TRANSITION");
  if (data.requestId) {
    const [r] = await tx
      .select()
      .from(contractRequests)
      .where(eq(contractRequests.id, data.requestId))
      .for("update");
    if (
      !r ||
      r.contractId !== c.id ||
      (r.milestoneId && r.milestoneId !== m.id) ||
      r.requestedBy !== userId ||
      !(
        escalation === "timeout"
          ? ["open", "escalated"]
          : escalation === "declined"
            ? ["declined", "escalated"]
            : ["declined"]
      ).includes(r.status)
    )
      throw new DomainError("FORBIDDEN");
  }
  const amount = await heldAmount(tx, m.id);
  if (amount <= 0) throw new DomainError("ILLEGAL_TRANSITION");
  const { timers } = await trustConfig(tx),
    now = clock.now(),
    id = randomUUID();
  // Initial uploads are added after creation: storage RLS requires an existing dispute.
  if (data.evidence.length) throw new DomainError("VALIDATION");
  const [d] = await tx
    .insert(disputes)
    .values({
      id,
      contractId: c.id,
      milestoneId: m.id,
      requestId: data.requestId ?? null,
      openedBy: userId,
      againstId,
      reasonCode: data.reasonCode,
      statement: data.statement,
      amountPesewas: amount,
      state: escalated ? "under_review" : "awaiting_response",
      targetDecisionAt: new Date(
        now.getTime() + timers.dispute_decision_target_days * DAY,
      ),
      response: escalated ? { note: "no_response_from_counterparty" } : null,
    })
    .returning();
  await tx
    .update(milestones)
    .set({ state: "in_dispute", autoApproveAt: null })
    .where(eq(milestones.id, m.id));
  await tx
    .update(contracts)
    .set({ state: "in_dispute", updatedAt: now })
    .where(eq(contracts.id, c.id));
  for (const type of [
    "auto_approve",
    "remind_approval",
    "remind_funding",
  ] as const)
    await cancelTasks(tx, type, m.id, { skipLocked: true });
  if (data.requestId)
    await tx
      .update(contractRequests)
      .set({ status: "escalated", disputeId: id })
      .where(eq(contractRequests.id, data.requestId));
  // A direct dispute supersedes open requests on this milestone; none may later accept.
  await tx
    .update(contractRequests)
    .set({ status: "escalated", disputeId: id })
    .where(
      and(
        eq(contractRequests.contractId, c.id),
        eq(contractRequests.milestoneId, m.id),
        eq(contractRequests.status, "open"),
      ),
    );
  if (!escalated)
    await enqueueTask(
      tx,
      "dispute_response_deadline",
      id,
      new Date(now.getTime() + timers.response_window_days * DAY),
    );
  await event(tx, c, "dispute_opened", userId, {
    disputeId: id,
    milestoneId: m.id,
  });
  await notifyBoth(tx, c, "dispute_update", { disputeId: id, state: d!.state });
  return d!;
}
export async function openDispute(
  userId: string,
  input: unknown,
  db: Connection = getDatabase(),
) {
  const data = openDisputeSchema.parse(input);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    await quota(tx, userId, "disputes", 3);
    return openDisputeInTx(tx, userId, data);
  });
}
async function lockDispute(tx: Transaction, id: string) {
  const [ref] = await tx
    .select({ contractId: disputes.contractId })
    .from(disputes)
    .where(eq(disputes.id, id));
  if (!ref) throw new DomainError("FORBIDDEN");
  const locked = await lockContract(tx, ref.contractId);
  const [d] = await tx
    .select()
    .from(disputes)
    .where(eq(disputes.id, id))
    .for("update");
  if (!d) throw new DomainError("FORBIDDEN");
  return { ...locked, dispute: d };
}
const responseSchema = z.strictObject({
  statement: z.string().trim().min(50).max(3000),
  evidence: z.array(attachmentSchema).max(10).default([]),
});
export async function respondDispute(
  userId: string,
  id: string,
  input: unknown,
  db: Connection = getDatabase(),
) {
  const data = responseSchema.parse(input);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    const { contract: c, dispute: d } = await lockDispute(
      tx,
      z.uuid().parse(id),
    );
    if (d.againstId !== userId) throw new DomainError("FORBIDDEN");
    if (d.state !== "awaiting_response")
      throw new DomainError("ILLEGAL_TRANSITION");
    const [deadline] = await tx
      .select({ at: scheduledTasks.runAt })
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.type, "dispute_response_deadline"),
          eq(scheduledTasks.refId, d.id),
        ),
      )
      .limit(1);
    if (!deadline || clock.now() >= deadline.at)
      throw new DomainError("ILLEGAL_TRANSITION");
    await validateEvidence(tx, userId, id, data.evidence);
    await tx
      .update(disputes)
      .set({
        response: { ...data, at: clock.now().toISOString() },
        state: "under_review",
        updatedAt: clock.now(),
      })
      .where(eq(disputes.id, id));
    await cancelTasks(tx, "dispute_response_deadline", id, {
      skipLocked: true,
    });
    await notifyBoth(tx, c, "dispute_update", {
      disputeId: id,
      state: "under_review",
    });
  });
}
const evidenceNoteSchema = z.strictObject({
  statement: z.string().trim().min(10).max(1000),
  evidence: z.array(attachmentSchema).max(3).default([]),
});
const storedEvidenceSchema = z.array(
  z.object({
    kind: z.enum(["opening", "extra"]).default("extra"),
    userId: z.string(),
    statement: z.string(),
    files: z.array(attachmentSchema),
    at: z.string(),
  }),
);
export async function addDisputeEvidence(
  userId: string,
  id: string,
  input: unknown,
  db: Connection = getDatabase(),
) {
  const data = evidenceNoteSchema.parse(input);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    const { contract: c, dispute: d } = await lockDispute(tx, id);
    participant(c, userId);
    if (!["awaiting_response", "under_review"].includes(d.state))
      throw new DomainError("ILLEGAL_TRANSITION");
    const evidence = storedEvidenceSchema.parse(d.evidence);
    if (evidence.some((e) => e.userId === userId && e.kind === "extra"))
      throw new DomainError("ILLEGAL_TRANSITION");
    await validateEvidence(tx, userId, id, data.evidence);
    await tx
      .update(disputes)
      .set({
        evidence: [
          ...evidence,
          {
            kind: "extra",
            userId,
            statement: data.statement,
            files: data.evidence,
            at: clock.now().toISOString(),
          },
        ],
        updatedAt: clock.now(),
      })
      .where(eq(disputes.id, id));
  });
}
export const disputeResponseDeadline: TaskHandler = async (task, tx) => {
  const { contract: c, dispute: d } = await lockDispute(tx, task.refId);
  if (d.state !== "awaiting_response" || task.runAt > clock.now()) return;
  await tx
    .update(disputes)
    .set({
      state: "under_review",
      response: { note: "no_response" },
      updatedAt: clock.now(),
    })
    .where(eq(disputes.id, d.id));
  await notifyBoth(tx, c, "dispute_update", {
    disputeId: d.id,
    state: "under_review",
  });
};
export const decisionSchema = z.strictObject({
  id: z.uuid(),
  freelancerAmountPesewas: z.number().int().safe().nonnegative(),
  clientAmountPesewas: z.number().int().safe().nonnegative(),
  refundProcessingFee: z.boolean().default(false),
  rationale: z.string().trim().min(50).max(4000),
});
export async function decideDisputeInTx(
  tx: Transaction,
  adminId: string,
  input: unknown,
) {
  const data = decisionSchema.parse(input),
    scopes = await requireAdminScope(adminId, "support", tx);
  const { contract: c, dispute: d } = await lockDispute(tx, data.id);
  if ([c.clientId, c.freelancerId].includes(adminId))
    throw new DomainError("FORBIDDEN");
  if (d.state !== "under_review" || d.decision)
    throw new DomainError("ILLEGAL_TRANSITION");
  if (
    data.freelancerAmountPesewas + data.clientAmountPesewas !==
    d.amountPesewas
  )
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  await applyDisputeSplit(tx, d.milestoneId, {
    toFreelancerPesewas: data.freelancerAmountPesewas,
    toClientPesewas: data.clientAmountPesewas,
    decidedBy: adminId,
    disputeId: d.id,
    ...(data.refundProcessingFee ? { refundProcessingFee: true } : {}),
  });
  const outcome =
    data.clientAmountPesewas === 0
      ? "release_full"
      : data.freelancerAmountPesewas === 0
        ? "refund_full"
        : "split";
  const decision = {
    outcome,
    to_freelancer_pesewas: data.freelancerAmountPesewas,
    to_client_pesewas: data.clientAmountPesewas,
    refund_processing_fee: data.refundProcessingFee,
    rationale: data.rationale,
    decided_by: adminId,
    decided_at: clock.now().toISOString(),
  };
  await tx
    .update(disputes)
    .set({ state: "closed", decision, updatedAt: clock.now() })
    .where(eq(disputes.id, d.id));
  const remaining = await tx
    .select({ state: milestones.state })
    .from(milestones)
    .where(
      and(
        eq(milestones.contractId, c.id),
        inArray(milestones.state, [
          "scheduled",
          "awaiting_funding",
          "funding_pending",
          "funded",
          "submitted",
          "revision_requested",
          "approved",
          "in_dispute",
        ]),
      ),
    );
  const next = remaining.some((r) => r.state === "in_dispute")
    ? "in_dispute"
    : "active";
  await tx
    .update(contracts)
    .set({ state: next, updatedAt: clock.now() })
    .where(eq(contracts.id, c.id));
  if (next === "active") await advanceContract(tx, c.id);
  if (d.requestId) {
    const outstanding = await tx
      .select({ id: disputes.id })
      .from(disputes)
      .where(
        and(
          eq(disputes.requestId, d.requestId),
          inArray(disputes.state, [
            "open",
            "awaiting_response",
            "under_review",
            "decided",
          ]),
        ),
      );
    if (!outstanding.length)
      await tx
        .update(contractRequests)
        .set({ status: "resolved" })
        .where(eq(contractRequests.id, d.requestId));
  }
  await event(tx, c, "dispute_decided", adminId, {
    disputeId: d.id,
    decision: outcome,
  });
  await notifyBoth(
    tx,
    c,
    "dispute_update",
    { disputeId: d.id, state: "decided", decision: outcome },
    true,
  );
  await audit(
    tx,
    adminId,
    scopes,
    "dispute.decided",
    "disputes",
    d.id,
    data.rationale,
    { state: d.state },
    { state: "closed", decision },
  );
  return { id: d.id, state: "closed" as const };
}
export const decideDispute = (
  adminId: string,
  input: unknown,
  db: Connection = getDatabase(),
) => db.transaction((tx) => decideDisputeInTx(tx, adminId, input));
export async function getDispute(
  userId: string,
  id: string,
  db: Connection = getDatabase(),
) {
  const [d] = await db
    .select()
    .from(disputes)
    .where(eq(disputes.id, z.uuid().parse(id)));
  if (!d) throw new DomainError("FORBIDDEN");
  const [c] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, d.contractId));
  if (!c) throw new DomainError("FORBIDDEN");
  participant(c, userId);
  return { dispute: d, contract: c };
}
export function registerDisputeTasks() {
  registerTaskHandler("dispute_response_deadline", disputeResponseDeadline);
}

export async function addOpeningEvidence(
  userId: string,
  id: string,
  input: unknown,
  db: Connection = getDatabase(),
) {
  const files = z.array(attachmentSchema).min(1).max(10).parse(input);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    const { dispute: d } = await lockDispute(tx, id);
    if (
      d.openedBy !== userId ||
      !["awaiting_response", "under_review"].includes(d.state)
    )
      throw new DomainError("FORBIDDEN");
    const evidence = storedEvidenceSchema.parse(d.evidence);
    if (evidence.some((e) => e.kind === "opening"))
      throw new DomainError("ILLEGAL_TRANSITION");
    await validateEvidence(tx, userId, id, files);
    await tx
      .update(disputes)
      .set({
        evidence: [
          ...evidence,
          {
            kind: "opening",
            userId,
            statement: "",
            files,
            at: clock.now().toISOString(),
          },
        ],
        updatedAt: clock.now(),
      })
      .where(eq(disputes.id, id));
  });
}

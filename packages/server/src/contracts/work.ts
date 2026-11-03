import "server-only";
import { and, desc, eq, inArray, or, isNull, sql } from "drizzle-orm";
import {
  getDatabase,
  contracts,
  milestones,
  deliveries,
  contractRequests,
  disputes,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { z } from "zod";
import { DomainError } from "@gigwura/shared/errors";
import { deliveryInputSchema } from "@gigwura/shared/schemas/contracts";
import { clock } from "../clock";
import { validateAttachments } from "../messaging/uploads";
import { releaseMilestone } from "../securepay";
import { notify } from "../notify";
import { enqueueTask, cancelTasks, type Task } from "../scheduler";
import { serviceConfig } from "../services";
import { openReviewWindow } from "../reviews";
import {
  activeParticipant,
  lockContract,
  lockWork,
  addActivity,
  contractMessage,
} from "./common";
import { refreshContractStats } from "./stats";
import { effectiveWorkState, remainingHeld } from "./work-state";
import { monthlySchema, shiftDays } from "./terms";
export async function submitDelivery(
  freelancerId: string,
  milestoneId: string,
  raw: unknown,
  db: Database | Transaction = getDatabase(),
) {
  const input = deliveryInputSchema
    .extend({ checklist: z.array(z.boolean()).max(10).optional() })
    .parse({ ...z.record(z.string(), z.unknown()).parse(raw), milestoneId });
  return db.transaction(async (tx) => {
    const { c, m } = await lockWork(tx, milestoneId);
    if ((await activeParticipant(tx, freelancerId, c)) !== "freelancer")
      throw new DomainError("FORBIDDEN");
    if (
      !["active", "paused"].includes(c.state) ||
      !["funded", "revision_requested"].includes(
        await effectiveWorkState(tx, m),
      )
    )
      throw new DomainError("ILLEGAL_TRANSITION");
    await validateAttachments(tx, freelancerId, c.id, input.files);
    const checklist = z
      .array(z.object({ text: z.string(), done: z.boolean() }))
      .parse(m.checklist ?? []);
    if (input.checklist && input.checklist.length !== checklist.length)
      throw new DomainError("VALIDATION");
    const config = await serviceConfig(tx),
      now = clock.now(),
      auto = shiftDays(now, config.timers.auto_approve_days);
    const [delivery] = await tx
      .insert(deliveries)
      .values({
        contractId: c.id,
        milestoneId,
        message: input.message,
        files: input.files,
        links: input.links,
      })
      .returning();
    await tx
      .update(milestones)
      .set({
        state: "submitted",
        submittedAt: now,
        autoApproveAt: auto,
        checklist: checklist.map((item, i) => ({
          ...item,
          done: input.checklist?.[i] ?? item.done,
        })),
        updatedAt: now,
      })
      .where(
        and(eq(milestones.id, milestoneId), eq(milestones.state, m.state)),
      );
    await cancelTasks(tx, "auto_approve", milestoneId, { skipLocked: true });
    await cancelTasks(tx, "remind_approval", milestoneId, { skipLocked: true });
    // The deadline is an immutable generation; scheduler retries can move runAt.
    await enqueueTask(tx, "auto_approve", milestoneId, auto, auto.getTime());
    for (const day of [3, 4])
      if (shiftDays(now, day) < auto)
        await enqueueTask(
          tx,
          "remind_approval",
          milestoneId,
          shiftDays(now, day),
          auto.getTime() * 10 + day,
        );
    await addActivity(
      tx,
      c.id,
      "delivery_submitted",
      { id: freelancerId, role: "freelancer" },
      { milestoneId, deliveryId: delivery!.id, title: m.title },
    );
    await contractMessage(tx, c.id, "delivery_submitted", {
      milestoneId,
      title: m.title,
    });
    await notify(tx, c.clientId, "delivery_submitted", {
      contractId: c.id,
      milestoneId,
      title: m.title,
      date: auto.toISOString(),
    });
    return { deliveryId: delivery!.id };
  });
}
export async function advanceContract(tx: Transaction, contractId: string) {
  const { c, ms } = await lockContract(tx, contractId);
  if (c.state === "awaiting_requirements") {
    const only = ms[0];
    if (
      c.source !== "service" ||
      ms.length !== 1 ||
      only?.state !== "refunded" ||
      c.fundedPesewas <= 0 ||
      c.releasedPesewas !== 0 ||
      c.refundedPesewas !== c.fundedPesewas ||
      (await remainingHeld(tx, only.id)) !== 0
    )
      return;
    await tx
      .update(contracts)
      .set({
        state: "cancelled",
        endedBy: "system",
        endReason: "refunded_before_requirements",
        completedAt: clock.now(),
        updatedAt: clock.now(),
      })
      .where(eq(contracts.id, c.id));
    for (const type of ["requirements_deadline", "open_cycle"] as const)
      await cancelTasks(tx, type, c.id, { skipLocked: true });
    await addActivity(
      tx,
      c.id,
      "contract_ended",
      { role: "system" },
      { reason: "refunded_before_requirements" },
    );
    await contractMessage(tx, c.id, "contract_ended", {
      reason: "refunded_before_requirements",
    });
    for (const uid of [c.clientId, c.freelancerId])
      await notify(tx, uid, "contract_ended", {
        contractId: c.id,
        title: c.title,
      });
    return;
  }
  if (!["active", "paused"].includes(c.state)) return;
  const terminal = ["released", "refunded", "partially_refunded", "cancelled"];
  for (const m of ms)
    if (m.state === "partially_refunded" && (await remainingHeld(tx, m.id)) > 0)
      return;
  if (c.type === "milestones") {
    const next = ms.find((m) => !terminal.includes(m.state));
    if (next?.state === "scheduled") {
      await tx
        .update(milestones)
        .set({ state: "awaiting_funding", updatedAt: clock.now() })
        .where(eq(milestones.id, next.id));
      await tx
        .update(contracts)
        .set({ currentMilestoneId: next.id, updatedAt: clock.now() })
        .where(eq(contracts.id, c.id));
      await notify(tx, c.clientId, "milestone_awaiting_funding", {
        contractId: c.id,
        milestoneId: next.id,
        title: next.title,
        amount: next.amountPesewas,
      });
      return;
    }
    if (next) return;
  } else {
    const monthly = monthlySchema.parse(c.monthly);
    if (
      !monthly.ends_after_cycle ||
      monthly.cycle_count < monthly.ends_after_cycle ||
      ms.some((m) => !terminal.includes(m.state))
    )
      return;
  }
  if (c.fundedPesewas - c.releasedPesewas - c.refundedPesewas > 0) return;
  await tx
    .update(contracts)
    .set({
      state: "completed",
      completedAt: clock.now(),
      updatedAt: clock.now(),
    })
    .where(eq(contracts.id, c.id));
  await cancelTasks(tx, "open_cycle", c.id, { skipLocked: true });
  await addActivity(tx, c.id, "contract_completed", { role: "system" });
  await contractMessage(tx, c.id, "contract_completed");
  await openReviewWindow(tx, c.id);
  await refreshContractStats(tx, c.freelancerId);
  for (const uid of [c.clientId, c.freelancerId])
    await notify(tx, uid, "contract_completed", {
      contractId: c.id,
      title: c.title,
    });
}
export async function approveDeliveryTx(
  tx: Transaction,
  milestoneId: string,
  actor: "client" | "auto",
  actorId?: string,
  task?: Task,
) {
  const { c, m } = await lockWork(tx, milestoneId);
  if (
    actor === "client" &&
    (!actorId || (await activeParticipant(tx, actorId, c)) !== "client")
  )
    throw new DomainError("FORBIDDEN");
  const workState = await effectiveWorkState(tx, m);
  if (
    actor === "auto" &&
    (workState !== "submitted" ||
      !m.autoApproveAt ||
      m.autoApproveAt > clock.now() ||
      (task &&
        task.dedupeKey !== `auto_approve:${m.id}:${m.autoApproveAt.getTime()}`))
  )
    return;
  const [request] = await tx
    .select({ id: contractRequests.id })
    .from(contractRequests)
    .where(
      and(
        eq(contractRequests.contractId, c.id),
        eq(contractRequests.status, "open"),
        or(
          isNull(contractRequests.milestoneId),
          eq(contractRequests.milestoneId, m.id),
        ),
      ),
    )
    .limit(1);
  const [dispute] = await tx
    .select({ id: disputes.id })
    .from(disputes)
    .where(
      and(
        eq(disputes.milestoneId, m.id),
        inArray(disputes.state, ["open", "awaiting_response", "under_review"]),
      ),
    )
    .limit(1);
  if (request || dispute) {
    if (actor === "auto") return;
    throw new DomainError("ILLEGAL_TRANSITION");
  }
  if (m.state === "released") return;
  if (!["active", "paused"].includes(c.state) || workState !== "submitted")
    throw new DomainError("ILLEGAL_TRANSITION");
  const [delivery] = await tx
    .select()
    .from(deliveries)
    .where(
      and(
        eq(deliveries.milestoneId, milestoneId),
        eq(deliveries.status, "submitted"),
      ),
    )
    .orderBy(desc(deliveries.createdAt))
    .limit(1);
  if (!delivery) throw new DomainError("ILLEGAL_TRANSITION");
  await tx
    .update(deliveries)
    .set({ status: "accepted", respondedAt: clock.now() })
    .where(eq(deliveries.id, delivery.id));
  await addActivity(
    tx,
    c.id,
    actor === "auto" ? "milestone_auto_approved" : "milestone_approved",
    actorId ? { id: actorId, role: "client" } : { role: "system" },
    { milestoneId, title: m.title },
  );
  if (m.state === "partially_refunded")
    await tx
      .update(milestones)
      .set({ state: "submitted" })
      .where(eq(milestones.id, m.id));
  await releaseMilestone(tx, milestoneId, actor);
  await contractMessage(tx, c.id, "milestone_released", {
    milestoneId,
    title: m.title,
    amount: String(m.amountPesewas),
  });
  await advanceContract(tx, c.id);
}
export const approveDelivery = (
  clientId: string,
  milestoneId: string,
  db: Database | Transaction = getDatabase(),
) =>
  db.transaction((tx) =>
    approveDeliveryTx(tx, milestoneId, "client", clientId),
  );
export async function requestRevision(
  clientId: string,
  milestoneId: string,
  feedback: string,
  db: Database | Transaction = getDatabase(),
) {
  feedback = z.string().trim().min(10).max(2000).parse(feedback);
  return db.transaction(async (tx) => {
    const { c, m } = await lockWork(tx, milestoneId);
    if ((await activeParticipant(tx, clientId, c)) !== "client")
      throw new DomainError("FORBIDDEN");
    if (
      !["active", "paused"].includes(c.state) ||
      (await effectiveWorkState(tx, m)) !== "submitted"
    )
      throw new DomainError("ILLEGAL_TRANSITION");
    if (m.revisionsUsed >= c.revisionsPerDelivery)
      throw new DomainError("REVISIONS_EXHAUSTED");
    await tx
      .update(deliveries)
      .set({
        status: "revision_requested",
        clientFeedback: feedback,
        respondedAt: clock.now(),
      })
      .where(
        and(
          eq(deliveries.milestoneId, milestoneId),
          eq(deliveries.status, "submitted"),
        ),
      );
    await tx
      .update(milestones)
      .set({
        state: "revision_requested",
        revisionsUsed: m.revisionsUsed + 1,
        autoApproveAt: null,
        updatedAt: clock.now(),
      })
      .where(eq(milestones.id, milestoneId));
    for (const type of ["auto_approve", "remind_approval"] as const)
      await cancelTasks(tx, type, milestoneId, { skipLocked: true });
    await addActivity(
      tx,
      c.id,
      "revision_requested",
      { id: clientId, role: "client" },
      { milestoneId, title: m.title },
    );
    await contractMessage(tx, c.id, "revision_requested", {
      milestoneId,
      title: m.title,
    });
    await notify(tx, c.freelancerId, "revision_requested", {
      contractId: c.id,
      milestoneId,
      title: m.title,
    });
  });
}
export async function endContract(
  actorId: string,
  contractId: string,
  reasonCode: string,
  note?: string,
  db: Database | Transaction = getDatabase(),
) {
  const reason = z.string().trim().min(1).max(80).parse(reasonCode),
    detail = z.string().trim().max(1000).optional().parse(note);
  return db.transaction(async (tx) => {
    const { c, ms } = await lockContract(tx, contractId),
      role = await activeParticipant(tx, actorId, c);
    if (["ended", "cancelled"].includes(c.state)) return;
    if (!["active", "paused", "awaiting_requirements"].includes(c.state))
      throw new DomainError("ILLEGAL_TRANSITION");
    // An accepted cancellation may move every hold into a queued refund. The
    // contract aggregate catches up only after provider processing; require the
    // exact journal-backed principal liability before allowing that exception.
    for (const m of ms)
      if ((await remainingHeld(tx, m.id)) > 0)
        throw new DomainError("FUNDED_WORK_OUTSTANDING");
    const unsettled = c.fundedPesewas - c.releasedPesewas - c.refundedPesewas;
    if (unsettled > 0) {
      const [accepted] = await tx
        .select({ id: contractRequests.id })
        .from(contractRequests)
        .where(
          and(
            eq(contractRequests.contractId, c.id),
            eq(contractRequests.type, "cancel_contract"),
            eq(contractRequests.status, "accepted"),
          ),
        )
        .limit(1);
      const pending = await tx.execute<{ principal: string }>(
        sql`select coalesce(sum((l.refs->>'principal')::bigint),0)::text as principal from refunds r join milestones m on m.id=r.milestone_id join ledger_transactions l on l.idempotency_key='refund_init:'||r.id::text where m.contract_id=${c.id} and r.status in ('queued','pending','processing','needs_attention')`,
      );
      if (!accepted || Number(pending[0]?.principal ?? 0) !== unsettled)
        throw new DomainError("FUNDED_WORK_OUTSTANDING");
    }
    // Pending provider payments and active work remain ineligible.
    if (
      ms.some((m) =>
        [
          "funding_pending",
          "funded",
          "submitted",
          "revision_requested",
          "approved",
          "in_dispute",
        ].includes(m.state),
      )
    )
      throw new DomainError("FUNDED_WORK_OUTSTANDING");
    await tx
      .update(milestones)
      .set({ state: "cancelled", updatedAt: clock.now() })
      .where(
        and(
          eq(milestones.contractId, c.id),
          inArray(milestones.state, ["scheduled", "awaiting_funding"]),
        ),
      );
    await tx
      .update(contracts)
      .set({
        state: c.fundedPesewas > 0 ? "ended" : "cancelled",
        endedBy: actorId,
        endReason: reason,
        completedAt: clock.now(),
        updatedAt: clock.now(),
      })
      .where(eq(contracts.id, c.id));
    for (const type of ["open_cycle", "requirements_deadline"] as const)
      await cancelTasks(tx, type, c.id, { skipLocked: true });
    await addActivity(
      tx,
      c.id,
      "contract_ended",
      { id: actorId, role },
      { reason, ...(detail ? { note: detail } : {}) },
    );
    await contractMessage(tx, c.id, "contract_ended", { reason });
    if (c.releasedPesewas > 0) await openReviewWindow(tx, c.id);
    await notify(
      tx,
      role === "client" ? c.freelancerId : c.clientId,
      "contract_ended",
      { contractId: c.id, title: c.title },
    );
  });
}

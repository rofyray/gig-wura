import "server-only";
import { and, eq, or, isNull, inArray } from "drizzle-orm";
import {
  contractRequests,
  disputes,
  contracts,
  milestones,
  getDatabase,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { z } from "zod";
import { clock } from "../clock";
import { refundMilestone } from "../securepay/refunds";
import { heldAmount } from "../securepay/records";
import {
  cancelTasks,
  enqueueTask,
  registerTaskHandler,
  type TaskHandler,
} from "../scheduler/queue";
import { openDisputeInTx, reasons } from "../disputes";
import {
  advanceContract,
  endContract,
  effectiveWorkState,
} from "../contracts/index";
import {
  active,
  participant,
  quota,
  lockContract,
  trustConfig,
  DAY,
  event,
  notifyBoth,
  type Connection,
} from "../trust/common";
export const contractRequestSchema = z.strictObject({
  contractId: z.uuid(),
  milestoneId: z.uuid().optional(),
  type: z.enum(["refund_milestone", "cancel_contract"]),
  amountPesewas: z.number().int().safe().positive().optional(),
  reasonCode: z.enum(reasons),
  note: z.string().trim().min(20).max(1000),
});
async function pause(tx: Transaction, ids: string[]) {
  for (const id of ids)
    for (const type of ["auto_approve", "remind_approval"] as const)
      await cancelTasks(tx, type, id, { skipLocked: true });
}
async function resume(
  tx: Transaction,
  contractId: string,
  milestoneId: string | null,
) {
  const { timers } = await trustConfig(tx),
    now = clock.now();
  const rows = await tx
    .select()
    .from(milestones)
    .where(
      and(
        eq(milestones.contractId, contractId),
        inArray(milestones.state, ["submitted", "partially_refunded"]),
        milestoneId ? eq(milestones.id, milestoneId) : undefined,
      ),
    );
  for (const m of rows) {
    if ((await effectiveWorkState(tx, m)) !== "submitted") continue;
    const pending = await tx
      .select({ id: contractRequests.id })
      .from(contractRequests)
      .where(
        and(
          eq(contractRequests.contractId, contractId),
          eq(contractRequests.status, "open"),
          or(
            eq(contractRequests.milestoneId, m.id),
            isNull(contractRequests.milestoneId),
          ),
        ),
      );
    if (pending.length) continue;
    const at = new Date(now.getTime() + timers.auto_approve_days * DAY);
    await tx
      .update(milestones)
      .set({ autoApproveAt: at })
      .where(eq(milestones.id, m.id));
    await enqueueTask(tx, "auto_approve", m.id, at, at.getTime());
    for (const day of [3, 4])
      if (day < timers.auto_approve_days)
        await enqueueTask(
          tx,
          "remind_approval",
          m.id,
          new Date(now.getTime() + day * DAY),
          at.getTime() * 10 + day,
        );
  }
}
export async function createContractRequest(
  userId: string,
  input: unknown,
  db: Connection = getDatabase(),
) {
  const data = contractRequestSchema.parse(input);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    const { contract: c, milestones: rows } = await lockContract(
      tx,
      data.contractId,
    );
    participant(c, userId);
    if (!["active", "paused", "awaiting_requirements"].includes(c.state))
      throw new DomainError("ILLEGAL_TRANSITION");
    const m = data.milestoneId
      ? rows.find((r) => r.id === data.milestoneId)
      : undefined;
    if (
      data.type === "refund_milestone" &&
      (!m ||
        c.clientId !== userId ||
        ![
          "funded",
          "submitted",
          "revision_requested",
          "partially_refunded",
        ].includes(m.state))
    )
      throw new DomainError("FORBIDDEN");
    if (
      data.type === "cancel_contract" &&
      (data.milestoneId || data.amountPesewas !== undefined)
    )
      throw new DomainError("VALIDATION");
    const pending = await tx
      .select({ id: contractRequests.id })
      .from(contractRequests)
      .where(
        and(
          eq(contractRequests.contractId, c.id),
          eq(contractRequests.status, "open"),
          data.type === "refund_milestone"
            ? or(
                eq(contractRequests.milestoneId, m!.id),
                isNull(contractRequests.milestoneId),
              )
            : undefined,
        ),
      );
    if (pending.length) throw new DomainError("ILLEGAL_TRANSITION");
    const held = m ? await heldAmount(tx, m.id) : null,
      amount = held === null ? null : (data.amountPesewas ?? held);
    if (
      held !== null &&
      (!amount || amount > held || (amount < held && amount < 1000))
    )
      throw new DomainError("AMOUNT_OUT_OF_RANGE");
    const { timers } = await trustConfig(tx),
      respondBy = new Date(
        clock.now().getTime() + timers.response_window_days * DAY,
      );
    const [request] = await tx
      .insert(contractRequests)
      .values({
        contractId: c.id,
        milestoneId: m?.id ?? null,
        type: data.type,
        amountPesewas: amount,
        requestedBy: userId,
        reasonCode: data.reasonCode,
        note: data.note,
        respondBy,
      })
      .returning();
    await pause(tx, m ? [m.id] : rows.map((r) => r.id));
    await enqueueTask(tx, "escalate_request", request!.id, respondBy);
    await event(tx, c, "refund_requested", userId, {
      requestId: request!.id,
      type: data.type,
    });
    await notifyBoth(tx, c, "request_received", {
      requestId: request!.id,
      type: data.type,
      date: respondBy.toISOString(),
    });
    return request!;
  });
}
const responseSchema = z
  .strictObject({
    action: z.enum(["accept", "decline", "withdraw"]),
    note: z.string().trim().min(20).max(1000).optional(),
  })
  .refine((v) => v.action !== "decline" || !!v.note);
async function lockRequest(tx: Transaction, id: string) {
  const [ref] = await tx
    .select({ contractId: contractRequests.contractId })
    .from(contractRequests)
    .where(eq(contractRequests.id, id));
  if (!ref) throw new DomainError("FORBIDDEN");
  const locked = await lockContract(tx, ref.contractId);
  const [r] = await tx
    .select()
    .from(contractRequests)
    .where(eq(contractRequests.id, id))
    .for("update");
  if (!r) throw new DomainError("FORBIDDEN");
  return { ...locked, request: r };
}
export async function respondToRequest(
  userId: string,
  id: string,
  input: unknown,
  db: Connection = getDatabase(),
) {
  const data = responseSchema.parse(input);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    const {
      contract: c,
      milestones: rows,
      request: r,
    } = await lockRequest(tx, z.uuid().parse(id));
    participant(c, userId);
    if (
      r.status !== "open" ||
      (data.action !== "withdraw" && r.respondBy <= clock.now())
    )
      throw new DomainError("ILLEGAL_TRANSITION");
    if ((data.action === "withdraw") !== (r.requestedBy === userId))
      throw new DomainError("FORBIDDEN");
    const status =
      data.action === "accept"
        ? "accepted"
        : data.action === "decline"
          ? "declined"
          : "withdrawn";
    await tx
      .update(contractRequests)
      .set({
        status,
        response: {
          by: userId,
          at: clock.now().toISOString(),
          note: data.note ?? null,
        },
      })
      .where(eq(contractRequests.id, r.id));
    if (data.action === "accept") {
      if (r.type === "refund_milestone") {
        const m = rows.find((m) => m.id === r.milestoneId);
        if (
          !m ||
          ![
            "funded",
            "submitted",
            "revision_requested",
            "partially_refunded",
          ].includes(m.state)
        )
          throw new DomainError("ILLEGAL_TRANSITION");
        await refundMilestone(tx, m.id, r.amountPesewas!, {
          code: r.reasonCode,
          requestedBy: r.requestedBy,
          requestId: r.id,
        });
      } else {
        // Resolve residual partial-refund work before accepting a whole-contract cancellation.
        for (const m of rows) {
          const state = await effectiveWorkState(tx, m);
          if (
            [
              "submitted",
              "revision_requested",
              "approved",
              "in_dispute",
              "funding_pending",
            ].includes(state)
          )
            throw new DomainError("FUNDED_WORK_OUTSTANDING");
        }
        for (const m of rows)
          if ((await effectiveWorkState(tx, m)) === "funded")
            await refundMilestone(tx, m.id, "remaining", {
              code: r.reasonCode,
              requestedBy: r.requestedBy,
              requestId: `${r.id}:${m.id}`,
            });
        await endContract(userId, c.id, r.reasonCode, r.note ?? undefined, tx);
      }
    }
    await cancelTasks(tx, "escalate_request", r.id, { skipLocked: true });
    await resume(tx, c.id, r.milestoneId);
    if (data.action === "accept" && r.type === "refund_milestone") {
      if (
        c.state === "awaiting_requirements" &&
        (await heldAmount(tx, r.milestoneId!)) === 0
      )
        await cancelTasks(tx, "requirements_deadline", c.id, {
          skipLocked: true,
        });
      await advanceContract(tx, c.id);
    }
    await event(
      tx,
      c,
      data.action === "accept" ? "refund_accepted" : "refund_declined",
      userId,
      { requestId: r.id, status },
    );
    await notifyBoth(tx, c, "request_status", { requestId: r.id, status });
    return { id: r.id, status };
  });
}
async function escalate(tx: Transaction, id: string, actorId?: string) {
  const {
    contract: c,
    milestones: rows,
    request: r,
  } = await lockRequest(tx, id);
  if (actorId) {
    participant(c, actorId);
    if (r.requestedBy !== actorId || r.status !== "declined")
      throw new DomainError("FORBIDDEN");
  } else if (r.status !== "open" || r.respondBy > clock.now()) return;
  // Cancellation requests may concern multiple held milestones; create one decision per hold.
  const held = rows.filter(
    (m) =>
      (!r.milestoneId || m.id === r.milestoneId) &&
      [
        "funded",
        "submitted",
        "revision_requested",
        "partially_refunded",
      ].includes(m.state),
  );
  if (!held.length) {
    // An unfunded cancellation still requires a human; retain an escalated request in ops.
    await tx
      .update(contractRequests)
      .set({ status: "escalated" })
      .where(eq(contractRequests.id, r.id));
    await event(tx, c, "request_escalated", actorId ?? null, {
      requestId: r.id,
    });
    await notifyBoth(tx, c, "request_status", {
      requestId: r.id,
      status: "escalated",
    });
    return;
  }
  for (const m of held) {
    if (actorId) await quota(tx, actorId, "disputes", 3);
    // Internal escalation uses a request note verbatim even when shorter than a new dispute statement.
    await openDisputeInTx(
      tx,
      r.requestedBy,
      {
        contractId: c.id,
        milestoneId: m.id,
        requestId: r.id,
        reasonCode: reasons.includes(r.reasonCode as (typeof reasons)[number])
          ? (r.reasonCode as (typeof reasons)[number])
          : "other",
        statement: r.note ?? r.reasonCode,
        evidence: [],
      },
      actorId ? "declined" : "timeout",
    );
  }
  await event(tx, c, "request_escalated", actorId ?? null, { requestId: r.id });
}
export async function escalateRequest(
  userId: string,
  id: string,
  db: Connection = getDatabase(),
) {
  return db.transaction(async (tx) => {
    await active(tx, userId);
    await quota(tx, userId, "disputes", 3);
    await escalate(tx, z.uuid().parse(id), userId);
  });
}
export const escalateRequestTask: TaskHandler = async (task, tx) => {
  await escalate(tx, task.refId);
};
export function registerRequestTasks() {
  registerTaskHandler("escalate_request", escalateRequestTask);
}
export async function listContractRequests(
  userId: string,
  id: string,
  db: Connection = getDatabase(),
) {
  const [c] = await db.select().from(contracts).where(eq(contracts.id, id));
  if (!c) throw new DomainError("FORBIDDEN");
  participant(c, userId);
  return {
    requests: await db
      .select()
      .from(contractRequests)
      .where(eq(contractRequests.contractId, id))
      .limit(25),
    disputes: await db
      .select({
        id: disputes.id,
        state: disputes.state,
        milestoneId: disputes.milestoneId,
      })
      .from(disputes)
      .where(eq(disputes.contractId, id))
      .limit(25),
  };
}

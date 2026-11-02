import "server-only";
import { eq, sql } from "drizzle-orm";
import {
  getDatabase,
  milestones,
  contracts,
  clearingItems,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { releaseBreakdown } from "@gigwura/shared/fees";
import { pesewas } from "@gigwura/shared/money";
import { releasePostings, postLedger, clearPostings } from "../ledger";
import { clock } from "../clock";
import { enqueueTask, cancelTasks } from "../scheduler";
import { notify } from "../notify";
import { heldAmount, lockMilestone, activity } from "./records";
import { paymentConfig } from "./config";
import { refundMilestone } from "./refunds";
export type ReleaseResult = {
  toFreelancerPesewas: number;
  platformFeePesewas: number;
  clearingItemId: string;
};
async function releaseAmount(
  tx: Transaction,
  milestoneId: string,
  gross: number,
  actor: "client" | "auto" | "admin",
): Promise<ReleaseResult> {
  const { m, c } = await lockMilestone(tx, milestoneId);
  const b = releaseBreakdown(gross, c.platformFeeBps),
    now = clock.now(),
    cfg = await paymentConfig(tx);
  const availableAt = new Date(
    now.getTime() + cfg.timers.clearance_days * 86400000,
  );
  const [item] = await tx
    .insert(clearingItems)
    .values({
      userId: c.freelancerId,
      contractId: c.id,
      milestoneId: m.id,
      amountPesewas: b.toFreelancer,
      availableAt,
    })
    .returning();
  await postLedger(
    tx,
    "release",
    `release:${m.id}`,
    releasePostings(m.id, c.freelancerId, gross, c.platformFeeBps),
    {
      milestoneId: m.id,
      contractId: c.id,
      clearingItemId: item!.id,
      gross,
      platformFee: b.platformFee,
    },
  );
  await tx
    .update(milestones)
    .set({
      state: "released",
      approvedAt: now,
      approvedBy: actor,
      releasedAt: now,
      releasedToFreelancerPesewas: b.toFreelancer,
      platformFeePesewas: b.platformFee,
    })
    .where(eq(milestones.id, m.id));
  await tx
    .update(contracts)
    .set({ releasedPesewas: sql`${contracts.releasedPesewas}+${gross}` })
    .where(eq(contracts.id, c.id));
  await enqueueTask(tx, "clear_funds", item!.id, availableAt);
  await cancelTasks(tx, "auto_approve", m.id);
  await cancelTasks(tx, "remind_approval", m.id);
  await activity(
    tx,
    c.id,
    "milestone_released",
    { milestoneId: m.id, amount: gross },
    actor === "auto" ? "system" : actor,
    actor === "client" ? c.clientId : undefined,
  );
  await notify(
    tx,
    c.freelancerId,
    "milestone_released",
    {
      contractId: c.id,
      milestoneId: m.id,
      amount: b.toFreelancer,
      availableAt: availableAt.toISOString(),
    },
    { email: true },
  );
  return {
    toFreelancerPesewas: b.toFreelancer,
    platformFeePesewas: b.platformFee,
    clearingItemId: item!.id,
  };
}
/** Trusted P5/P6 callers authorize the actor and pass their transaction. */
export async function releaseMilestone(
  tx: Transaction,
  milestoneId: string,
  actor: "client" | "auto" | "admin",
): Promise<ReleaseResult> {
  const { m } = await lockMilestone(tx, milestoneId);
  if (m.state === "released" && actor !== "auto") {
    const [item] = await tx
      .select()
      .from(clearingItems)
      .where(eq(clearingItems.milestoneId, m.id));
    if (!item) throw new Error("Released milestone lacks clearing record");
    return {
      toFreelancerPesewas: m.releasedToFreelancerPesewas ?? 0,
      platformFeePesewas: m.platformFeePesewas ?? 0,
      clearingItemId: item.id,
    };
  }
  const allowed =
    actor === "auto"
      ? ["submitted"]
      : actor === "admin"
        ? ["submitted", "approved", "in_dispute", "partially_refunded"]
        : ["submitted", "approved", "partially_refunded"];
  if (!allowed.includes(m.state)) throw new DomainError("ILLEGAL_TRANSITION");
  const held = await heldAmount(tx, m.id);
  if (held <= 0) throw new DomainError("AMOUNT_OUT_OF_RANGE");
  return releaseAmount(tx, m.id, held, actor);
}
export async function applyDisputeSplit(
  tx: Transaction,
  milestoneId: string,
  split: {
    toFreelancerPesewas: number;
    toClientPesewas: number;
    decidedBy: string;
    disputeId: string;
  },
) {
  const { m } = await lockMilestone(tx, milestoneId);
  if (m.state !== "in_dispute") throw new DomainError("ILLEGAL_TRANSITION");
  const release = pesewas(split.toFreelancerPesewas),
    refund = pesewas(split.toClientPesewas),
    held = await heldAmount(tx, m.id);
  if (release + refund !== held || held <= 0)
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const refundResult = refund
    ? await refundMilestone(tx, m.id, refund, {
        code: "dispute_split",
        requestedBy: split.decidedBy,
        requestId: `dispute:${split.disputeId}`,
      })
    : undefined;
  const releaseResult = release
    ? await releaseAmount(tx, m.id, release, "admin")
    : undefined;
  return {
    ...(refundResult ? { refund: refundResult } : {}),
    ...(releaseResult ? { release: releaseResult } : {}),
  };
}
export async function getMilestoneMoney(milestoneId: string) {
  return getDatabase().transaction(async (tx) => {
    const { m } = await lockMilestone(tx, milestoneId);
    return {
      heldPesewas: await heldAmount(tx, m.id),
      refundedPesewas: m.refundedPesewas,
      releasedPesewas:
        (m.releasedToFreelancerPesewas ?? 0) + (m.platformFeePesewas ?? 0),
    };
  });
}
export async function clearFunds(tx: Transaction, clearingItemId: string) {
  const [item] = await tx
    .select()
    .from(clearingItems)
    .where(eq(clearingItems.id, clearingItemId))
    .for("update");
  if (!item || item.status === "available" || item.availableAt > clock.now())
    return null;
  if (item.amountPesewas > 0)
    await postLedger(
      tx,
      "clear",
      `clear:${item.id}`,
      clearPostings(item.userId, item.amountPesewas),
      { clearingItemId: item.id, userId: item.userId },
    );
  await tx
    .update(clearingItems)
    .set({ status: "available" })
    .where(eq(clearingItems.id, item.id));
  await notify(
    tx,
    item.userId,
    "funds_available",
    { contractId: item.contractId, amount: item.amountPesewas },
    { email: true },
  );
  return item.userId;
}

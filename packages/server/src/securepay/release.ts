import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  milestones,
  contracts,
  clearingItems,
  ledgerTransactions,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { releaseBreakdown } from "@gigwura/shared/fees";
import { pesewas } from "@gigwura/shared/money";
import { postLedger, clearPostings } from "../ledger";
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
  intent: string,
  refundGross = 0,
): Promise<ReleaseResult> {
  const { m, c } = await lockMilestone(tx, milestoneId);
  const key = `release:${m.id}:${intent}`;
  const [existing] = await tx
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, key));
  if (existing) {
    const refs = existing.refs as {
      gross: number;
      platformFee: number;
      clearingItemId: string;
      refundGross?: number;
    };
    if (refs.gross !== gross || (refs.refundGross ?? 0) !== refundGross)
      throw new DomainError("VALIDATION");
    return {
      toFreelancerPesewas: refs.gross - refs.platformFee,
      platformFeePesewas: refs.platformFee,
      clearingItemId: refs.clearingItemId,
    };
  }
  const priorNet = m.releasedToFreelancerPesewas ?? 0,
    priorFee = m.platformFeePesewas ?? 0;
  const cumulative = releaseBreakdown(
    priorNet + priorFee + gross,
    c.platformFeeBps,
  );
  const fee = cumulative.platformFee - priorFee;
  const b = { platformFee: fee, toFreelancer: gross - fee };
  const now = clock.now(),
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
    key,
    [
      { accountId: `hold:${m.id}`, debitPesewas: gross, creditPesewas: 0 },
      {
        accountId: `wallet:${c.freelancerId}:clearing`,
        debitPesewas: 0,
        creditPesewas: b.toFreelancer,
      },
      {
        accountId: "revenue:platform_fee",
        debitPesewas: 0,
        creditPesewas: b.platformFee,
      },
    ].filter((posting) => posting.debitPesewas || posting.creditPesewas),
    {
      milestoneId: m.id,
      contractId: c.id,
      clearingItemId: item!.id,
      intent,
      refundGross,
      cumulativeGross: priorNet + priorFee + gross,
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
      releasedToFreelancerPesewas: priorNet + b.toFreelancer,
      platformFeePesewas: priorFee + b.platformFee,
    })
    .where(eq(milestones.id, m.id));
  await tx
    .update(contracts)
    .set({ releasedPesewas: sql`${contracts.releasedPesewas}+${gross}` })
    .where(eq(contracts.id, c.id));
  await enqueueTask(tx, "clear_funds", item!.id, availableAt);
  await cancelTasks(tx, "auto_approve", m.id, { skipLocked: true });
  await cancelTasks(tx, "remind_approval", m.id, { skipLocked: true });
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
    const [entry] = await tx
      .select()
      .from(ledgerTransactions)
      .where(
        and(
          eq(ledgerTransactions.type, "release"),
          sql`${ledgerTransactions.refs}->>'milestoneId'=${m.id}`,
        ),
      )
      .orderBy(
        sql`coalesce((${ledgerTransactions.refs}->>'cumulativeGross')::bigint,0) desc`,
        desc(ledgerTransactions.createdAt),
      )
      .limit(1);
    if (!entry) throw new Error("Released milestone lacks release journal");
    const refs = entry.refs as {
      gross: number;
      platformFee: number;
      clearingItemId: string;
    };
    return {
      toFreelancerPesewas: refs.gross - refs.platformFee,
      platformFeePesewas: refs.platformFee,
      clearingItemId: refs.clearingItemId,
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
  return releaseAmount(
    tx,
    m.id,
    held,
    actor,
    `remaining:${(m.releasedToFreelancerPesewas ?? 0) + (m.platformFeePesewas ?? 0)}`,
  );
}
export async function applyDisputeSplit(
  tx: Transaction,
  milestoneId: string,
  split: {
    toFreelancerPesewas: number;
    toClientPesewas: number;
    decidedBy: string;
    disputeId: string;
    refundProcessingFee?: boolean;
  },
) {
  const { m } = await lockMilestone(tx, milestoneId);
  const release = pesewas(split.toFreelancerPesewas),
    refund = pesewas(split.toClientPesewas),
    held = await heldAmount(tx, m.id);
  if (!split.disputeId || !split.decidedBy) throw new DomainError("VALIDATION");
  if (split.refundProcessingFee && !refund) throw new DomainError("VALIDATION");
  const intent = `dispute:${split.disputeId}`;
  const refundReason = {
    code: "dispute_split",
    requestedBy: split.decidedBy,
    requestId: intent,
    refundProcessingFee: split.refundProcessingFee ?? false,
  };
  const [priorRelease] = await tx
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, `release:${m.id}:${intent}`));
  const refundIntent = createHash("sha256")
    .update(`${m.id}:${intent}`)
    .digest("hex");
  const [priorRefund] = await tx
    .select()
    .from(ledgerTransactions)
    .where(
      and(
        eq(ledgerTransactions.type, "refund_init"),
        sql`${ledgerTransactions.refs}->>'intentKey'=${refundIntent}`,
      ),
    );
  if (priorRelease || priorRefund) {
    if (
      Boolean(priorRelease) !== Boolean(release) ||
      Boolean(priorRefund) !== Boolean(refund)
    )
      throw new DomainError("VALIDATION");
    return {
      ...(refund
        ? { refund: await refundMilestone(tx, m.id, refund, refundReason) }
        : {}),
      ...(release
        ? {
            release: await releaseAmount(
              tx,
              m.id,
              release,
              "admin",
              intent,
              refund,
            ),
          }
        : {}),
    };
  }
  if (m.state !== "in_dispute") throw new DomainError("ILLEGAL_TRANSITION");
  if (release + refund !== held || held <= 0)
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const refundResult = refund
    ? await refundMilestone(tx, m.id, refund, refundReason)
    : undefined;
  const releaseResult = release
    ? await releaseAmount(tx, m.id, release, "admin", intent, refund)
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

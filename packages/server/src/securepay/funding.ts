import "server-only";
import { and, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  payments,
  milestones,
  contracts,
  users,
  type Transaction,
  type Database,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { fundingBreakdown } from "@gigwura/shared/fees";
import {
  configuredPaystack,
  PaystackError,
  type PaystackClient,
  type Charge,
} from "../paystack/client";
import { postLedger, fundPostings } from "../ledger";
import { enqueueTask, cancelTasks } from "../scheduler";
import { notify } from "../notify";
import { clock } from "../clock";
import { issueReceipt } from "../receipts";
import { paymentConfig } from "./config";
import { activity, lockMilestone, paymentAlert } from "./records";
import { autoRefundOrphan } from "./refunds";
import { activateFundedMilestone } from "./fundingLifecycle";

function contractCanFund(
  contract: typeof contracts.$inferSelect,
  milestone: typeof milestones.$inferSelect,
) {
  return (
    contract.state === "active" ||
    (contract.state === "awaiting_requirements" &&
      contract.source === "service" &&
      milestone.seq === 1 &&
      contract.currentMilestoneId === milestone.id)
  );
}

export async function startFundingInTx(
  tx: Transaction,
  userId: string,
  milestoneId: string,
  provider: PaystackClient = configuredPaystack(),
) {
  const { m, c } = await lockMilestone(tx, milestoneId);
  if (c.clientId !== userId) throw new DomainError("FORBIDDEN");
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user || user.status !== "active") throw new DomainError("SUSPENDED");
  if (m.state !== "awaiting_funding" || !contractCanFund(c, m))
    throw new DomainError("MILESTONE_NOT_FUNDABLE");
  const breakdown = fundingBreakdown(m.amountPesewas, c.processingFeeBps);
  const [last] = await tx
    .select({ attempt: sql<number>`coalesce(max(${payments.attempt}),0)` })
    .from(payments)
    .where(eq(payments.milestoneId, m.id));
  let attempt = Number(last?.attempt ?? 0) + 1;
  let reference = `gw-ms-${m.id}-${attempt}`;
  const [payment] = await tx
    .insert(payments)
    .values({
      milestoneId: m.id,
      contractId: c.id,
      clientId: userId,
      freelancerId: c.freelancerId,
      amountPesewas: m.amountPesewas,
      processingFeePesewas: breakdown.processingFee,
      totalPesewas: breakdown.totalCharged,
      reference,
      attempt,
    })
    .returning();
  const base = new URL(process.env.APP_BASE_URL ?? "http://127.0.0.1:3000");
  let init: Awaited<ReturnType<PaystackClient["initialize"]>> | undefined;
  for (let retry = 0; retry < 3; retry++) {
    try {
      init = await provider.initialize({
        email: user.email ?? `${userId}@pay.gigwura.app`,
        amountPesewas: breakdown.totalCharged,
        reference,
        callbackUrl: new URL(`/pay/return?ref=${reference}`, base).href,
        metadata: {
          payment_id: payment!.id,
          milestone_id: m.id,
          contract_id: c.id,
          ...(user.phoneE164 ? { phone: user.phoneE164 } : {}),
        },
      });
      break;
    } catch (error) {
      if (
        !(error instanceof PaystackError) ||
        error.code !== "duplicate_reference" ||
        retry === 2
      )
        throw new DomainError("PAYMENT_PROVIDER_DOWN");
      attempt++;
      reference = `gw-ms-${m.id}-${attempt}`;
      await tx
        .update(payments)
        .set({ attempt, reference })
        .where(eq(payments.id, payment!.id));
    }
  }
  if (!init) throw new DomainError("PAYMENT_PROVIDER_DOWN");
  if (init.reference !== reference) throw new DomainError("PAYMENT_MISMATCH");
  await tx
    .update(milestones)
    .set({ state: "funding_pending", paymentId: payment!.id })
    .where(eq(milestones.id, m.id));
  const cfg = await paymentConfig(tx);
  await enqueueTask(
    tx,
    "verify_payment",
    payment!.id,
    new Date(
      clock.now().getTime() + cfg.timers.funding_pending_verify_minutes * 60000,
    ),
  );
  await activity(
    tx,
    c.id,
    "milestone_funding_started",
    { milestoneId: m.id, reference },
    "client",
    userId,
  );
  return { accessCode: init.access_code, reference, breakdown };
}
/** Initializes inside a transaction; provider failure rolls back the payment and milestone. */
export function startFunding(userId: string, milestoneId: string) {
  return getDatabase().transaction((tx) =>
    startFundingInTx(tx, userId, milestoneId),
  );
}

export async function applyVerifiedCharge(
  tx: Transaction,
  reference: string,
  charge: Charge,
) {
  if (charge.reference !== reference) throw new DomainError("PAYMENT_MISMATCH");
  const [initial] = await tx
    .select()
    .from(payments)
    .where(eq(payments.reference, reference));
  if (!initial) {
    if (charge.status !== "success") return;
    if (charge.currency !== "GHS" || charge.fees > charge.amount) {
      await paymentAlert(tx, "unmatched_currency_or_fee", { reference });
      return;
    }
    await postLedger(
      tx,
      "fund",
      `fund:unmatched:${reference}`,
      fundPostings(
        {
          milestoneId: "",
          amountPesewas: charge.amount,
          processingFeePesewas: 0,
          totalPesewas: charge.amount,
        },
        charge.fees,
        "suspense:unmatched",
      ),
      { reference },
    );
    await paymentAlert(tx, "unmatched_charge", { reference });
    return;
  }
  const { m, c } = await lockMilestone(tx, initial.milestoneId);
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, initial.id))
    .for("update");
  if (!p || p.status === "success") return;
  if (charge.status !== "success") {
    if (["failed", "abandoned", "reversed"].includes(charge.status)) {
      await tx
        .update(payments)
        .set({ status: charge.status as "failed" | "abandoned" | "reversed" })
        .where(eq(payments.id, p.id));
      if (m.state === "funding_pending" && m.paymentId === p.id)
        await tx
          .update(milestones)
          .set({ state: "awaiting_funding" })
          .where(eq(milestones.id, m.id));
    } else
      await tx
        .update(payments)
        .set({ status: "pending" })
        .where(eq(payments.id, p.id));
    return;
  }
  if (
    charge.currency !== "GHS" ||
    charge.amount !== p.totalPesewas ||
    charge.fees > charge.amount
  ) {
    await tx
      .update(payments)
      .set({ gatewayResponse: "amount_or_currency_mismatch" })
      .where(eq(payments.id, p.id));
    await paymentAlert(tx, "charge_mismatch", { paymentId: p.id, reference });
    return;
  }
  const paidAt = charge.paid_at ? new Date(charge.paid_at) : clock.now();
  if (!Number.isFinite(paidAt.getTime()))
    throw new DomainError("PAYMENT_MISMATCH");
  await tx
    .update(payments)
    .set({
      status: "success",
      paystackTransactionId: charge.id,
      channel: charge.channel,
      paidAt,
      paystackFeesPesewas: charge.fees,
      gatewayResponse: null,
    })
    .where(eq(payments.id, p.id));
  await cancelTasks(tx, "verify_payment", p.id, { skipLocked: true });
  if (
    m.state !== "funding_pending" ||
    m.paymentId !== p.id ||
    !contractCanFund(c, m)
  ) {
    await autoRefundOrphan(tx, p, charge.fees);
    return;
  }
  await postLedger(tx, "fund", `fund:${p.id}`, fundPostings(p, charge.fees), {
    paymentId: p.id,
    milestoneId: m.id,
    reference,
  });
  await tx
    .update(milestones)
    .set({ state: "funded", fundedAt: paidAt })
    .where(eq(milestones.id, m.id));
  await tx
    .update(contracts)
    .set({ fundedPesewas: sql`${contracts.fundedPesewas}+${p.amountPesewas}` })
    .where(eq(contracts.id, c.id));
  await activity(tx, c.id, "milestone_funded", {
    milestoneId: m.id,
    amount: p.amountPesewas,
  });
  await issueReceipt(tx, "payment", p.id);
  await notify(
    tx,
    p.freelancerId,
    "milestone_funded",
    { contractId: c.id, milestoneId: m.id, amount: p.amountPesewas },
    { email: true },
  );
  await notify(
    tx,
    p.clientId,
    "milestone_funded",
    { contractId: c.id, milestoneId: m.id, amount: p.amountPesewas },
    { sms: true },
  );
  await activateFundedMilestone(tx, {
    contractId: c.id,
    milestoneId: m.id,
    source: c.source,
  });
}
export async function applyChargeSuccess(
  reference: string,
  provider: PaystackClient = configuredPaystack(),
  db: Database | Transaction = getDatabase(),
) {
  const charge = await provider.verify(reference);
  await db.transaction((tx) => applyVerifiedCharge(tx, reference, charge));
  return charge;
}
export async function verifyPaymentTask(
  tx: Transaction,
  paymentId: string,
  seq: number,
  provider = configuredPaystack(),
) {
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId));
  if (!p || p.status === "success") return;
  const charge = await provider.verify(p.reference);
  await applyVerifiedCharge(tx, p.reference, charge);
  if (!["success", "failed", "abandoned", "reversed"].includes(charge.status)) {
    if (seq >= 2)
      await applyVerifiedCharge(tx, p.reference, {
        ...charge,
        status: "abandoned",
      });
    else
      await enqueueTask(
        tx,
        "verify_payment",
        p.id,
        new Date(clock.now().getTime() + (seq === 0 ? 15 : 60) * 60000),
        seq + 1,
      );
  }
}
export async function getFundingStatus(
  userId: string,
  reference: string,
  provider = configuredPaystack(),
  db: Database | Transaction = getDatabase(),
) {
  const [p] = await db
    .select()
    .from(payments)
    .where(
      and(eq(payments.reference, reference), eq(payments.clientId, userId)),
    );
  if (!p) return null;
  if (
    ["initialized", "pending"].includes(p.status) &&
    clock.now().getTime() - p.createdAt.getTime() > 60000
  ) {
    const result = await db.execute<{ allowed: boolean }>(
      sql`select public.consume_rate_limit(${`payment-poll:${p.id}`},1,${1 / 30}) as allowed`,
    );
    if (result[0]?.allowed) await applyChargeSuccess(reference, provider, db);
  }
  const [result] = await db
    .select({
      paymentStatus: payments.status,
      milestoneState: milestones.state,
    })
    .from(payments)
    .innerJoin(milestones, eq(milestones.id, payments.milestoneId))
    .where(eq(payments.id, p.id));
  return result ?? null;
}

/** Cancellation abandons the local attempt; late provider success still reconciles/refunds. */
export async function cancelFundingAttemptInTx(
  tx: Transaction,
  userId: string,
  reference: string,
) {
  const [initial] = await tx
    .select()
    .from(payments)
    .where(
      and(eq(payments.reference, reference), eq(payments.clientId, userId)),
    );
  if (!initial) throw new DomainError("FORBIDDEN");
  const { m } = await lockMilestone(tx, initial.milestoneId);
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, initial.id))
    .for("update");
  if (
    p?.status === "success" ||
    m.state !== "funding_pending" ||
    m.paymentId !== p?.id
  )
    return;
  await tx
    .update(payments)
    .set({ status: "abandoned" })
    .where(eq(payments.id, p.id));
  await tx
    .update(milestones)
    .set({ state: "awaiting_funding" })
    .where(eq(milestones.id, m.id));
}

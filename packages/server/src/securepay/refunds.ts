import "server-only";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  getDatabase,
  refunds,
  payments,
  milestones,
  contracts,
  ledgerTransactions,
  type Transaction,
  type Database,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { pesewas } from "@gigwura/shared/money";
import {
  postLedger,
  refundInitPostings,
  refundFailedPostings,
  refundProcessedPostings,
  fundPostings,
} from "../ledger";
import { enqueueTask } from "../scheduler";
import {
  configuredPaystack,
  type PaystackClient,
  type Refund,
} from "../paystack/client";
import { issueReceipt } from "../receipts";
import { notify } from "../notify";
import { clock } from "../clock";
import { requireAdminScope } from "../auth/admin";
import { lockContract } from "../contracts/common";
import { activity, heldAmount, lockMilestone, paymentAlert } from "./records";
import { completeRefundLifecycle } from "./refundLifecycle";
export type RefundReason = {
  code: string;
  requestedBy: string | null;
  requestId: string;
  refundProcessingFee?: boolean;
};
type RefundMeta = {
  source: string;
  principal: number;
  processingFee: number;
  intentKey: string;
};
async function metadata(
  tx: Transaction,
  refundId: string,
): Promise<RefundMeta> {
  const [row] = await tx
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, `refund_init:${refundId}`));
  const refs = row?.refs as Partial<RefundMeta> | undefined;
  if (
    !refs ||
    typeof refs.source !== "string" ||
    typeof refs.principal !== "number" ||
    typeof refs.processingFee !== "number" ||
    typeof refs.intentKey !== "string"
  )
    throw new Error("Refund journal metadata missing");
  return refs as RefundMeta;
}
/** A stable requestId identifies one business intent, including partial refunds. */
export async function refundMilestone(
  tx: Transaction,
  milestoneId: string,
  amountPesewas: number | "remaining",
  reason: RefundReason,
) {
  const { m, c } = await lockMilestone(tx, milestoneId);
  if (!reason.requestId) throw new DomainError("VALIDATION");
  const identity = reason.requestId;
  const intentKey = createHash("sha256")
    .update(`${m.id}:${identity}`)
    .digest("hex");
  const [existing] = await tx
    .select()
    .from(ledgerTransactions)
    .where(
      sql`${ledgerTransactions.refs}->>'intentKey'=${intentKey} and ${ledgerTransactions.type}='refund_init'`,
    );
  if (existing) {
    const refs = existing.refs as Record<string, unknown>;
    const [r] = await tx
      .select()
      .from(refunds)
      .where(eq(refunds.id, String(refs.refundId)));
    if (!r) throw new Error("Refund intent missing");
    if (
      r.requestedBy !== reason.requestedBy ||
      Boolean(refs.processingFee) !== Boolean(reason.refundProcessingFee) ||
      (typeof amountPesewas === "number" && refs.principal !== amountPesewas)
    )
      throw new DomainError("VALIDATION");
    return { refundId: r.id, amountPesewas: r.amountPesewas };
  }
  if (
    ![
      "funded",
      "submitted",
      "revision_requested",
      "in_dispute",
      "partially_refunded",
    ].includes(m.state) ||
    !m.paymentId
  )
    throw new DomainError("ILLEGAL_TRANSITION");
  const held = await heldAmount(tx, m.id);
  const principal =
    amountPesewas === "remaining" ? held : pesewas(amountPesewas);
  if (
    principal <= 0 ||
    principal > held ||
    (principal < held && principal < 1000)
  )
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, m.paymentId))
    .for("update");
  if (!p || p.status !== "success") throw new DomainError("ILLEGAL_TRANSITION");
  let processingFee = 0;
  if (reason.refundProcessingFee) {
    const prior = await tx
      .select({ refs: ledgerTransactions.refs })
      .from(ledgerTransactions)
      .where(
        sql`${ledgerTransactions.type}='refund_init' and ${ledgerTransactions.refs}->>'paymentId'=${p.id} and (${ledgerTransactions.refs}->>'processingFee')::bigint > 0 and not exists (select 1 from ledger_transactions returned where returned.idempotency_key='refund_failed:'||(${ledgerTransactions.refs}->>'refundId'))`,
      );
    if (prior.length) throw new DomainError("ILLEGAL_TRANSITION");
    processingFee = p.processingFeePesewas;
  }
  const amount = pesewas(principal + processingFee);
  const [r] = await tx
    .insert(refunds)
    .values({
      paymentId: p.id,
      milestoneId: m.id,
      amountPesewas: amount,
      reason: reason.code,
      requestedBy: reason.requestedBy,
    })
    .returning();
  const postings = refundInitPostings(m.id, principal);
  if (processingFee)
    postings.push(
      {
        accountId: "revenue:processing_fee",
        debitPesewas: processingFee,
        creditPesewas: 0,
      },
      {
        accountId: "refunds:payable",
        debitPesewas: 0,
        creditPesewas: processingFee,
      },
    );
  await postLedger(tx, "refund_init", `refund_init:${r!.id}`, postings, {
    refundId: r!.id,
    paymentId: p.id,
    milestoneId: m.id,
    source: `hold:${m.id}`,
    principal,
    processingFee,
    intentKey,
  });
  await tx
    .update(milestones)
    .set({
      refundedPesewas: sql`${milestones.refundedPesewas}+${principal}`,
      state: principal === held ? "refunded" : "partially_refunded",
    })
    .where(eq(milestones.id, m.id));
  await enqueueTask(tx, "run_refund", r!.id, clock.now());
  await activity(tx, c.id, "refund_accepted", {
    refundId: r!.id,
    milestoneId: m.id,
    amount: principal,
  });
  return { refundId: r!.id, amountPesewas: amount };
}
export async function autoRefundOrphan(
  tx: Transaction,
  p: typeof payments.$inferSelect,
  fee: number,
) {
  const [r] = await tx
    .insert(refunds)
    .values({
      paymentId: p.id,
      milestoneId: p.milestoneId,
      amountPesewas: p.totalPesewas,
      reason: "orphan_payment",
      requestedBy: p.clientId,
    })
    .returning();
  // Orphans refund the whole charge, including the client's processing line.
  await postLedger(
    tx,
    "fund",
    `fund:${p.id}`,
    fundPostings(
      { ...p, amountPesewas: p.totalPesewas, processingFeePesewas: 0 },
      fee,
      "suspense:unmatched",
    ),
    { paymentId: p.id, reference: p.reference, orphan: 1 },
  );
  await postLedger(
    tx,
    "refund_init",
    `refund_init:${r!.id}`,
    refundInitPostings(p.milestoneId, p.totalPesewas, "suspense:unmatched"),
    {
      refundId: r!.id,
      paymentId: p.id,
      source: "suspense:unmatched",
      principal: 0,
      processingFee: 0,
      intentKey: `orphan:${p.id}`,
    },
  );
  await issueReceipt(tx, "payment", p.id);
  await enqueueTask(tx, "run_refund", r!.id, clock.now());
  await notify(
    tx,
    p.clientId,
    "request_status",
    { contractId: p.contractId, state: "auto_refund", amount: p.totalPesewas },
    { email: true },
  );
}
export async function applyRefundResultInTx(
  tx: Transaction,
  refundId: string,
  status: Refund["status"],
  providerId?: string,
) {
  const [initial] = await tx
    .select()
    .from(refunds)
    .where(eq(refunds.id, refundId));
  if (!initial) return;
  // Advancement may inspect every milestone. Take the complete ordered set before
  // the contract/refund locks, matching fulfillment and avoiding a later lock inversion.
  const [reference] = await tx
    .select({ contractId: milestones.contractId })
    .from(milestones)
    .where(eq(milestones.id, initial.milestoneId));
  if (!reference) return;
  const locked = await tx
    .select({ id: milestones.id })
    .from(milestones)
    .where(eq(milestones.contractId, reference.contractId))
    .orderBy(milestones.seq)
    .for("update");
  await tx
    .select({ id: contracts.id })
    .from(contracts)
    .where(eq(contracts.id, reference.contractId))
    .for("update");
  const current = await tx
    .select({ id: milestones.id })
    .from(milestones)
    .where(eq(milestones.contractId, reference.contractId));
  if (current.length !== locked.length)
    throw new DomainError("ILLEGAL_TRANSITION");
  const { m, c } = await lockMilestone(tx, initial.milestoneId);
  const [r] = await tx
    .select()
    .from(refunds)
    .where(eq(refunds.id, refundId))
    .for("update");
  if (!r) return;
  if (providerId && r.paystackRefundId && r.paystackRefundId !== providerId) {
    await paymentAlert(tx, "refund_provider_id_mismatch", { refundId });
    return;
  }
  if (r.status === "processed" || r.status === "failed") {
    if (
      (r.status === "failed" && status === "processed") ||
      (r.status === "processed" && status === "failed")
    )
      await paymentAlert(tx, "contradictory_refund_result", { refundId });
    return;
  }
  const meta = await metadata(tx, r.id);
  const normalized = status === "needs-attention" ? "needs_attention" : status;
  await tx
    .update(refunds)
    .set({
      status: normalized,
      ...(providerId ? { paystackRefundId: providerId } : {}),
    })
    .where(eq(refunds.id, r.id));
  if (status === "processed") {
    await postLedger(
      tx,
      "refund_processed",
      `refund_processed:${r.id}`,
      refundProcessedPostings(r.amountPesewas),
      { refundId: r.id },
    );
    if (meta.principal)
      await tx
        .update(contracts)
        .set({
          refundedPesewas: sql`${contracts.refundedPesewas}+${meta.principal}`,
        })
        .where(eq(contracts.id, c.id));
    await issueReceipt(tx, "refund", r.id);
    if (meta.principal)
      await completeRefundLifecycle(tx, {
        contractId: c.id,
        milestoneId: m.id,
        refundId: r.id,
      });
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, r.paymentId));
    await notify(
      tx,
      p!.clientId,
      "request_status",
      { contractId: c.id, state: "refunded", amount: r.amountPesewas },
      { email: true },
    );
  } else if (status === "failed") {
    const postings = refundFailedPostings(
      m.id,
      r.amountPesewas - meta.processingFee,
      meta.source,
    );
    if (meta.processingFee)
      postings.push(
        {
          accountId: "refunds:payable",
          debitPesewas: meta.processingFee,
          creditPesewas: 0,
        },
        {
          accountId: "revenue:processing_fee",
          debitPesewas: 0,
          creditPesewas: meta.processingFee,
        },
      );
    await postLedger(tx, "refund_failed", `refund_failed:${r.id}`, postings, {
      refundId: r.id,
    });
    if (meta.principal)
      await tx
        .update(milestones)
        .set({
          refundedPesewas: sql`${milestones.refundedPesewas}-${meta.principal}`,
          state: m.releasedAt ? "in_dispute" : "funded",
        })
        .where(eq(milestones.id, m.id));
    await paymentAlert(tx, "refund_failed", { refundId: r.id });
  } else if (status === "needs-attention")
    await paymentAlert(tx, "refund_needs_attention", { refundId: r.id });
}
export async function applyRefundResult(
  providerId: string,
  status: Refund["status"],
  db: Database | Transaction = getDatabase(),
) {
  const [r] = await db
    .select({ id: refunds.id })
    .from(refunds)
    .where(eq(refunds.paystackRefundId, providerId));
  if (!r) {
    await db.transaction((tx) =>
      paymentAlert(tx, "unknown_refund", { providerId }),
    );
    return;
  }
  await db.transaction((tx) =>
    applyRefundResultInTx(tx, r.id, status, providerId),
  );
}
/** The list filter accepts the provider transaction ID, never the merchant reference. */
async function providerRefunds(
  payment: typeof payments.$inferSelect,
  provider: PaystackClient,
) {
  if (!payment.paystackTransactionId)
    throw new Error("Verified payment lacks provider transaction ID");
  const results: Refund[] = [];
  for (let page = 1; page <= 100; page++) {
    const batch = await provider.listRefunds(
      payment.paystackTransactionId,
      page,
    );
    results.push(...batch);
    if (batch.length < 100) return results;
  }
  throw new Error("Refund pagination exceeded recovery bound");
}
/** Refund webhook references are processor references, not API refund IDs. Verify all matching local intents. */
export async function applyRefundNotification(
  tx: Transaction,
  transactionReference: string,
  provider: PaystackClient,
) {
  const [payment] = await tx
    .select()
    .from(payments)
    .where(eq(payments.reference, transactionReference));
  if (!payment) throw new Error("Refund payment association missing");
  const local = await tx
    .select()
    .from(refunds)
    .where(eq(refunds.paymentId, payment.id));
  const verified = await providerRefunds(payment, provider);
  let associated = false;
  for (const refund of local) {
    const result = verified.find(
      (item) =>
        item.id === refund.paystackRefundId ||
        item.merchant_note === `gw-refund:${refund.id}`,
    );
    if (!result) continue;
    associated = true;
    await applyRefundResultInTx(tx, refund.id, result.status, result.id);
  }
  if (!associated) throw new Error("Refund association not recorded yet");
}
/** The provider lacks an idempotency key: never blindly retry an ambiguous POST. */
export async function submitRefund(
  refundId: string,
  firstAttempt: boolean,
  provider: PaystackClient = configuredPaystack(),
  db: Database | Transaction = getDatabase(),
) {
  const [row] = await db
    .select({ refund: refunds, payment: payments })
    .from(refunds)
    .innerJoin(payments, eq(payments.id, refunds.paymentId))
    .where(eq(refunds.id, refundId));
  if (
    !row ||
    !["pending", "processing", "needs_attention"].includes(row.refund.status)
  )
    return;
  const marker = `gw-refund:${refundId}`;
  try {
    let result: Refund | undefined;
    if (firstAttempt)
      result = await provider.refund({
        transaction: row.payment.reference,
        amountPesewas: row.refund.amountPesewas,
        merchantNote: marker,
      });
    else
      result = (await providerRefunds(row.payment, provider)).find(
        (r) =>
          r.merchant_note === marker || r.id === row.refund.paystackRefundId,
      );
    if (!result) {
      await db.transaction((tx) =>
        applyRefundResultInTx(tx, refundId, "needs-attention"),
      );
      return;
    }
    await db.transaction((tx) =>
      applyRefundResultInTx(tx, refundId, result.status, result.id),
    );
  } catch {
    await db.transaction((tx) =>
      applyRefundResultInTx(tx, refundId, "needs-attention"),
    );
  }
}
export async function prepareRefund(
  tx: Transaction,
  refundId: string,
  sequence = 0,
) {
  const [r] = await tx
    .select()
    .from(refunds)
    .where(eq(refunds.id, refundId))
    .for("update");
  if (!r || ["processed", "failed"].includes(r.status)) return;
  const firstAttempt = r.status === "queued";
  if (firstAttempt)
    await tx
      .update(refunds)
      .set({ status: "processing" })
      .where(eq(refunds.id, r.id));
  await enqueueTask(
    tx,
    "run_refund",
    r.id,
    new Date(
      clock.now().getTime() +
        (firstAttempt
          ? 60000
          : clock.now().getTime() - r.createdAt.getTime() > 86400000
            ? 3600000
            : 300000),
    ),
    sequence + 1,
  );
  return { afterCommit: () => submitRefund(r.id, firstAttempt) };
}
export async function executeRefund(refundId: string) {
  const work = await getDatabase().transaction((tx) =>
    prepareRefund(tx, refundId),
  );
  await work?.afterCommit();
}

export type RefundRetryPlan = {
  id: string;
  previousStatus: "failed" | "needs_attention";
  operation: "replacement" | "details" | "verify";
  providerId: string | null;
};
/** Finance requests reserve/claim atomically; provider writes occur only after commit. */
export async function prepareRefundRetryInTx(
  tx: Transaction,
  adminId: string,
  refundId: string,
): Promise<RefundRetryPlan> {
  await requireAdminScope(adminId, "finance", tx);
  const [reference] = await tx
    .select({ contractId: payments.contractId })
    .from(refunds)
    .innerJoin(payments, eq(payments.id, refunds.paymentId))
    .where(eq(refunds.id, refundId));
  if (!reference) throw new DomainError("FORBIDDEN");
  await lockContract(tx, reference.contractId);
  const [r] = await tx
    .select()
    .from(refunds)
    .where(eq(refunds.id, refundId))
    .for("update");
  if (!r || !["failed", "needs_attention"].includes(r.status))
    throw new DomainError("ILLEGAL_TRANSITION");
  if (r.status === "failed") {
    const reason = `admin_retry:${r.id}`;
    const [existing] = await tx
      .select()
      .from(refunds)
      .where(
        sql`${refunds.paymentId}=${r.paymentId} and ${refunds.reason}=${reason}`,
      )
      .limit(1);
    if (existing)
      return {
        id: existing.id,
        previousStatus: "failed",
        operation: "replacement",
        providerId: null,
      };
    const meta = await metadata(tx, r.id);
    if (meta.source === `hold:${r.milestoneId}` && meta.principal > 0) {
      const replacement = await refundMilestone(
        tx,
        r.milestoneId,
        meta.principal,
        {
          code: reason,
          requestedBy: adminId,
          requestId: reason,
          refundProcessingFee: meta.processingFee > 0,
        },
      );
      return {
        id: replacement.refundId,
        previousStatus: "failed",
        operation: "replacement",
        providerId: null,
      };
    }
    if (
      meta.source !== "suspense:unmatched" ||
      meta.principal !== 0 ||
      meta.processingFee !== 0
    )
      throw new DomainError("VALIDATION");
    const [replacement] = await tx
      .insert(refunds)
      .values({
        paymentId: r.paymentId,
        milestoneId: r.milestoneId,
        amountPesewas: r.amountPesewas,
        reason,
        requestedBy: adminId,
      })
      .returning();
    await postLedger(
      tx,
      "refund_init",
      `refund_init:${replacement!.id}`,
      refundInitPostings(r.milestoneId, r.amountPesewas, "suspense:unmatched"),
      {
        refundId: replacement!.id,
        paymentId: r.paymentId,
        source: meta.source,
        principal: 0,
        processingFee: 0,
        intentKey: reason,
      },
    );
    await enqueueTask(tx, "run_refund", replacement!.id, clock.now());
    return {
      id: replacement!.id,
      previousStatus: "failed",
      operation: "replacement",
      providerId: null,
    };
  }
  // A queued verification recovers a lost response without repeating a provider POST.
  await tx
    .update(refunds)
    .set({ status: "processing", updatedAt: clock.now() })
    .where(eq(refunds.id, r.id));
  await enqueueTask(
    tx,
    "run_refund",
    r.id,
    new Date(clock.now().getTime() + 60000),
    clock.now().getTime(),
  );
  return {
    id: r.id,
    previousStatus: "needs_attention",
    operation: r.paystackRefundId ? "details" : "verify",
    providerId: r.paystackRefundId,
  };
}
export async function submitRefundRetry(
  plan: RefundRetryPlan,
  details: { accountNumber: string; bankId: string } | undefined,
  provider: PaystackClient = configuredPaystack(),
  db: Database | Transaction = getDatabase(),
) {
  if (plan.operation === "replacement") return;
  if (plan.operation === "verify")
    return submitRefund(plan.id, false, provider, db);
  if (!details || !plan.providerId) throw new DomainError("VALIDATION");
  // The durable claim already exists. An ambiguous response stays processing until verification.
  let result: Refund;
  try {
    result = await provider.retryRefundWithCustomerDetails(
      plan.providerId,
      details,
    );
  } catch {
    return;
  }
  if (result.id !== plan.providerId) {
    await db.transaction((tx) =>
      paymentAlert(tx, "refund_retry_provider_id_mismatch", {
        refundId: plan.id,
      }),
    );
    return;
  }
  await db.transaction((tx) =>
    applyRefundResultInTx(tx, plan.id, result.status, result.id),
  );
}

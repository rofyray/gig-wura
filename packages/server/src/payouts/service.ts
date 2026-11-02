import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  getDatabase,
  users,
  freelancerProfiles,
  payouts,
  payoutMethods,
  ledgerAccounts,
  ledgerTransactions,
  type Transaction,
  type Database,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { pesewas } from "@gigwura/shared/money";
import type { PayoutTrigger } from "@gigwura/shared/enums";
import {
  postLedger,
  payoutInitPostings,
  payoutSuccessPostings,
  payoutFailPostings,
  payoutReversalPostings,
} from "../ledger";
import {
  configuredPaystack,
  isInconclusive,
  PaystackError,
  type PaystackClient,
  type Transfer,
} from "../paystack/client";
import { paymentConfig } from "../securepay/config";
import { paymentAlert } from "../securepay/records";
import { enqueueTask } from "../scheduler";
import { notify } from "../notify";
import { issueReceipt } from "../receipts";
import { clock } from "../clock";
import { allocatePayout } from "./allocation";
import { paymentDependencies } from "./dependencies";
import { canReceivePayouts } from "./eligibility";
export type TerminalTransferStatus =
  "success" | "failed" | "reversed" | "blocked" | "rejected" | "abandoned";
export function isTerminalTransferStatus(
  status: Transfer["status"],
): status is TerminalTransferStatus {
  return [
    "success",
    "failed",
    "reversed",
    "blocked",
    "rejected",
    "abandoned",
  ].includes(status);
}
export function splitPayouts(balance: number, cap: number, minimum: number) {
  pesewas(balance);
  pesewas(cap);
  pesewas(minimum);
  if (cap < minimum || minimum < 1)
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const amounts: number[] = [];
  while (balance >= minimum) {
    const amount = Math.min(balance, cap);
    amounts.push(amount);
    balance -= amount;
  }
  return { amounts, remainder: balance };
}
async function lockUser(tx: Transaction, userId: string) {
  const [u] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!u) throw new DomainError("FORBIDDEN");
  return u;
}
export async function createPayoutsInTx(
  tx: Transaction,
  userId: string,
  trigger: PayoutTrigger,
) {
  if (trigger === "manual")
    await paymentDependencies().requireStepUp(userId, "withdrawal", tx);
  const user = await lockUser(tx, userId);
  if (!canReceivePayouts(user)) throw new DomainError("SUSPENDED");
  const [profile] = await tx
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, userId));
  if (profile?.kycStatus !== "verified")
    throw new DomainError("PAYOUT_ON_HOLD");
  const cfg = await paymentConfig(tx);
  if (trigger === "auto" && !cfg.flags.auto_payout_enabled) return [];
  const [method] = await tx
    .select()
    .from(payoutMethods)
    .where(
      and(
        eq(payoutMethods.userId, userId),
        eq(payoutMethods.isDefault, true),
        isNull(payoutMethods.deletedAt),
      ),
    );
  if (!method?.verifiedAt || method.heldForReview)
    throw new DomainError("PAYOUT_ON_HOLD");
  const [operationalHold] = await tx
    .select({ id: payouts.id })
    .from(payouts)
    .where(
      and(
        eq(payouts.userId, userId),
        eq(payouts.status, "failed"),
        sql`${payouts.holdReason} is not null`,
      ),
    )
    .limit(1);
  if (operationalHold) throw new DomainError("PAYOUT_ON_HOLD");
  const existing = await tx
    .select()
    .from(payouts)
    .where(
      and(
        eq(payouts.userId, userId),
        inArray(payouts.status, ["queued", "processing", "on_hold"]),
      ),
    );
  if (trigger === "manual" && existing.some((p) => p.status === "processing"))
    throw new DomainError("PAYOUT_ON_HOLD");
  const [available] = await tx
    .select()
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.id, `wallet:${userId}:available`))
    .for("update");
  const reserved = existing
    .filter((p) => p.status !== "processing")
    .reduce((sum, p) => sum + p.amountPesewas, 0);
  const balance = Math.max(0, (available?.balancePesewas ?? 0) - reserved);
  const cap =
    method.type === "mobile_money"
      ? cfg.limits.momo_single_payout_max_pesewas
      : cfg.limits.transfer_max_pesewas;
  const split = splitPayouts(balance, cap, cfg.limits.transfer_min_pesewas),
    result: string[] = [];
  for (const amount of split.amounts) {
    const id = randomUUID();
    await tx.insert(payouts).values({
      id,
      userId,
      amountPesewas: amount,
      payoutMethodId: method.id,
      recipientCode: method.recipientCode,
      reference: `gw-po-${randomUUID()}`,
      trigger,
    });
    await enqueueTask(tx, "run_payout", id, clock.now());
    result.push(id);
  }
  return result;
}
/** Trusted callers must enforce fresh step-up for manual withdrawals. */
export function createPayouts(userId: string, trigger: PayoutTrigger) {
  return getDatabase().transaction((tx) =>
    createPayoutsInTx(tx, userId, trigger),
  );
}
export async function preparePayout(
  tx: Transaction,
  payoutId: string,
  provider: PaystackClient = configuredPaystack(),
) {
  const [initial] = await tx
    .select()
    .from(payouts)
    .where(eq(payouts.id, payoutId));
  if (!initial) return;
  const user = await lockUser(tx, initial.userId);
  const [p] = await tx
    .select()
    .from(payouts)
    .where(eq(payouts.id, payoutId))
    .for("update");
  if (!p || p.status !== "queued") return;
  const [profile] = await tx
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, p.userId));
  const [method] = await tx
    .select()
    .from(payoutMethods)
    .where(eq(payoutMethods.id, p.payoutMethodId));
  const cfg = await paymentConfig(tx);
  let hold: string | null = null;
  if (!canReceivePayouts(user) || profile?.kycStatus !== "verified")
    hold = "kyc_or_status";
  else if (!method?.verifiedAt || method.deletedAt || method.heldForReview)
    hold = "method_unverified";
  else if (p.amountPesewas < cfg.limits.transfer_min_pesewas)
    hold = "below_minimum";
  if (hold) {
    await tx
      .update(payouts)
      .set({ status: "on_hold", holdReason: hold })
      .where(eq(payouts.id, p.id));
    return;
  }
  const fee = method!.type === "mobile_money" ? 100 : 800;
  const balance =
    (await provider.balance()).find((b) => b.currency === "GHS")?.balance ?? 0;
  if (balance < p.amountPesewas + fee) {
    if (clock.now().getTime() - p.createdAt.getTime() > 48 * 3600000)
      await paymentAlert(tx, "payout_balance_short_48h", { payoutId: p.id });
    await enqueueTask(
      tx,
      "run_payout",
      p.id,
      new Date(clock.now().getTime() + 3600000),
      Math.floor(clock.now().getTime() / 60000) + 1,
    );
    return;
  }
  const allocations = await allocatePayout(tx, p.userId, p.amountPesewas);
  await postLedger(
    tx,
    "payout_init",
    `payout_init:${p.id}:${p.attempt}`,
    payoutInitPostings(p),
    {
      payoutId: p.id,
      attempt: p.attempt,
      reference: p.reference,
      userId: p.userId,
      allocations: JSON.stringify(allocations),
    },
  );
  await tx
    .update(payouts)
    .set({ status: "processing", holdReason: null, transferFeePesewas: fee })
    .where(eq(payouts.id, p.id));
  // Recovery is committed before POST; it can submit the same reference after a crash.
  await enqueueTask(
    tx,
    "verify_payout",
    p.id,
    new Date(clock.now().getTime() + 30 * 60000),
    p.attempt * 1000,
  );
  return { afterCommit: () => submitTransfer(p.id, provider) };
}
/** Retry deadlines start at the immutable reservation, not mutable provider metadata. */
export async function payoutAttemptExpired(
  db: Database | Transaction,
  payout: Pick<typeof payouts.$inferSelect, "id" | "attempt">,
) {
  const [entry] = await db
    .select({ createdAt: ledgerTransactions.createdAt })
    .from(ledgerTransactions)
    .where(
      eq(
        ledgerTransactions.idempotencyKey,
        `payout_init:${payout.id}:${payout.attempt}`,
      ),
    );
  if (!entry) throw new Error("Processing payout has no durable attempt");
  return clock.now().getTime() - entry.createdAt.getTime() >= 86400000;
}
export async function submitTransfer(
  payoutId: string,
  provider: PaystackClient = configuredPaystack(),
  db: Database | Transaction = getDatabase(),
) {
  const [p] = await db.select().from(payouts).where(eq(payouts.id, payoutId));
  if (!p || p.status !== "processing") return;
  if (p.holdReason || (await payoutAttemptExpired(db, p))) {
    await db.transaction(async (tx) => {
      await tx
        .update(payouts)
        .set({ holdReason: p.holdReason ?? "inconclusive_24h" })
        .where(
          and(
            eq(payouts.id, p.id),
            eq(payouts.reference, p.reference),
            eq(payouts.status, "processing"),
          ),
        );
      await paymentAlert(tx, "payout_submission_held", { payoutId: p.id });
    });
    return;
  }
  const [activeUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, p.userId));
  if (!canReceivePayouts(activeUser)) {
    await db.transaction((tx) =>
      paymentAlert(tx, "payout_user_suspended_in_transit", { payoutId: p.id }),
    );
    return;
  }

  try {
    const result = await provider.transfer({
      amountPesewas: p.amountPesewas,
      recipient: p.recipientCode,
      reference: p.reference,
      reason: "GigWura payout",
    });
    if (result.reference !== p.reference) throw new PaystackError(200, true);
    if (result.transfer_code)
      await db
        .update(payouts)
        .set({ paystackTransferCode: result.transfer_code })
        .where(and(eq(payouts.id, p.id), eq(payouts.reference, p.reference)));
    if (isTerminalTransferStatus(result.status))
      await applyTransferResult(p.reference, result.status, provider, db);
  } catch (error) {
    // A rejected request is not proof that an earlier same-reference request failed.
    // Only a verified terminal transfer result can release the reservation.
    await db.transaction(async (tx) => {
      if (!isInconclusive(error))
        await paymentAlert(tx, "payout_submission_rejected", {
          payoutId: p.id,
          reference: p.reference,
        });
      await enqueueTask(
        tx,
        "verify_payout",
        p.id,
        new Date(clock.now().getTime() + 10 * 60000),
        Math.floor(clock.now().getTime() / 60000),
      );
    });
  }
}
export async function runPayout(payoutId: string) {
  const work = await getDatabase().transaction((tx) =>
    preparePayout(tx, payoutId),
  );
  await work?.afterCommit();
}
export async function validateTransferResult(
  tx: Transaction,
  reference: string,
  result: Transfer,
) {
  const [journal] = await tx
    .select()
    .from(ledgerTransactions)
    .where(
      and(
        eq(ledgerTransactions.type, "payout_init"),
        sql`${ledgerTransactions.refs}->>'reference'=${reference}`,
      ),
    );
  if (!journal) return;
  const refs = journal.refs as { payoutId: string };
  const [p] = await tx
    .select()
    .from(payouts)
    .where(eq(payouts.id, refs.payoutId));
  if (
    !p ||
    result.reference !== reference ||
    result.currency !== "GHS" ||
    result.amount !== p.amountPesewas
  )
    throw new DomainError("PAYMENT_MISMATCH");
}
export async function applyTransferResultInTx(
  tx: Transaction,
  reference: string,
  providerStatus: TerminalTransferStatus,
) {
  const operationalHold = ["blocked", "rejected", "abandoned"].includes(
    providerStatus,
  );
  const status =
    providerStatus === "success"
      ? "success"
      : providerStatus === "reversed"
        ? "reversed"
        : "failed";
  const [journal] = await tx
    .select()
    .from(ledgerTransactions)
    .where(
      and(
        eq(ledgerTransactions.type, "payout_init"),
        sql`${ledgerTransactions.refs}->>'reference'=${reference}`,
      ),
    );
  if (!journal) {
    await paymentAlert(tx, "unknown_transfer", { reference });
    return;
  }
  const refs = journal.refs as { payoutId: string; attempt: number };
  const [initial] = await tx
    .select()
    .from(payouts)
    .where(eq(payouts.id, refs.payoutId));
  if (!initial) return;
  await lockUser(tx, initial.userId);
  const [p] = await tx
    .select()
    .from(payouts)
    .where(eq(payouts.id, initial.id))
    .for("update");
  if (!p) return;
  if (p.reference !== reference) {
    if (status === "success" || status === "reversed")
      await paymentAlert(tx, "late_prior_attempt_result", {
        payoutId: p.id,
        reference,
        status,
      });
    return;
  }
  if (status === "success" && p.status === "success") return;
  if (["failed", "reversed"].includes(p.status)) return;
  if (
    p.status !== "processing" &&
    !(p.status === "success" && status === "reversed")
  )
    return;
  if (p.status === "success" && status === "reversed") {
    await postLedger(
      tx,
      "adjustment",
      `payout_reversal:${p.id}:${p.attempt}`,
      payoutReversalPostings(p),
      { payoutId: p.id, attempt: p.attempt, reference },
    );
    await paymentAlert(tx, "payout_reversed_after_success", {
      payoutId: p.id,
      reference,
    });
  } else if (status === "success") {
    await postLedger(
      tx,
      "payout_success",
      `payout_success:${p.id}:${p.attempt}`,
      payoutSuccessPostings(p),
      { payoutId: p.id, attempt: p.attempt, reference },
    );
    await tx
      .update(payouts)
      .set({ status: "success", completedAt: clock.now(), failureReason: null })
      .where(eq(payouts.id, p.id));
    await issueReceipt(tx, "payout", p.id);
    await notify(
      tx,
      p.userId,
      "payout_sent",
      { amount: p.amountPesewas, payoutId: p.id },
      { email: true, sms: true },
    );
    return;
  } else
    await postLedger(
      tx,
      "payout_fail",
      `payout_fail:${p.id}:${p.attempt}`,
      payoutFailPostings(p),
      { payoutId: p.id, attempt: p.attempt, reference },
    );
  await tx
    .update(payouts)
    .set({
      status,
      completedAt: clock.now(),
      failureReason: `provider_${providerStatus}`,
      holdReason: operationalHold ? `provider_${providerStatus}` : null,
    })
    .where(eq(payouts.id, p.id));
  await notify(
    tx,
    p.userId,
    "payout_failed",
    { amount: p.amountPesewas, payoutId: p.id },
    { email: true },
  );
  if (operationalHold)
    await paymentAlert(tx, "payout_approval_failed", {
      payoutId: p.id,
      reference,
      status: providerStatus,
    });
  if (!operationalHold && p.attempt <= 3)
    await enqueueTask(
      tx,
      "run_payout",
      p.id,
      new Date(clock.now().getTime() + [1, 6, 24][p.attempt - 1]! * 3600000),
      p.attempt,
    );
}
export async function applyTransferResult(
  reference: string,
  _eventStatus: TerminalTransferStatus,
  provider: PaystackClient = configuredPaystack(),
  db: Database | Transaction = getDatabase(),
) {
  const result = await provider.verifyTransfer(reference);
  if (
    result.reference !== reference ||
    (result.currency && result.currency !== "GHS")
  )
    throw new DomainError("PAYMENT_MISMATCH");
  if (isTerminalTransferStatus(result.status)) {
    const status = result.status;
    await db.transaction(async (tx) => {
      await validateTransferResult(tx, reference, result);
      return applyTransferResultInTx(tx, reference, status);
    });
  }
}

export async function retryPayoutInTx(
  tx: Transaction,
  payoutId: string,
  releaseOperationalHold = false,
) {
  const [initial] = await tx
    .select()
    .from(payouts)
    .where(eq(payouts.id, payoutId));
  if (!initial) return;
  await lockUser(tx, initial.userId);
  const [p] = await tx
    .select()
    .from(payouts)
    .where(eq(payouts.id, payoutId))
    .for("update");
  if (
    !p ||
    !["failed", "reversed"].includes(p.status) ||
    (p.holdReason && !releaseOperationalHold)
  )
    return;
  const [wallet] = await tx
    .select()
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.id, `wallet:${p.userId}:available`))
    .for("update");
  const [reserved] = await tx
    .select({ amount: sql<string>`coalesce(sum(${payouts.amountPesewas}),0)` })
    .from(payouts)
    .where(
      and(
        eq(payouts.userId, p.userId),
        inArray(payouts.status, ["queued", "on_hold"]),
      ),
    );
  if (
    (wallet?.balancePesewas ?? 0) - Number(reserved?.amount ?? 0) <
    p.amountPesewas
  ) {
    await paymentAlert(tx, "payout_retry_balance_unavailable", { payoutId });
    return;
  }
  await tx
    .update(payouts)
    .set({
      status: "queued",
      reference: `gw-po-${randomUUID()}`,
      attempt: p.attempt + 1,
      paystackTransferCode: null,
      completedAt: null,
      failureReason: null,
      holdReason: null,
    })
    .where(eq(payouts.id, p.id));
}
export async function retryPayoutForAdmin(
  tx: Transaction,
  payoutId: string,
  adminId: string,
) {
  if (!adminId) throw new DomainError("FORBIDDEN");
  await paymentDependencies().requireAdminScope(adminId, "payments", tx);
  const [initial] = await tx
    .select({ userId: payouts.userId })
    .from(payouts)
    .where(eq(payouts.id, payoutId));
  if (!initial) throw new DomainError("FORBIDDEN");
  const owner = await lockUser(tx, initial.userId);
  if (!canReceivePayouts(owner)) throw new DomainError("SUSPENDED");
  await retryPayoutInTx(tx, payoutId, true);
  await enqueueTask(
    tx,
    "run_payout",
    payoutId,
    clock.now(),
    Math.floor(clock.now().getTime() / 1000),
  );
  return payoutSummary(tx, payoutId);
}
export async function retryPayout(payoutId: string, adminId: string) {
  return getDatabase().transaction((tx) =>
    retryPayoutForAdmin(tx, payoutId, adminId),
  );
}
export async function holdUserPayouts(
  tx: Transaction,
  userId: string,
  reason: string,
) {
  const user = await lockUser(tx, userId);
  if (user.suspension && typeof user.suspension === "object") {
    const suspension = { ...user.suspension } as Record<string, unknown>;
    delete suspension.payouts_released;
    delete suspension.payouts_released_by;
    delete suspension.payouts_released_at;
    await tx.update(users).set({ suspension }).where(eq(users.id, userId));
  }
  await tx
    .update(payouts)
    .set({ status: "on_hold", holdReason: reason })
    .where(and(eq(payouts.userId, userId), eq(payouts.status, "queued")));
}
export async function releaseUserPayouts(
  tx: Transaction,
  userId: string,
  adminId: string,
) {
  if (!adminId) throw new DomainError("FORBIDDEN");
  await paymentDependencies().requireAdminScope(adminId, "payments", tx);
  const u = await lockUser(tx, userId);
  if (u.status === "deleted") throw new DomainError("SUSPENDED");
  if (u.status === "suspended") {
    const prior =
      u.suspension && typeof u.suspension === "object" ? u.suspension : {};
    await tx
      .update(users)
      .set({
        suspension: {
          ...prior,
          payouts_released: true,
          payouts_released_by: adminId,
          payouts_released_at: clock.now().toISOString(),
        },
      })
      .where(eq(users.id, userId));
  }
  const rows = await tx
    .update(payouts)
    .set({ status: "queued", holdReason: null })
    .where(and(eq(payouts.userId, userId), eq(payouts.status, "on_hold")))
    .returning();
  for (const p of rows)
    await enqueueTask(
      tx,
      "run_payout",
      p.id,
      clock.now(),
      Math.floor(clock.now().getTime() / 1000),
    );
}
export async function releaseHeldPayoutInTx(
  tx: Transaction,
  payoutId: string,
  adminId: string,
) {
  if (!adminId) throw new DomainError("FORBIDDEN");
  await paymentDependencies().requireAdminScope(adminId, "payments", tx);
  const [initial] = await tx
    .select({ userId: payouts.userId })
    .from(payouts)
    .where(eq(payouts.id, payoutId));
  if (!initial) throw new DomainError("FORBIDDEN");
  const u = await lockUser(tx, initial.userId);
  if (!canReceivePayouts(u)) throw new DomainError("SUSPENDED");
  const [p] = await tx
    .select()
    .from(payouts)
    .where(eq(payouts.id, payoutId))
    .for("update");
  if (!p) throw new DomainError("FORBIDDEN");
  if (p.status !== "on_hold") return payoutSummary(tx, payoutId);
  await tx
    .update(payouts)
    .set({ status: "queued", holdReason: null })
    .where(eq(payouts.id, p.id));
  await enqueueTask(
    tx,
    "run_payout",
    p.id,
    clock.now(),
    Math.floor(clock.now().getTime() / 1000),
  );
  return payoutSummary(tx, payoutId);
}
export async function releaseHeldPayout(payoutId: string, adminId: string) {
  return getDatabase().transaction((tx) =>
    releaseHeldPayoutInTx(tx, payoutId, adminId),
  );
}
export async function approveTransfer(
  reference: string,
  amount: number,
  recipient: string,
  db: Database | Transaction = getDatabase(),
) {
  const [p] = await db
    .select()
    .from(payouts)
    .where(eq(payouts.reference, reference));
  if (
    !p ||
    p.status !== "processing" ||
    p.amountPesewas !== amount ||
    p.recipientCode !== recipient ||
    p.holdReason !== null ||
    (await payoutAttemptExpired(db, p))
  )
    return false;
  const [u] = await db.select().from(users).where(eq(users.id, p.userId));
  const [profile] = await db
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, p.userId));
  const [method] = await db
    .select()
    .from(payoutMethods)
    .where(eq(payoutMethods.id, p.payoutMethodId));
  return (
    canReceivePayouts(u) &&
    profile?.kycStatus === "verified" &&
    Boolean(method?.verifiedAt) &&
    !method?.heldForReview &&
    !method?.deletedAt
  );
}

async function payoutSummary(tx: Transaction, payoutId: string) {
  const [payout] = await tx
    .select({
      id: payouts.id,
      userId: payouts.userId,
      amountPesewas: payouts.amountPesewas,
      status: payouts.status,
    })
    .from(payouts)
    .where(eq(payouts.id, payoutId));
  if (!payout) throw new DomainError("FORBIDDEN");
  return payout;
}

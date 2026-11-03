import "server-only";
import { eq, sql } from "drizzle-orm";
import { ledgerTransactions, payments, type Transaction } from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { postLedger, fundPostings } from "../ledger";
import type { Charge, PaystackClient, Refund } from "../paystack/client";

/** Require complete provider evidence; old/missing fields never authorize settlement. */
export async function verifiedUnmatchedRefunds(
  provider: PaystackClient,
  charge: Charge,
): Promise<Refund[]> {
  if (
    charge.status !== "success" ||
    charge.currency !== "GHS" ||
    charge.amount <= 0
  )
    throw new DomainError("PAYMENT_MISMATCH");
  const items: Refund[] = [];
  for (let page = 1; page <= 20; page++) {
    const batch = await provider.listRefunds(charge.id, page);
    items.push(...batch);
    if (batch.length < 100) break;
    if (page === 20) throw new DomainError("PAYMENT_PROVIDER_DOWN");
  }
  return validateRefundEvidence(charge, items);
}

function validateRefundEvidence(charge: Charge, items: Refund[]) {
  if (
    charge.status !== "success" ||
    charge.currency !== "GHS" ||
    charge.amount <= 0
  )
    throw new DomainError("PAYMENT_MISMATCH");
  const processed = items.filter((r) => r.status === "processed");
  const ids = new Set<string>();
  let amount = 0;
  for (const r of processed) {
    if (
      ids.has(r.id) ||
      r.transactionId !== charge.id ||
      r.currency !== "GHS" ||
      !Number.isSafeInteger(r.amount) ||
      !r.amount ||
      r.amount < 0
    )
      throw new DomainError("PAYMENT_MISMATCH");
    ids.add(r.id);
    amount += r.amount;
  }
  if (!Number.isSafeInteger(amount) || amount !== charge.amount)
    throw new DomainError("PAYMENT_MISMATCH");
  return processed;
}

/** Record an already completed provider refund, never initiate or invent one. */
export async function settleUnmatchedRefundInTx(
  tx: Transaction,
  charge: Charge,
  evidence: Refund[],
  recordCorrectedCharge = false,
) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`suspense:${charge.reference}`},0))`,
  );
  const [payment] = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(eq(payments.reference, charge.reference));
  if (payment) throw new DomainError("ILLEGAL_TRANSITION");
  validateRefundEvidence(charge, evidence);
  if (charge.fees > charge.amount) throw new DomainError("PAYMENT_MISMATCH");
  if (recordCorrectedCharge) {
    await postLedger(
      tx,
      "fund",
      `fund:unmatched:${charge.reference}`,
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
      { reference: charge.reference },
    );
  }
  const [fund] = await tx
    .select()
    .from(ledgerTransactions)
    .where(
      eq(
        ledgerTransactions.idempotencyKey,
        `fund:unmatched:${charge.reference}`,
      ),
    );
  if (!fund) throw new DomainError("ILLEGAL_TRANSITION");
  const [recorded] = await tx.execute<{ amount: string }>(sql`
    select coalesce(sum(credit_pesewas-debit_pesewas),0)::text as amount
    from ledger_postings where transaction_id=${fund.id}::uuid and account_id='suspense:unmatched'`);
  if (Number(recorded?.amount) !== charge.amount)
    throw new DomainError("PAYMENT_MISMATCH");
  return postLedger(
    tx,
    "refund_processed",
    `suspense_refund:${charge.reference}`,
    [
      {
        accountId: "suspense:unmatched",
        debitPesewas: charge.amount,
        creditPesewas: 0,
      },
      {
        accountId: "cash:paystack",
        debitPesewas: 0,
        creditPesewas: charge.amount,
      },
    ],
    {
      reference: charge.reference,
      providerTransactionId: charge.id,
      amount: charge.amount,
      providerRefundIds: evidence.map((r) => r.id).join(","),
    },
  );
}

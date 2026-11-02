import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  getDatabase,
  ledgerAccounts,
  ledgerTransactions,
  ledgerPostings,
  milestones,
  contracts,
  payouts,
  type Transaction,
  type Database,
} from "@gigwura/db";
import type { AccountKind, LedgerTxType } from "@gigwura/shared/enums";
import { pesewas } from "@gigwura/shared/money";
import type { Posting } from "./postings";
export * from "./postings";
function accountKind(id: string): AccountKind {
  if (id === "cash:paystack") return "asset";
  if (
    /^(hold:[0-9a-f-]{36}|wallet:[0-9a-f-]{36}:(clearing|available|in_transit)|refunds:payable|suspense:unmatched)$/.test(
      id,
    )
  )
    return "liability";
  if (["revenue:platform_fee", "revenue:processing_fee"].includes(id))
    return "revenue";
  if (
    ["expense:paystack_collection_fees", "expense:transfer_fees"].includes(id)
  )
    return "expense";
  throw new Error("Unknown ledger account");
}
export async function postLedger(
  tx: Transaction,
  type: LedgerTxType,
  idempotencyKey: string,
  postings: readonly Posting[],
  refs: Record<string, string | number> = {},
) {
  if (!postings.length || !idempotencyKey)
    throw new Error("Empty journal entry");
  let debits = 0n,
    credits = 0n;
  for (const p of postings) {
    pesewas(p.debitPesewas);
    pesewas(p.creditPesewas);
    accountKind(p.accountId);
    if ((p.debitPesewas === 0) === (p.creditPesewas === 0))
      throw new Error("A posting requires exactly one positive side");
    debits += BigInt(p.debitPesewas);
    credits += BigInt(p.creditPesewas);
  }
  if (debits !== credits) throw new Error("Unbalanced journal entry");
  const [entry] = await tx
    .insert(ledgerTransactions)
    .values({ type, idempotencyKey, refs })
    .onConflictDoNothing({ target: ledgerTransactions.idempotencyKey })
    .returning({ id: ledgerTransactions.id });
  if (!entry) return { applied: false };
  const ids = [...new Set(postings.map((p) => p.accountId))].sort();
  for (const id of ids)
    await tx
      .insert(ledgerAccounts)
      .values({ id, kind: accountKind(id) })
      .onConflictDoNothing();
  // Stable account lock order prevents simultaneous unrelated journals deadlocking.
  await tx
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(inArray(ledgerAccounts.id, ids))
    .orderBy(ledgerAccounts.id)
    .for("update");
  await tx
    .insert(ledgerPostings)
    .values(postings.map((p) => ({ ...p, transactionId: entry.id })));
  return { applied: true };
}
export async function getWallet(
  userId: string,
  db: Database | Transaction = getDatabase(),
) {
  const rows = await db
    .select()
    .from(ledgerAccounts)
    .where(
      inArray(
        ledgerAccounts.id,
        ["clearing", "available", "in_transit"].map(
          (s) => `wallet:${userId}:${s}`,
        ),
      ),
    );
  const balance = (suffix: string) =>
    rows.find((r) => r.id === `wallet:${userId}:${suffix}`)?.balancePesewas ??
    0;
  const [held] = await db
    .select({
      amount: sql<string>`coalesce(sum(${ledgerAccounts.balancePesewas}),0)`,
    })
    .from(milestones)
    .innerJoin(contracts, eq(contracts.id, milestones.contractId))
    .innerJoin(
      ledgerAccounts,
      sql`${ledgerAccounts.id} = 'hold:' || ${milestones.id}::text`,
    )
    .where(eq(contracts.freelancerId, userId));
  const [paid] = await db
    .select({ amount: sql<string>`coalesce(sum(${payouts.amountPesewas}),0)` })
    .from(payouts)
    .where(and(eq(payouts.userId, userId), eq(payouts.status, "success")));
  return {
    inSecurePay: pesewas(Number(held?.amount ?? 0)),
    clearing: balance("clearing"),
    available: balance("available"),
    inTransit: balance("in_transit"),
    paidOut: pesewas(Number(paid?.amount ?? 0)),
  };
}

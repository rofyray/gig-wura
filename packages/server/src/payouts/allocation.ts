import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  clearingItems,
  ledgerTransactions,
  type Transaction,
} from "@gigwura/db";
import { z } from "zod";
const integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const allocationSchema = z.array(
  z.object({
    clearingItemId: z.uuid(),
    netOffsetPesewas: integer,
    netPesewas: integer,
    grossPesewas: integer,
    feePesewas: integer,
  }),
);
export type PayoutAllocation = z.infer<typeof allocationSchema>;
/** Assign available release lots FIFO under the user's wallet lock. */
export async function allocatePayout(
  tx: Transaction,
  userId: string,
  amount: number,
): Promise<PayoutAllocation> {
  const active = await tx.execute<{ refs: Record<string, unknown> }>(
    sql`select t.refs from ledger_transactions t where t.type='payout_init' and t.refs->>'userId'=${userId} and not exists(select 1 from ledger_transactions undo where undo.idempotency_key='payout_fail:'||(t.refs->>'payoutId')||':'||(t.refs->>'attempt') or undo.idempotency_key='payout_reversal:'||(t.refs->>'payoutId')||':'||(t.refs->>'attempt'))`,
  );
  const used = new Map<string, { start: number; end: number }[]>();
  for (const row of active) {
    if (typeof row.refs.allocations !== "string")
      throw new Error("Payout allocation history missing");
    for (const allocation of allocationSchema.parse(
      JSON.parse(row.refs.allocations),
    )) {
      const ranges = used.get(allocation.clearingItemId) ?? [];
      ranges.push({
        start: allocation.netOffsetPesewas,
        end: allocation.netOffsetPesewas + allocation.netPesewas,
      });
      used.set(allocation.clearingItemId, ranges);
    }
  }
  const lots = await tx
    .select({ item: clearingItems, refs: ledgerTransactions.refs })
    .from(clearingItems)
    .innerJoin(
      ledgerTransactions,
      and(
        eq(ledgerTransactions.type, "release"),
        sql`${ledgerTransactions.refs}->>'clearingItemId'=${clearingItems.id}::text`,
      ),
    )
    .where(
      and(
        eq(clearingItems.userId, userId),
        eq(clearingItems.status, "available"),
      ),
    )
    .orderBy(asc(clearingItems.availableAt), asc(clearingItems.id));
  const allocations: PayoutAllocation = [];
  for (const { item, refs } of lots) {
    const fee = (refs as { platformFee: number }).platformFee;
    if (
      !Number.isSafeInteger(fee) ||
      fee < 0 ||
      (refs as { gross: number }).gross !== item.amountPesewas + fee
    )
      throw new Error("Release lot fee provenance invalid");
    const ranges = (used.get(item.id) ?? []).sort((a, b) => a.start - b.start);
    const apportioned = (n: number) =>
      Number(
        (BigInt(fee) * BigInt(n) + BigInt(item.amountPesewas) / 2n) /
          BigInt(item.amountPesewas),
      );
    let cursor = 0;
    for (const range of [
      ...ranges,
      { start: item.amountPesewas, end: item.amountPesewas },
    ]) {
      if (
        range.start < cursor ||
        range.end > item.amountPesewas ||
        range.end < range.start
      )
        throw new Error("Overlapping payout lot allocation");
      const net = Math.min(amount, range.start - cursor);
      if (net > 0) {
        const feePesewas = apportioned(cursor + net) - apportioned(cursor);
        allocations.push({
          clearingItemId: item.id,
          netOffsetPesewas: cursor,
          netPesewas: net,
          feePesewas,
          grossPesewas: net + feePesewas,
        });
        amount -= net;
      }
      cursor = range.end;
      if (amount === 0) break;
    }
    if (amount === 0) break;
  }
  if (amount !== 0)
    throw new Error("Available balance lacks release allocation provenance");
  return allocations;
}

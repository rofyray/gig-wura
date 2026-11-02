import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { clearingItems, milestones, type Transaction } from "@gigwura/db";
import { z } from "zod";
const integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const allocationSchema = z.array(
  z.object({
    clearingItemId: z.uuid(),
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
  const used = new Map<string, number>();
  for (const row of active) {
    if (typeof row.refs.allocations !== "string")
      throw new Error("Payout allocation history missing");
    for (const allocation of allocationSchema.parse(
      JSON.parse(row.refs.allocations),
    ))
      used.set(
        allocation.clearingItemId,
        (used.get(allocation.clearingItemId) ?? 0) + allocation.netPesewas,
      );
  }
  const lots = await tx
    .select({ item: clearingItems, fee: milestones.platformFeePesewas })
    .from(clearingItems)
    .innerJoin(milestones, eq(milestones.id, clearingItems.milestoneId))
    .where(
      and(
        eq(clearingItems.userId, userId),
        eq(clearingItems.status, "available"),
      ),
    )
    .orderBy(asc(clearingItems.availableAt), asc(clearingItems.id));
  const allocations: PayoutAllocation = [];
  for (const { item, fee } of lots) {
    const prior = used.get(item.id) ?? 0,
      net = Math.min(amount, item.amountPesewas - prior);
    if (net <= 0) continue;
    const apportioned = (n: number) =>
      Number(
        (BigInt(fee ?? 0) * BigInt(n) + BigInt(item.amountPesewas) / 2n) /
          BigInt(item.amountPesewas),
      );
    const feePesewas = apportioned(prior + net) - apportioned(prior);
    allocations.push({
      clearingItemId: item.id,
      netPesewas: net,
      feePesewas,
      grossPesewas: net + feePesewas,
    });
    amount -= net;
    if (amount === 0) break;
  }
  if (amount !== 0)
    throw new Error("Available balance lacks release allocation provenance");
  return allocations;
}

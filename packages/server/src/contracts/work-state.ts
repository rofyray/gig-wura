import "server-only";
import { desc, eq } from "drizzle-orm";
import {
  deliveries,
  ledgerAccounts,
  type Database,
  type Transaction,
} from "@gigwura/db";
import type { MilestoneState } from "@gigwura/shared/enums";
/** Mutation callers must already own the milestone then contract locks. Reads do
 * not take ledger locks: every hold mutation is serialized by that milestone. */
export async function remainingHeld(
  db: Database | Transaction,
  milestoneId: string,
) {
  const [account] = await db
    .select({ balance: ledgerAccounts.balancePesewas })
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.id, `hold:${milestoneId}`));
  return account?.balance ?? 0;
}
/** A partial refund describes the money; the latest delivery retains work progress.
 * An accepted delivery is never reinterpreted as permission to deliver or approve. */
export async function effectiveWorkState(
  db: Database | Transaction,
  milestone: { id: string; state: MilestoneState },
): Promise<MilestoneState> {
  if (
    milestone.state !== "partially_refunded" ||
    (await remainingHeld(db, milestone.id)) <= 0
  )
    return milestone.state;
  const [delivery] = await db
    .select({ status: deliveries.status })
    .from(deliveries)
    .where(eq(deliveries.milestoneId, milestone.id))
    .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
    .limit(1);
  if (!delivery) return "funded";
  if (
    delivery.status === "submitted" ||
    delivery.status === "revision_requested"
  )
    return delivery.status;
  return milestone.state;
}

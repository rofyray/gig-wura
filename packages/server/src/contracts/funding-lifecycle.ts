import "server-only";
import { eq } from "drizzle-orm";
import { contracts, milestones, type Transaction } from "@gigwura/db";
import type { FundedMilestone } from "../securepay/fundingLifecycle";
import { activateFundedServiceOrder } from "../services/order";
import { enqueueTask } from "../scheduler";
import { contractMessage } from "./common";
import { monthlySchema, dateFrom, shiftDays } from "./terms";
/** Installed by application composition; P3 already owns the funded milestone lock.
 * Avoid taking other milestone locks here, which would reverse its lock ordering. */
export async function contractFundingLifecycle(
  tx: Transaction,
  funded: FundedMilestone,
) {
  await activateFundedServiceOrder(tx, funded.contractId);
  const [c] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, funded.contractId));
  const [m] = await tx
    .select()
    .from(milestones)
    .where(eq(milestones.id, funded.milestoneId));
  if (!c || !m) return;
  await contractMessage(tx, c.id, "milestone_funded", {
    milestoneId: m.id,
    title: m.title,
    amount: String(m.amountPesewas),
  });
  if (c.type === "monthly") {
    const monthly = monthlySchema.parse(c.monthly);
    if (
      !monthly.ends_after_cycle ||
      monthly.cycle_count < monthly.ends_after_cycle
    )
      await enqueueTask(
        tx,
        "open_cycle",
        c.id,
        shiftDays(dateFrom(monthly.next_cycle_start_date), -3),
        1000000 + m.seq,
      );
  }
}

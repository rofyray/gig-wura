import "server-only";
import { eq, sql } from "drizzle-orm";
import {
  contracts,
  milestones,
  ledgerAccounts,
  safetyEvents,
  contractActivity,
  type Transaction,
} from "@gigwura/db";
import type { ActivityType, ActorRole } from "@gigwura/shared/enums";
import { DomainError } from "@gigwura/shared/errors";
export async function lockMilestone(tx: Transaction, id: string) {
  const [m] = await tx
    .select()
    .from(milestones)
    .where(eq(milestones.id, id))
    .for("update");
  if (!m) throw new DomainError("FORBIDDEN");
  const [c] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, m.contractId));
  if (!c) throw new DomainError("FORBIDDEN");
  return { m, c };
}
export async function heldAmount(tx: Transaction, milestoneId: string) {
  const [row] = await tx
    .select()
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.id, `hold:${milestoneId}`))
    .for("update");
  return row?.balancePesewas ?? 0;
}
export async function activity(
  tx: Transaction,
  contractId: string,
  type: ActivityType,
  payload: Record<string, string | number>,
  actorRole: ActorRole = "system",
  actorId?: string,
) {
  await tx.insert(contractActivity).values({
    contractId,
    type,
    payload,
    actorRole,
    ...(actorId ? { actorId } : {}),
    createdAt: sql`clock_timestamp()`,
  });
}
export async function paymentAlert(
  tx: Transaction,
  reason: string,
  refs: Record<string, string | number> = {},
) {
  // Serialize by semantic identity so repeat webhooks/reconciliation do not flood ops.
  const key = JSON.stringify({ reason, refs });
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`payment-alert:${key}`},0))`,
  );
  const exists = await tx
    .select({ id: safetyEvents.id })
    .from(safetyEvents)
    .where(
      sql`${safetyEvents.type}::text = 'payment_anomaly' and ${safetyEvents.detail}->>'reason' = ${reason} and ${safetyEvents.refs} = ${JSON.stringify(refs)}::jsonb`,
    )
    .limit(1);
  if (!exists.length)
    await tx.execute(
      sql`insert into safety_events(type,refs,detail) values('payment_anomaly',${JSON.stringify(refs)}::jsonb,${JSON.stringify({ reason })}::jsonb)`,
    );
}

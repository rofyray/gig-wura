import "server-only";
import { and, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  payments,
  milestones,
  refunds,
  type Database,
  type Transaction,
} from "@gigwura/db";
/** A successful provider charge is not proof that this attempt funded the milestone. */
export async function readFundingStatus(
  userId: string,
  reference: string,
  db: Database | Transaction = getDatabase(),
) {
  const [result] = await db
    .select({
      paymentStatus: payments.status,
      milestoneState: milestones.state,
      fundingApplied: sql<boolean>`coalesce(${payments.status} = 'success' and ${milestones.paymentId} = ${payments.id} and not exists (select 1 from ${refunds} r where r.payment_id = ${payments.id}), false)`,
      refundStatus: sql<
        string | null
      >`(select r.status::text from ${refunds} r where r.payment_id = ${payments.id} order by r.created_at desc, r.id desc limit 1)`,
    })
    .from(payments)
    .innerJoin(milestones, eq(milestones.id, payments.milestoneId))
    .where(
      and(eq(payments.reference, reference), eq(payments.clientId, userId)),
    );
  return result ?? null;
}

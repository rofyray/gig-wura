import "server-only";
import { sql } from "drizzle-orm";
import { getDatabase, type Database, type Transaction } from "@gigwura/db";
import { z } from "zod";
import {
  requireAdmin,
  hasScope,
  adminScopes,
  type AdminScope,
} from "./context";
import { getPaymentsHealth } from "../securepay/reconcile";
const metric = z.object({
  metric: z.string(),
  value: z.coerce.number().nullable(),
});
export async function adminStatistics(
  adminId: string,
  scope: AdminScope,
  db: Database | Transaction = getDatabase(),
) {
  const actor = await requireAdmin(scope, adminId, db);
  const counts = await db.execute(
      sql`select metric,value from private.admin_stats_counts`,
    ),
    queues = await db.execute<{
      queue: string;
      scope: AdminScope;
      total: number;
    }>(sql`select queue,scope,total::int from private.admin_stats_queues`);
  return {
    counts: z.array(metric).parse(counts),
    queues: queues.filter(
      (row) =>
        adminScopes.includes(row.scope) &&
        (hasScope(actor.scopes, row.scope) ||
          (row.queue === "reports" && hasScope(actor.scopes, "moderation"))),
    ),
  };
}
export async function adminQueueCounts(
  adminId: string,
  scope: AdminScope,
  db: Database | Transaction = getDatabase(),
) {
  const actor = await requireAdmin(scope, adminId, db);
  const rows = await db.execute<{
    queue: string;
    scope: AdminScope;
    total: number;
  }>(sql`select queue,scope,total::int from private.admin_stats_queues`);
  return Object.fromEntries(
    rows
      .filter(
        (row) =>
          hasScope(actor.scopes, row.scope) ||
          (row.queue === "reports" && hasScope(actor.scopes, "moderation")),
      )
      .map((row) => [row.queue, row.total]),
  );
}
export async function paymentHealth(
  adminId: string,
  db: Database | Transaction = getDatabase(),
) {
  await requireAdmin("finance", adminId, db);
  const rows = z
    .array(metric)
    .parse(
      await db.execute(
        sql`select metric,value from private.admin_stats_payments`,
      ),
    );
  const health = await getPaymentsHealth(db);
  const latest = z
    .object({
      checkedAt: z.string(),
      transactions: z.number(),
      transfers: z.number(),
      mismatchCount: z.number(),
      balanceDelta: z.number().nullable(),
      cashBalancePesewas: z.number().nullable().default(null),
      paystackBalancePesewas: z.number().nullable().default(null),
      mismatches: z
        .array(
          z.object({
            kind: z.string(),
            reference: z.string().optional(),
            id: z.string().optional(),
          }),
        )
        .default([]),
    })
    .safeParse(health.lastReconcile);
  const values = Object.fromEntries(rows.map((row) => [row.metric, row.value]));
  return {
    metrics: rows,
    latest: latest.success ? latest.data : null,
    alert:
      (values.sweeperLagSeconds ?? Infinity) > 900 ||
      (values.webhookFailures ?? 0) > 0 ||
      (values.signatureFailures ?? 0) > 0 ||
      (latest.success && latest.data.mismatchCount > 0),
  };
}

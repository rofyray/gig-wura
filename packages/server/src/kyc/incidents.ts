import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import {
  getDatabase,
  safetyEvents,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { createLogger } from "../log";

/** A bounded operational incident for the admin queue, never a provider response body. */
export async function recordProviderUnavailable(
  reason: "wallet" | "provider",
  db: Database | Transaction = getDatabase(),
  now = new Date(),
) {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`kyc-incident:smileid:${reason}`},0))`,
    );
    const [existing] = await tx
      .select({ id: safetyEvents.id })
      .from(safetyEvents)
      .where(
        and(
          eq(safetyEvents.type, "provider_unavailable"),
          gte(safetyEvents.createdAt, new Date(now.getTime() - 3_600_000)),
          sql`${safetyEvents.detail}->>'provider' = 'smileid'`,
          sql`${safetyEvents.detail}->>'reason' = ${reason}`,
        ),
      )
      .limit(1);
    if (existing) return;
    await tx
      .insert(safetyEvents)
      .values({
        type: "provider_unavailable",
        detail: { provider: "smileid", reason },
        createdAt: now,
      });
    createLogger("kyc-provider")("kyc.provider_unavailable", {
      provider: "smileid",
      reason,
    });
  });
}

import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { createDatabase } from "@gigwura/db";
import { rateLimits, smsLog, webhookEvents } from "@gigwura/db";
import { prune } from "./prune";
const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);

it("prunes expired terminal records while preserving boundaries, active buckets and pending webhooks", async () => {
  // Roll back the fixture and pruning so it cannot remove another test's records.
  const rollback = new Error("rollback fixture");
  await expect(
    db.transaction(async (tx) => {
      const now = new Date("2001-04-01T00:00:00Z");
      const day = 86_400_000;
      const old = new Date(now.getTime() - 91 * day);
      const boundary30 = new Date(now.getTime() - 30 * day);
      const boundary90 = new Date(now.getTime() - 90 * day);
      const ids = Array.from({ length: 3 }, () => randomUUID());
      await tx
        .insert(webhookEvents)
        .values(
          ids.map((id, i) => ({
            id,
            dedupeKey: id,
            provider: "test",
            event: "test",
            payloadHash: "test",
            receivedAt: i === 1 ? boundary30 : old,
            status: i === 2 ? "received" : "processed",
          })),
        );
      await tx
        .insert(rateLimits)
        .values(
          ids.map((key, i) => ({
            key,
            tokens: "1",
            createdAt: old,
            refilledAt: i === 0 ? old : i === 1 ? boundary30 : now,
          })),
        );
      await tx
        .insert(smsLog)
        .values(
          ids.map((id, i) => ({
            id,
            toHash: "test",
            template: "test",
            provider: "console",
            status: "sent",
            createdAt: i === 0 ? old : i === 1 ? boundary90 : now,
          })),
        );
      expect(await prune(tx, now)).toEqual({
        webhooks: 1,
        rateLimits: 1,
        sms: 1,
      });
      expect(
        await tx
          .select()
          .from(webhookEvents)
          .where(inArray(webhookEvents.id, ids)),
      ).toHaveLength(2);
      expect(
        await tx.select().from(rateLimits).where(inArray(rateLimits.key, ids)),
      ).toHaveLength(2);
      expect(
        await tx.select().from(smsLog).where(inArray(smsLog.id, ids)),
      ).toHaveLength(2);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

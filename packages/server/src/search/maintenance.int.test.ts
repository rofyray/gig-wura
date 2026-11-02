import { afterAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  createDatabase,
  freelancerProfiles,
  scheduledTasks,
  users,
} from "@gigwura/db";
import { rolledBack } from "../securepay/fixtures";
import {
  ensureDiscoveryMaintenance,
  refreshDiscoverySnapshots,
} from "./maintenance";
const url = new URL(process.env.DATABASE_URL!);
if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.port !== "56322")
  throw new Error("Local database required");
const { db, close } = createDatabase(url.href);
afterAll(close);
it("seeds once per day and refreshes bounded pages without changing activity dates", async () =>
  rolledBack(db, async (tx) => {
    for (let i = 0; i < 27; i++) {
      const id = randomUUID();
      await tx.execute(
        sql`insert into auth.users(id,email) values(${id},${id + "@example.test"})`,
      );
      await tx
        .update(users)
        .set({ isFreelancer: true })
        .where(eq(users.id, id));
      await tx
        .insert(freelancerProfiles)
        .values({ userId: id, handle: "maintenance-" + id.slice(0, 18) });
    }
    await ensureDiscoveryMaintenance(tx);
    await ensureDiscoveryMaintenance(tx);
    const tasks = await tx
      .select()
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.type, "refresh_snapshots"),
          eq(scheduledTasks.refId, "00000000-0000-4000-8000-000000000001"),
        ),
      );
    const today = tasks.filter((row) =>
      row.dedupeKey.endsWith(":" + Math.floor(Date.now() / 86_400_000)),
    );
    expect(today).toHaveLength(1);
    const before = await tx
      .select()
      .from(freelancerProfiles)
      .orderBy(asc(freelancerProfiles.userId))
      .limit(26);
    await refreshDiscoverySnapshots(today[0]!, tx);
    const next = await tx
      .select()
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.type, "refresh_snapshots"),
          eq(scheduledTasks.refId, before[24]!.userId),
        ),
      );
    expect(next).toHaveLength(1);
    for (const prior of before.slice(0, 25)) {
      const [after] = await tx
        .select()
        .from(freelancerProfiles)
        .where(eq(freelancerProfiles.userId, prior.userId));
      expect(after!.updatedAt).toEqual(prior.updatedAt);
      expect(Number(after!.rankingScore)).toBeGreaterThanOrEqual(0);
      expect(Number(after!.rankingScore)).toBeLessThanOrEqual(1);
    }
    const [untouched] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, before[25]!.userId));
    expect(untouched!.rankingScore).toBe(before[25]!.rankingScore);
  }));

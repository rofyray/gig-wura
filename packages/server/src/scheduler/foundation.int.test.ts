import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDatabase, scheduledTasks } from "@gigwura/db";
import { enqueueTask, runDueTasks, type TaskHandler } from "./queue";
import { drainOutbox } from "../notify/outbox";
import { consoleEmail, consoleSms } from "../notify/adapters";
const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const db = getDatabase();
const ref = randomUUID();
afterAll(async () => {
  await db.delete(scheduledTasks).where(eq(scheduledTasks.refId, ref));
  await db.$client.end();
});
it("drains with all five pool connections occupied without acquiring a sixth connection", async () => {
  const now = new Date("2000-01-01T00:00:00Z");
  await db.transaction(async (tx) => {
    for (let seq = 0; seq < 5; seq++)
      await enqueueTask(tx, "drain_outbox", ref, now, seq);
  });
  let arrived = 0;
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const handler: TaskHandler = async (_task, tx) => {
    if (++arrived === 5) release();
    await barrier;
    await drainOutbox({
      db: tx,
      clock: { now: () => now },
      adapters: { email: consoleEmail(), sms: consoleSms() },
    });
  };
  const result = await Promise.all(
    Array.from({ length: 5 }, () =>
      runDueTasks({
        db,
        limit: 1,
        clock: { now: () => now },
        handlers: new Map([["drain_outbox", handler]]),
      }),
    ),
  );
  expect(result.reduce((sum, r) => sum + r.done, 0)).toBe(5);
}, 5000);

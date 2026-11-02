import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { createDatabase } from "@gigwura/db";
import { rateLimits, scheduledTasks } from "@gigwura/db";
import {
  cancelTasks,
  enqueueTask,
  retryDelaysMs,
  runDueTasks,
  type TaskHandler,
} from "./queue";

const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
const refs: string[] = [];
afterAll(async () => {
  if (refs.length)
    await db.delete(scheduledTasks).where(inArray(scheduledTasks.refId, refs));
  await close();
});
const reference = () => {
  const id = randomUUID();
  refs.push(id);
  return id;
};
const now = new Date("2001-01-01T00:00:00Z");
function barrier() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

it("cancels unclaimed tasks without waiting for a worker's uncommitted claim", async () => {
  const ref = reference();
  const [held, pending] = await db.transaction(async (tx) => [
    await enqueueTask(tx, "noop", ref, now),
    await enqueueTask(tx, "noop", ref, now, 1),
  ]);
  const locked = barrier();
  const release = barrier();
  const worker = db.transaction(async (tx) => {
    await tx
      .update(scheduledTasks)
      .set({ status: "running" })
      .where(eq(scheduledTasks.id, held));
    locked.resolve();
    await release.promise;
  });
  void worker.catch(locked.reject);
  try {
    await locked.promise;
    const cancelled = await db.transaction(async (tx) => {
      await tx.execute(sql`set local lock_timeout = '500ms'`);
      return cancelTasks(tx, "noop", ref, { skipLocked: true });
    });
    expect(cancelled).toEqual([{ id: pending }]);
  } finally {
    release.resolve();
    await worker;
  }
  expect(
    (
      await db.select().from(scheduledTasks).where(eq(scheduledTasks.id, held))
    )[0]?.status,
  ).toBe("running");
});

it("deduplicates enqueues and never processes a cancelled or future task", async () => {
  const ref = reference();
  const ids = await db.transaction(async (tx) => {
    const a = await enqueueTask(tx, "noop", ref, now);
    const b = await enqueueTask(tx, "noop", ref, now);
    await cancelTasks(tx, "noop", ref);
    await enqueueTask(tx, "noop", ref, new Date("2099-01-01"), 1);
    return [a, b];
  });
  expect(ids[0]).toBe(ids[1]);
  expect(
    await runDueTasks({ db, clock: { now: () => now }, handlers: new Map() }),
  ).toEqual({ done: 0, retried: 0, failed: 0 });
});

it("two concurrent runners execute each task exactly once", async () => {
  const ref = reference();
  await db.transaction(async (tx) => {
    for (let seq = 0; seq < 8; seq++)
      await enqueueTask(tx, "noop", ref, now, seq);
  });
  const seen: string[] = [];
  const handler: TaskHandler = async (task, tx) => {
    seen.push(task.id);
    await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.id, task.id));
  };
  const options = {
    db,
    clock: { now: () => now },
    handlers: new Map([["noop" as const, handler]]),
  };
  const results = await Promise.all([
    runDueTasks(options),
    runDueTasks(options),
  ]);
  expect(results.reduce((sum, r) => sum + r.done, 0)).toBe(8);
  expect(seen.length).toBe(8);
  expect(new Set(seen).size).toBe(8);
  const rows = await db
    .select()
    .from(scheduledTasks)
    .where(eq(scheduledTasks.refId, ref));
  expect(
    rows.every(
      (r) =>
        r.status === "done" &&
        r.attempts === 1 &&
        r.completedAt?.getTime() === now.getTime(),
    ),
  ).toBe(true);
});

it("rolls back handler writes and retries four times before terminal failure", async () => {
  const ref = reference();
  const key = `queue-test:${ref}`;
  const id = await db.transaction((tx) => enqueueTask(tx, "noop", ref, now));
  let instant = now;
  const handler: TaskHandler = async (_task, tx) => {
    await tx.insert(rateLimits).values({ key, tokens: "1" });
    throw new Error("secret provider error +233241234567");
  };
  for (let attempt = 1; attempt <= 5; attempt++) {
    const result = await runDueTasks({
      db,
      clock: { now: () => instant },
      handlers: new Map([["noop", handler]]),
    });
    expect(result).toEqual({
      done: 0,
      retried: attempt < 5 ? 1 : 0,
      failed: attempt === 5 ? 1 : 0,
    });
    expect(
      await db.select().from(rateLimits).where(eq(rateLimits.key, key)),
    ).toHaveLength(0);
    const [row] = await db
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.id, id));
    expect(row?.attempts).toBe(attempt);
    expect(row?.lastError).toBe("handler_failed");
    if (attempt < 5) {
      expect(row?.runAt.getTime()).toBe(
        instant.getTime() + retryDelaysMs[attempt - 1]!,
      );
      instant = row!.runAt;
    } else expect(row?.status).toBe("failed");
  }
});

it("runs external callbacks only after committed state and preserves a recovery task", async () => {
  const ref = reference(),
    recovery = reference();
  await db.transaction((tx) => enqueueTask(tx, "noop", ref, now));
  let observed = false;
  const handler: TaskHandler = async (_task, tx) => {
    await enqueueTask(tx, "noop", recovery, new Date("2099-01-01"));
    return {
      afterCommit: async () => {
        const rows = await db
          .select()
          .from(scheduledTasks)
          .where(eq(scheduledTasks.refId, ref));
        expect(rows[0]?.status).toBe("done");
        expect(
          await db
            .select()
            .from(scheduledTasks)
            .where(eq(scheduledTasks.refId, recovery)),
        ).toHaveLength(1);
        observed = true;
      },
    };
  };
  await runDueTasks({
    db,
    clock: { now: () => now },
    handlers: new Map([["noop", handler]]),
  });
  expect(observed).toBe(true);
});

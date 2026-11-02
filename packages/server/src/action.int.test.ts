import { randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { createDatabase, scheduledTasks } from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { createAction } from "./action";
import { enqueueTask } from "./scheduler/queue";

const url = process.env.DATABASE_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Action integration tests require the local database");
const connection = createDatabase(url);
const ref = randomUUID();
const reportError = vi.fn();
const action = createAction({
  getSessionUser: () => Promise.resolve({ id: ref, status: "active" }),
  withTx: (fn) => connection.db.transaction(fn),
  consumeRateLimit: () => Promise.resolve(true),
  reportError,
});
afterAll(async () => {
  await connection.db
    .delete(scheduledTasks)
    .where(eq(scheduledTasks.refId, ref));
  await connection.close();
});

it("commits successful action writes and returns their result", async () => {
  const run = action(z.string(), async (input, { tx, user }) => {
    await enqueueTask(tx, "noop", user.id, new Date("2100-01-01"), 0);
    return input;
  });
  expect(await run("saved")).toEqual({ ok: true, data: "saved" });
  expect(
    await connection.db
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, ref)),
  ).toHaveLength(1);
});

it("rolls back handler writes before returning domain and unknown failures", async () => {
  for (const [seq, error] of [
    [1, new DomainError("FORBIDDEN")],
    [2, new Error("private account information")],
  ] as const) {
    const run = action(z.string(), async (_input, { tx }) => {
      await enqueueTask(tx, "noop", ref, new Date("2100-01-01"), seq);
      throw error;
    });
    expect(await run("input")).toMatchObject({
      ok: false,
      errorKey: seq === 1 ? "errors.forbidden" : "errors.generic",
    });
  }
  expect(
    await connection.db
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, ref)),
  ).toHaveLength(1);
  expect(reportError).toHaveBeenCalledOnce();
});

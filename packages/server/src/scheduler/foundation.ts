import "server-only";
import { getDatabase, type Database } from "@gigwura/db";
import { clock } from "../clock";
import { drainOutbox } from "../notify/outbox";
import {
  enqueueTask,
  registerTaskHandler,
  runDueTasks,
  type TaskHandler,
} from "./queue";
import { prune } from "./prune";
import { registerPaymentTaskHandlers } from "./payments";
const systemRef = "00000000-0000-4000-8000-000000000001";
const noop: TaskHandler = () => Promise.resolve();
const pruneHandler: TaskHandler = async (_task, tx) => {
  await prune(tx);
};
const outboxHandler: TaskHandler = async (_task, tx) => {
  await drainOutbox({ db: tx });
};
export async function sweep(db: Database = getDatabase()) {
  registerPaymentTaskHandlers();
  registerTaskHandler("noop", noop);
  registerTaskHandler("prune", pruneHandler);
  registerTaskHandler("drain_outbox", outboxHandler);
  const now = clock.now();
  await db.transaction(async (tx) => {
    await enqueueTask(
      tx,
      "noop",
      systemRef,
      now,
      Math.floor(now.getTime() / 300_000),
    );
    await enqueueTask(
      tx,
      "drain_outbox",
      systemRef,
      now,
      Math.floor(now.getTime() / 300_000),
    );
    await enqueueTask(
      tx,
      "prune",
      systemRef,
      now,
      Math.floor(now.getTime() / 86_400_000),
    );
  });
  return runDueTasks({ db });
}

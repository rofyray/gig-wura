import "server-only";
import { and, eq, lte, sql } from "drizzle-orm";
import { getDatabase, type Database, type Transaction } from "@gigwura/db";
import { scheduledTasks } from "@gigwura/db";
import type { TaskType } from "@gigwura/shared/enums";
import { clock, type Clock } from "../clock";
import { createLogger } from "../log";

export type Task = typeof scheduledTasks.$inferSelect;
export type TaskHandler = (task: Task, tx: Transaction) => Promise<void>;
const handlers = new Map<TaskType, TaskHandler>();
const referenceTables: Record<TaskType, string> = {
  run_refund: "refunds",
  verify_payment: "payments",
  auto_approve: "milestones",
  remind_approval: "milestones",
  clear_funds: "clearing_items",
  run_payout: "users",
  verify_payout: "payouts",
  open_cycle: "contracts",
  remind_funding: "milestones",
  publish_reviews: "contracts",
  escalate_request: "contract_requests",
  expire_offer: "offers",
  requirements_deadline: "contracts",
  dispute_response_deadline: "disputes",
  reset_allowances: "users",
  stale_job_nudge: "jobs",
  drain_outbox: "system",
  refresh_snapshots: "system",
  prune: "system",
  kyc_retry_poll: "kyc_verifications",
  expire_credentials: "credentials",
  data_export: "data_rights_requests",
  account_purge: "data_rights_requests",
  run_payout_retry_same_ref: "payouts",
  noop: "system",
};
export function registerTaskHandler(type: TaskType, handler: TaskHandler) {
  const existing = handlers.get(type);
  if (existing && existing !== handler)
    throw new Error(`Task handler already registered: ${type}`);
  handlers.set(type, handler);
}

/** The registry signature in DRIVER §3.5 is authoritative; callers never choose a table. */
export async function enqueueTask(
  tx: Transaction,
  type: TaskType,
  refId: string,
  runAt: Date,
  seq = 0,
) {
  if (
    !Number.isSafeInteger(seq) ||
    seq < 0 ||
    !Number.isFinite(runAt.getTime())
  )
    throw new RangeError("Invalid task schedule");
  const dedupeKey = `${type}:${refId}:${seq}`;
  const [inserted] = await tx
    .insert(scheduledTasks)
    .values({
      type,
      refTable: referenceTables[type],
      refId,
      runAt,
      dedupeKey,
    })
    .onConflictDoNothing({ target: scheduledTasks.dedupeKey })
    .returning({ id: scheduledTasks.id });
  if (inserted) return inserted.id;
  const [existing] = await tx
    .select({ id: scheduledTasks.id })
    .from(scheduledTasks)
    .where(eq(scheduledTasks.dedupeKey, dedupeKey));
  if (!existing) throw new Error("Task disappeared during enqueue");
  return existing.id;
}

export async function cancelTasks(
  tx: Transaction,
  type: TaskType,
  refId: string,
) {
  return tx
    .update(scheduledTasks)
    .set({ status: "cancelled", lockedAt: null })
    .where(
      and(
        eq(scheduledTasks.type, type),
        eq(scheduledTasks.refId, refId),
        eq(scheduledTasks.status, "pending"),
      ),
    )
    .returning({ id: scheduledTasks.id });
}

export const retryDelaysMs = [60_000, 300_000, 1_800_000, 7_200_000] as const;

/**
 * Holds the row lock through the handler and completion. Database effects and
 * completion commit together; a crashed worker rolls back and releases its lock.
 * A savepoint rolls back failed handler effects while preserving the attempt.
 * Handlers doing external I/O must use provider idempotency keys and bounded timeouts.
 */
export async function runDueTasks(
  options: {
    limit?: number;
    budgetMs?: number;
    db?: Database;
    clock?: Clock;
    handlers?: ReadonlyMap<TaskType, TaskHandler>;
  } = {},
) {
  const db = options.db ?? getDatabase();
  const time = options.clock ?? clock;
  const registry = options.handlers ?? handlers;
  const limit = options.limit ?? 50;
  const budgetMs = options.budgetMs ?? 9000;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isFinite(budgetMs) ||
    budgetMs < 1 ||
    budgetMs > 9000
  )
    throw new RangeError("Invalid sweeper bounds");
  const started = performance.now();
  const result = { done: 0, retried: 0, failed: 0 };
  for (
    let count = 0;
    count < limit && performance.now() - started < budgetMs;
    count++
  ) {
    const outcome = await db.transaction(async (tx) => {
      const [task] = await tx
        .select()
        .from(scheduledTasks)
        .where(
          and(
            eq(scheduledTasks.status, "pending"),
            lte(scheduledTasks.runAt, time.now()),
          ),
        )
        .orderBy(scheduledTasks.runAt, scheduledTasks.id)
        .limit(1)
        .for("update", { skipLocked: true });
      if (!task) return null;
      const attempt = task.attempts + 1;
      await tx
        .update(scheduledTasks)
        .set({ status: "running", lockedAt: time.now(), attempts: attempt })
        .where(eq(scheduledTasks.id, task.id));
      try {
        const handler = registry.get(task.type);
        if (!handler) throw new Error("Task handler not registered");
        await tx.transaction((savepoint) =>
          handler({ ...task, attempts: attempt, status: "running" }, savepoint),
        );
        await tx
          .update(scheduledTasks)
          .set({
            status: "done",
            lockedAt: null,
            lastError: null,
            completedAt: time.now(),
          })
          .where(eq(scheduledTasks.id, task.id));
        return "done" as const;
      } catch (error) {
        createLogger(task.id)("task.failed", {
          type: task.type,
          attempt,
          error,
        });
        const delay = retryDelaysMs[attempt - 1];
        await tx
          .update(scheduledTasks)
          .set({
            status: delay === undefined ? "failed" : "pending",
            lockedAt: null,
            lastError: "handler_failed",
            runAt:
              delay === undefined
                ? task.runAt
                : new Date(time.now().getTime() + delay),
          })
          .where(eq(scheduledTasks.id, task.id));
        return delay === undefined ? ("failed" as const) : ("retried" as const);
      }
    });
    if (!outcome) break;
    result[outcome]++;
  }
  return result;
}

export async function getCronLastRunAgeSeconds(
  db: Database,
  now = clock.now(),
) {
  const [row] = await db
    .select({ at: sql<Date | null>`max(${scheduledTasks.completedAt})` })
    .from(scheduledTasks)
    .where(
      and(eq(scheduledTasks.type, "noop"), eq(scheduledTasks.status, "done")),
    );
  return row?.at
    ? Math.max(
        0,
        Math.floor((now.getTime() - new Date(row.at).getTime()) / 1000),
      )
    : null;
}

import "server-only";
import { eq, lt } from "drizzle-orm";
import { jobs, proposalAllowances, type Transaction } from "@gigwura/db";
import { z } from "zod";
import { clock } from "../clock";
import { notify } from "../notify";
import {
  enqueueTask,
  registerTaskHandler,
  type Task,
} from "../scheduler/queue";
import { jobConfig, lockedJob, shiftedDate } from "./common";
import { endJob } from "./service";

/** Idempotent initial monthly seed; subsequent periods are scheduled by the handler. */
export async function ensureJobMaintenance(tx: Transaction) {
  const month = structuredClone(clock.now());
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  await enqueueTask(
    tx,
    "reset_allowances",
    "00000000-0000-4000-8000-000000000001",
    month,
    month.getTime(),
  );
}

export async function staleJobNudge(task: Task, tx: Transaction) {
  const job = await lockedJob(tx, task.refId);
  if (job.status !== "open") return;
  const config = await jobConfig(tx);
  const activity = job.lastClientActivityAt ?? job.publishedAt ?? job.createdAt;
  const due = shiftedDate(activity, config.timers.job_stale_days);
  if (due > clock.now()) {
    await enqueueTask(tx, "stale_job_nudge", job.id, due, activity.getTime());
    return;
  }
  const metadata = z
    .record(z.string(), z.unknown())
    .catch({})
    .parse(job.moderation ?? {});
  const state = z
    .object({
      activity_at: z.string(),
      count: z.number().int().nonnegative(),
      last_at: z.string(),
    })
    .safeParse(metadata.nudges);
  const nudges =
    state.success && state.data.activity_at === activity.toISOString()
      ? state.data.count
      : 0;
  if (nudges > 0 && state.success) {
    const last = structuredClone(clock.now());
    last.setTime(Date.parse(state.data.last_at));
    const nextDue = shiftedDate(last, config.timers.job_stale_days);
    if (nextDue > clock.now()) {
      await enqueueTask(
        tx,
        "stale_job_nudge",
        job.id,
        nextDue,
        nextDue.getTime(),
      );
      return;
    }
  }
  if (nudges >= 2) {
    await endJob(tx, job.id, "closed", true);
    return;
  }
  await notify(tx, job.clientId, "job_stale_nudge", {
    jobId: job.id,
    job: job.title,
  });
  await tx
    .update(jobs)
    .set({
      moderation: {
        ...metadata,
        nudges: {
          activity_at: activity.toISOString(),
          count: nudges + 1,
          last_at: clock.now().toISOString(),
        },
      },
    })
    .where(eq(jobs.id, job.id));
  await enqueueTask(
    tx,
    "stale_job_nudge",
    job.id,
    shiftedDate(clock.now(), config.timers.job_stale_days),
    clock.now().getTime() + nudges + 1,
  );
}
export async function resetAllowances(task: Task, tx: Transaction) {
  const cutoff = structuredClone(clock.now());
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 3, 1);
  await tx
    .delete(proposalAllowances)
    .where(lt(proposalAllowances.period, cutoff.toISOString().slice(0, 7)));
  const next = structuredClone(clock.now());
  next.setUTCMonth(next.getUTCMonth() + 1, 1);
  next.setUTCHours(0, 0, 0, 0);
  await enqueueTask(tx, "reset_allowances", task.refId, next, next.getTime());
}
export function registerJobTaskHandlers() {
  registerTaskHandler("stale_job_nudge", staleJobNudge);
  registerTaskHandler("reset_allowances", resetAllowances);
}

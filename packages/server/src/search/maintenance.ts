import "server-only";
import { asc, gt } from "drizzle-orm";
import { freelancerProfiles, type Transaction } from "@gigwura/db";
import { registerDailyMaintenance } from "../scheduler/foundation";
import { recomputeRanking, platformMeanRating } from "./index";
import { refreshServiceSnapshots } from "../services/index";
import { clock } from "../clock";
import {
  enqueueTask,
  registerTaskHandler,
  type TaskHandler,
} from "../scheduler/queue";
export async function refreshRanking(tx: Transaction) {
  const mean = await platformMeanRating(tx);
  let after: string | undefined;
  for (;;) {
    const rows = await tx
      .select({ id: freelancerProfiles.userId })
      .from(freelancerProfiles)
      .where(after ? gt(freelancerProfiles.userId, after) : undefined)
      .orderBy(asc(freelancerProfiles.userId))
      .limit(25);
    for (const row of rows) await recomputeRanking(row.id, tx, mean);
    if (rows.length < 25) break;
    after = rows.at(-1)!.id;
  }
}
export function registerRankingMaintenance() {
  registerDailyMaintenance(refreshRanking);
}

const maintenanceRef = "00000000-0000-4000-8000-000000000001";
/** One bounded page per task keeps a large directory within the sweeper budget. */
export const refreshDiscoverySnapshots: TaskHandler = async (task, tx) => {
  const after = task.refId === maintenanceRef ? undefined : task.refId;
  const rows = await tx
    .select({ id: freelancerProfiles.userId })
    .from(freelancerProfiles)
    .where(after ? gt(freelancerProfiles.userId, after) : undefined)
    .orderBy(asc(freelancerProfiles.userId))
    .limit(25);
  const mean = await platformMeanRating(tx);
  for (const row of rows) {
    await recomputeRanking(row.id, tx, mean);
    await refreshServiceSnapshots(row.id, tx);
  }
  if (rows.length === 25)
    await enqueueTask(
      tx,
      "refresh_snapshots",
      rows.at(-1)!.id,
      clock.now(),
      Number(task.dedupeKey.split(":").at(-1)),
    );
};
export async function ensureDiscoveryMaintenance(tx: Transaction) {
  const now = clock.now();
  await enqueueTask(
    tx,
    "refresh_snapshots",
    maintenanceRef,
    now,
    Math.floor(now.getTime() / 86_400_000),
  );
}
export function registerDiscoveryTaskHandlers() {
  registerTaskHandler("refresh_snapshots", refreshDiscoverySnapshots);
}

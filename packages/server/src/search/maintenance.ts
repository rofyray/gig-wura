import "server-only";
import { asc, gt } from "drizzle-orm";
import { freelancerProfiles, type Transaction } from "@gigwura/db";
import { registerDailyMaintenance } from "../scheduler/foundation";
import { recomputeRanking, platformMeanRating } from "./index";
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

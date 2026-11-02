import "server-only";
import { eq, sql } from "drizzle-orm";
import { freelancerProfiles, type Transaction } from "@gigwura/db";
import { refreshProfileSnapshots } from "../users";
/** Recompute aggregates instead of incrementing, so terminal retries are harmless. */
export async function refreshContractStats(
  tx: Transaction,
  freelancerId: string,
) {
  await tx
    .update(freelancerProfiles)
    .set({
      stats: sql`coalesce(${freelancerProfiles.stats},'{}'::jsonb)||jsonb_build_object('completed_contracts',(select count(*) from contracts where freelancer_id=${freelancerId} and state='completed'),'last_completed_at',(select max(completed_at) from contracts where freelancer_id=${freelancerId} and state='completed'))`,
    })
    .where(eq(freelancerProfiles.userId, freelancerId));
  await refreshProfileSnapshots(tx, freelancerId);
}

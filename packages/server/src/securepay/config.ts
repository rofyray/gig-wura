import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  getDatabase,
  platformConfig,
  type Database,
  type Transaction,
} from "@gigwura/db";
const integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const configSchema = z.object({
  platformFeeBps: integer.max(10000),
  processingFeeBps: integer.max(10000),
  timers: z.object({
    clearance_days: integer,
    auto_approve_days: integer,
    funding_pending_verify_minutes: integer,
  }),
  limits: z.object({
    min_milestone_pesewas: integer.positive(),
    max_milestone_pesewas: integer.positive(),
    transfer_min_pesewas: integer.positive(),
    transfer_max_pesewas: integer.positive(),
    momo_single_payout_max_pesewas: integer.positive(),
  }),
  flags: z.object({ auto_payout_enabled: z.boolean() }),
});
export async function paymentConfig(
  db: Database | Transaction = getDatabase(),
) {
  const [row] = await db
    .select()
    .from(platformConfig)
    .where(eq(platformConfig.id, 1));
  return configSchema.parse(row);
}
export async function getPublicFeeConfig() {
  const c = await paymentConfig();
  return {
    platformFeeBps: c.platformFeeBps,
    processingFeeBps: c.processingFeeBps,
    timers: {
      autoApproveDays: c.timers.auto_approve_days,
      clearanceDays: c.timers.clearance_days,
    },
    limits: {
      minMilestonePesewas: c.limits.min_milestone_pesewas,
      transferMinPesewas: c.limits.transfer_min_pesewas,
      momoSinglePayoutMaxPesewas: c.limits.momo_single_payout_max_pesewas,
    },
  };
}

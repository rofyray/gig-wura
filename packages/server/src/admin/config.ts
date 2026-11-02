import "server-only";
import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import {
  getDatabase,
  platformConfig,
  platformConfigHistory,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { platformConfigSchema } from "@gigwura/shared/schemas/config";
import { DomainError } from "@gigwura/shared/errors";
import { adminAction } from "./action";
export function configValues(row: typeof platformConfig.$inferSelect) {
  return platformConfigSchema.parse({
    platformFeeBps: row.platformFeeBps,
    processingFeeBps: row.processingFeeBps,
    timers: row.timers,
    limits: row.limits,
    flags: row.flags,
  });
}
function historyValues(raw: unknown) {
  const row = z
    .object({
      platform_fee_bps: z.number(),
      processing_fee_bps: z.number(),
      timers: z.unknown(),
      limits: z.unknown(),
      flags: z.unknown(),
    })
    .parse(raw);
  return platformConfigSchema.parse({
    platformFeeBps: row.platform_fee_bps,
    processingFeeBps: row.processing_fee_bps,
    timers: row.timers,
    limits: row.limits,
    flags: row.flags,
  });
}
let cached:
  { expires: number; value: typeof platformConfig.$inferSelect } | undefined;
export async function getConfig() {
  if (cached && cached.expires > Date.now())
    return structuredClone(cached.value);
  const [row] = await getDatabase()
    .select()
    .from(platformConfig)
    .where(eq(platformConfig.id, 1));
  if (!row) throw new DomainError("VALIDATION");
  cached = { expires: Date.now() + 30000, value: row };
  return structuredClone(row);
}
async function update(
  tx: Transaction,
  adminId: string,
  input: z.infer<typeof platformConfigSchema>,
  expectedVersion: number,
) {
  const [before] = await tx
    .select()
    .from(platformConfig)
    .where(eq(platformConfig.id, 1))
    .for("update");
  if (!before || before.version !== expectedVersion)
    throw new DomainError("VALIDATION");
  const next = platformConfigSchema.parse(input);
  // The existing version_config trigger owns version increments and history snapshots.
  const [after] = await tx
    .update(platformConfig)
    .set({
      ...next,
      updatedBy: adminId,
      updatedAt: new Date(),
    })
    .where(eq(platformConfig.id, 1))
    .returning();
  return {
    result: after!,
    audit: {
      action: "config.update",
      target: { table: "platform_config", id: "1" },
      before: configValues(before),
      after: next,
    },
  };
}
export function createConfigActions(db?: Database | Transaction) {
  const options = { requireReason: true, ...(db ? { db } : {}) };
  return {
    save: adminAction(
      "super",
      z.strictObject({
        config: platformConfigSchema,
        expectedVersion: z.number().int().positive(),
        reason: z.string().trim().min(10).max(2000),
      }),
      async (input, { tx, adminId }) =>
        update(tx, adminId, input.config, input.expectedVersion),
      options,
    ),
    restore: adminAction(
      "super",
      z.strictObject({
        version: z.number().int().positive(),
        expectedVersion: z.number().int().positive(),
        reason: z.string().trim().min(10).max(2000),
      }),
      async (input, { tx, adminId }) => {
        const [history] = await tx
          .select()
          .from(platformConfigHistory)
          .where(eq(platformConfigHistory.version, input.version));
        if (!history) throw new DomainError("VALIDATION");
        const result = await update(
          tx,
          adminId,
          historyValues(history.snapshot),
          input.expectedVersion,
        );
        return {
          ...result,
          audit: { ...result.audit, action: "config.restore" },
        };
      },
      options,
    ),
  };
}
export async function configHistory(
  db: Database | Transaction = getDatabase(),
) {
  const rows = await db
    .select()
    .from(platformConfigHistory)
    .orderBy(desc(platformConfigHistory.version))
    .limit(50);
  return rows.map((row) => ({ ...row, snapshot: historyValues(row.snapshot) }));
}

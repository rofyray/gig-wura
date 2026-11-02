import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  users,
  jobs,
  platformConfig,
  subcategories,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { idSchema } from "@gigwura/shared/schemas/common";
import { clock } from "../clock";

export const jobConfigSchema = z.object({
  platformFeeBps: z.number().int().min(0).max(10000),
  limits: z.object({
    min_milestone_pesewas: z.number().int().positive(),
    max_milestone_pesewas: z.number().int().positive(),
    proposal_monthly_allowance: z.number().int().nonnegative(),
    proposal_cap_per_job: z.number().int().positive(),
  }),
  timers: z.object({
    job_stale_days: z.number().int().positive(),
    offer_expiry_days: z.number().int().positive(),
  }),
});
export async function jobConfig(tx: Transaction) {
  const [row] = await tx
    .select()
    .from(platformConfig)
    .where(eq(platformConfig.id, 1));
  return jobConfigSchema.parse(row);
}
export async function activeUser(
  tx: Transaction,
  userId: string,
  mode?: "client" | "freelancer",
) {
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, idSchema.parse(userId)))
    // Authorize against a stable status without serializing independent actions.
    // SHARE permits other authorization/FK reads but blocks suspension updates.
    .for("share");
  if (!user || user.status !== "active") throw new DomainError("SUSPENDED");
  if (
    (mode === "client" && !user.isClient) ||
    (mode === "freelancer" && !user.isFreelancer)
  )
    throw new DomainError("FORBIDDEN");
  return user;
}
export async function lockedJob(tx: Transaction, jobId: string) {
  const [job] = await tx
    .select()
    .from(jobs)
    .where(eq(jobs.id, idSchema.parse(jobId)))
    .for("update");
  if (!job) throw new DomainError("FORBIDDEN");
  return job;
}
export async function ownedJob(tx: Transaction, userId: string, jobId: string) {
  const job = await lockedJob(tx, jobId);
  if (job.clientId !== userId) throw new DomainError("FORBIDDEN");
  await activeUser(tx, userId, "client");
  return job;
}
export async function validCategory(
  tx: Transaction,
  categoryId: string,
  subcategoryId: string,
) {
  const [category] = await tx
    .select()
    .from(subcategories)
    .where(
      and(
        eq(subcategories.id, subcategoryId),
        eq(subcategories.categoryId, categoryId),
        eq(subcategories.archived, false),
      ),
    );
  if (!category) throw new DomainError("VALIDATION");
  return category;
}
export function shiftedDate(date: Date, days: number) {
  const result = structuredClone(date);
  result.setTime(date.getTime() + days * 86400000);
  return result;
}
export const monthPeriod = () => clock.now().toISOString().slice(0, 7);

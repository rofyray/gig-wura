import "server-only";
import { z } from "zod";
import { eq } from "drizzle-orm";
import {
  getDatabase,
  jobs,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { adminAction } from "./action";
import { requireAdmin } from "./context";
import { moderateJob, reviewPublishedJob } from "../jobs/index";
export interface AdminJobAdapter {
  moderate(
    tx: Transaction,
    adminId: string,
    id: string,
    decision: "open" | "rejected",
    reasons: string[],
    note: string,
  ): Promise<unknown>;
  reviewPublished(
    tx: Transaction,
    adminId: string,
    id: string,
    decision: "keep" | "close",
    reasons: string[],
    note: string,
  ): Promise<unknown>;
}
const jobAdapter: AdminJobAdapter = {
  moderate: moderateJob,
  reviewPublished: (tx, adminId, id, decision, reasons, note) =>
    reviewPublishedJob(tx, id, decision, reasons, note, adminId),
};
export function createAdminModeration(
  adapter: AdminJobAdapter = jobAdapter,
  db: Database | Transaction = getDatabase(),
) {
  return {
    async job(adminId: string, id: string) {
      await requireAdmin("moderation", adminId, db);
      z.uuid().parse(id);
      const [row] = await db
        .select({
          id: jobs.id,
          title: jobs.title,
          description: jobs.description,
          status: jobs.status,
          budgetMinPesewas: jobs.budgetMinPesewas,
          budgetMaxPesewas: jobs.budgetMaxPesewas,
          skills: jobs.skills,
          moderation: jobs.moderation,
        })
        .from(jobs)
        .where(eq(jobs.id, id));
      if (!row) throw new DomainError("FORBIDDEN");
      return {
        ...row,
        actionsAvailable:
          row.status === "pending_review" ||
          (row.status === "open" &&
            z
              .object({ review_required: z.boolean().optional() })
              .catch({})
              .parse(row.moderation).review_required === true),
      };
    },
    change: adminAction(
      "moderation",
      z.strictObject({
        id: z.uuid(),
        decision: z.enum(["open", "rejected", "keep", "close"]),
        reasons: z.array(z.string().trim().min(1).max(100)).max(10),
        note: z.string().trim().max(2000),
        reason: z.string().trim().min(10).max(2000),
      }),
      async (input, { tx, adminId }) => {
        const result =
          input.decision === "open" || input.decision === "rejected"
            ? await adapter.moderate(
                tx,
                adminId,
                input.id,
                input.decision,
                input.reasons,
                input.note,
              )
            : await adapter.reviewPublished(
                tx,
                adminId,
                input.id,
                input.decision,
                input.reasons,
                input.note,
              );
        return {
          result,
          audit: {
            action: "admin.job.moderate",
            target: { table: "jobs", id: input.id },
            after: { decision: input.decision },
          },
        };
      },
      { db, requireReason: true },
    ),
  };
}

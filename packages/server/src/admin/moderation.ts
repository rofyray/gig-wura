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
export function createAdminModeration(
  adapter?: AdminJobAdapter,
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
      return { ...row, actionsAvailable: !!adapter };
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
        if (!adapter) throw new DomainError("VALIDATION");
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

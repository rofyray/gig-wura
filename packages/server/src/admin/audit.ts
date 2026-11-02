import "server-only";
import { z } from "zod";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import {
  auditLogs,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { requireAdmin } from "./context";
import { optionalQuery, queryPage } from "./query";
import { redactAudit } from "./action";
export const auditQuerySchema = z
  .object({
    actor: optionalQuery(z.uuid()),
    action: optionalQuery(z.string().trim().max(100)),
    target: optionalQuery(z.string().trim().max(100)),
    from: optionalQuery(z.coerce.date()),
    to: optionalQuery(z.coerce.date()),
    page: queryPage,
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    path: ["to"],
    message: "Invalid date range",
  });
export async function listAudit(
  adminId: string,
  raw: unknown,
  db: Database | Transaction = getDatabase(),
) {
  await requireAdmin("super", adminId, db);
  const q = auditQuerySchema.parse(raw);
  const rows = await db
    .select()
    .from(auditLogs)
    .where(
      and(
        q.actor ? eq(auditLogs.actorId, q.actor) : undefined,
        q.action ? eq(auditLogs.action, q.action) : undefined,
        q.target ? eq(auditLogs.targetId, q.target) : undefined,
        q.from ? gte(auditLogs.createdAt, q.from) : undefined,
        q.to
          ? lte(
              auditLogs.createdAt,
              new Date(
                Date.UTC(
                  q.to.getUTCFullYear(),
                  q.to.getUTCMonth(),
                  q.to.getUTCDate(),
                  23,
                  59,
                  59,
                  999,
                ),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(51)
    .offset((q.page - 1) * 50);
  return rows.map((row) => ({
    ...row,
    before: redactAudit(row.before),
    after: redactAudit(row.after),
    reason: String(redactAudit(row.reason)),
  }));
}
function csvCell(value: unknown) {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return `"${(/^[=+@\-\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
}
export async function exportAudit(
  adminId: string,
  db: Database | Transaction = getDatabase(),
  now = new Date(),
) {
  await requireAdmin("super", adminId, db);
  const rows = await db
    .select({
      id: auditLogs.id,
      actor: auditLogs.actorId,
      action: auditLogs.action,
      target: auditLogs.targetId,
      createdAt: auditLogs.createdAt,
      reason: auditLogs.reason,
    })
    .from(auditLogs)
    .where(
      and(
        gte(auditLogs.createdAt, new Date(now.getTime() - 90 * 86400000)),
        lte(auditLogs.createdAt, now),
      ),
    )
    .orderBy(auditLogs.createdAt, auditLogs.id);
  return [
    "id,actor,action,target,created_at,reason",
    ...rows.map((r) =>
      [
        r.id,
        r.actor,
        r.action,
        r.target,
        r.createdAt.toISOString(),
        redactAudit(r.reason),
      ]
        .map(csvCell)
        .join(","),
    ),
  ].join("\r\n");
}

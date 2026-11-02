import "server-only";
import { z } from "zod";
import {
  auditLogs,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import {
  requireAdmin,
  requireAdminAny,
  type AdminActor,
  type AdminRequirement,
} from "./context";
const privateKey =
  /password|secret|token|email|phone|card|account.?number|verified.?name|display.?name|payload|body|note|address|ip.?address|evidence|image/i;
/** Audit callers pass compact state snapshots; never provider payloads or free text. */
export function redactAudit(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[redacted]";
  if (value === null || typeof value === "number" || typeof value === "boolean")
    return value;
  if (typeof value === "string")
    return value
      .slice(0, 500)
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[redacted]")
      .replace(/(?:\+?\d[\d ()-]{7,}\d)/g, "[redacted]");
  if (Array.isArray(value))
    return value.slice(0, 50).map((v) => redactAudit(v, depth + 1));
  if (typeof value === "object" && value)
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 50)
        .map(([k, v]) => [
          k,
          privateKey.test(k) ? "[redacted]" : redactAudit(v, depth + 1),
        ]),
    );
  return null;
}
export interface AuditEntry {
  action: string;
  target: { table: string; id: string };
  before?: unknown;
  after?: unknown;
}
export async function writeAudit(
  tx: Transaction,
  actor: AdminActor,
  action: string,
  target: AuditEntry["target"],
  before: unknown,
  after: unknown,
  reason: string,
) {
  await tx.insert(auditLogs).values({
    actorId: actor.adminId,
    scopes: actor.scopes,
    action,
    targetTable: target.table,
    targetId: target.id,
    before: redactAudit(before),
    after: redactAudit(after),
    reason: String(redactAudit(reason)),
  });
}
export function adminAction<S extends z.ZodType, R>(
  scope: AdminRequirement,
  schema: S,
  handler: (
    input: z.output<S>,
    ctx: AdminActor & { tx: Transaction },
  ) => Promise<{ result: R; audit: AuditEntry }>,
  options: { requireReason?: boolean; db?: Database | Transaction } = {},
) {
  return async (userId: string, raw: unknown) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) throw new DomainError("VALIDATION");
    const supplied = z
      .object({ reason: z.string().trim().max(2000).optional() })
      .safeParse(raw);
    const reason = supplied.success ? (supplied.data.reason ?? "") : "";
    if (options.requireReason && reason.length < 10)
      throw new DomainError("VALIDATION");
    return (options.db ?? getDatabase()).transaction(async (tx) => {
      const actor =
        typeof scope === "string"
          ? await requireAdmin(scope, userId, tx)
          : await requireAdminAny(scope, userId, tx);
      const { result, audit } = await handler(parsed.data, { ...actor, tx });
      await writeAudit(
        tx,
        actor,
        audit.action,
        audit.target,
        audit.before,
        audit.after,
        reason,
      );
      return result;
    });
  };
}

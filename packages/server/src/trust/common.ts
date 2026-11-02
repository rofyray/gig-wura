import "server-only";
import { and, eq, sql } from "drizzle-orm";
import {
  contracts,
  users,
  platformConfig,
  conversations,
  contractActivity,
  auditLogs,
  type Transaction,
  type Database,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import type { ActivityType } from "@gigwura/shared/enums";
import { z } from "zod";
import { clock } from "../clock";
import { lockContract as lockContractWork } from "../contracts/common";
import { currentAuthContext } from "../auth/context";
import { requireAdminScope } from "../auth/admin";
import { postSystemMessage } from "../messaging/messages";
import { notify } from "../notify";
export type Connection = Database | Transaction;
export const DAY = 86_400_000;
export async function active(tx: Connection, id: string) {
  const [user] = await tx.select().from(users).where(eq(users.id, id));
  if (!user) throw new DomainError("UNAUTHENTICATED");
  if (user.status !== "active") throw new DomainError("SUSPENDED");
  return user;
}
export function participant(c: typeof contracts.$inferSelect, id: string) {
  if (id !== c.clientId && id !== c.freelancerId)
    throw new DomainError("FORBIDDEN");
  return id === c.clientId ? c.freelancerId : c.clientId;
}
/** All trust changes use the contract engine's milestone -> contract lock order. */
export async function lockContract(tx: Transaction, id: string) {
  const { c, ms } = await lockContractWork(tx, id);
  return { contract: c, milestones: ms };
}

const configSchema = z.object({
  timers: z.object({
    review_window_days: z.number().int().positive(),
    response_window_days: z.number().int().positive(),
    dispute_decision_target_days: z.number().int().positive(),
    auto_approve_days: z.number().int().positive(),
  }),
  limits: z.record(z.string(), z.number()),
});
export async function trustConfig(tx: Connection) {
  const [row] = await tx
    .select()
    .from(platformConfig)
    .where(eq(platformConfig.id, 1));
  return configSchema.parse(row);
}
/** Advisory identity serializes quotas/dedupes without locking money-bearing users. */
export async function quota(
  tx: Transaction,
  userId: string,
  kind: "reviews" | "reports" | "disputes",
  fallback: number,
) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`trust:${kind}:${userId}`},0))`,
  );
  const { limits } = await trustConfig(tx),
    limit = limits[`${kind}_per_day`] ?? fallback;
  const table =
    kind === "reviews"
      ? sql`reviews`
      : kind === "reports"
        ? sql`reports`
        : sql`disputes`;
  const column =
    kind === "reviews"
      ? sql`reviewer_id`
      : kind === "reports"
        ? sql`reporter_id`
        : sql`opened_by`;
  const [row] = await tx.execute<{ count: number }>(
    sql`select count(*)::int as count from ${table} where ${column}=${userId}::uuid and created_at>=${new Date(clock.now().getTime() - DAY).toISOString()}::timestamptz`,
  );
  if ((row?.count ?? 0) >= limit) throw new DomainError("RATE_LIMITED");
}
export async function event(
  tx: Transaction,
  c: typeof contracts.$inferSelect,
  type: ActivityType,
  actorId: string | null,
  payload: Record<string, string | number>,
) {
  await tx.insert(contractActivity).values({
    contractId: c.id,
    type,
    actorId,
    actorRole:
      actorId === c.clientId
        ? "client"
        : actorId === c.freelancerId
          ? "freelancer"
          : "system",
    payload,
  });
  const [conversation] = await tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.contractId, c.id),
        eq(conversations.kind, "contract"),
      ),
    );
  if (conversation)
    await postSystemMessage(
      tx,
      conversation.id,
      type,
      Object.fromEntries(
        Object.entries(payload).map(([k, v]) => [k, String(v)]),
      ),
    );
}
export async function notifyBoth(
  tx: Transaction,
  c: typeof contracts.$inferSelect,
  type:
    | "request_received"
    | "request_status"
    | "dispute_update"
    | "contract_completed",
  params: Record<string, string | number>,
  sms = false,
) {
  for (const id of [c.clientId, c.freelancerId])
    await notify(
      tx,
      id,
      type,
      { contractId: c.id, title: c.title, ...params },
      { email: true, sms },
    );
}
export async function audit(
  tx: Transaction,
  adminId: string,
  scopes: string[],
  action: string,
  targetTable: string,
  targetId: string,
  reason: string,
  before: unknown,
  after: unknown,
) {
  await tx.insert(auditLogs).values({
    actorId: adminId,
    scopes,
    action,
    targetTable,
    targetId,
    reason,
    before,
    after,
  });
}

export async function trustAdmin(tx: Connection, id: string) {
  const scopes = currentAuthContext(id).appMetadata.admin_scopes ?? [];
  return requireAdminScope(
    id,
    scopes.includes("moderation") ? "moderation" : "support",
    tx,
  );
}

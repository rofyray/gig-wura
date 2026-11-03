import "server-only";
import { and, eq, gte, inArray, or, sql } from "drizzle-orm";
import {
  blocks,
  conversations,
  users,
  services,
  jobs,
  messages,
  reviews,
  reports,
  safetyEvents,
  freelancerProfiles,
  proposals,
  offers,
  contracts,
  getDatabase,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { reportInputSchema } from "@gigwura/shared/schemas/trust";
import type { ContactMatchKind } from "@gigwura/shared/schemas/messaging";
import { z } from "zod";
import { suspensionReasons } from "@gigwura/shared/trust/reasons";
import { clock } from "../clock";
import { requireAdminScope } from "../auth/admin";

import { holdUserPayouts } from "../payouts/service";
import { notify } from "../notify";
import { hideReviewInTx } from "../reviews";
import {
  active,
  quota,
  audit,
  DAY,
  trustAdmin,
  type Connection,
} from "./common";
export async function excludeBlockedIds(
  userId: string,
  db: Connection = getDatabase(),
) {
  return (
    await db
      .select({ id: blocks.blockedId })
      .from(blocks)
      .where(eq(blocks.blockerId, userId))
  ).map((r) => r.id);
}
export async function blockUser(
  userId: string,
  targetId: string,
  db: Connection = getDatabase(),
) {
  z.uuid().parse(targetId);
  if (userId === targetId) throw new DomainError("VALIDATION");
  return db.transaction(async (tx) => {
    await active(tx, userId);
    const [target] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, targetId));
    if (!target) throw new DomainError("FORBIDDEN");
    await tx
      .insert(blocks)
      .values({ blockerId: userId, blockedId: targetId })
      .onConflictDoNothing();
    await tx
      .update(conversations)
      .set({ blockedBy: userId })
      .where(
        and(
          eq(conversations.kind, "pair"),
          or(
            and(
              eq(conversations.userA, userId),
              eq(conversations.userB, targetId),
            ),
            and(
              eq(conversations.userA, targetId),
              eq(conversations.userB, userId),
            ),
          ),
        ),
      );
  });
}
export async function unblockUser(
  userId: string,
  targetId: string,
  db: Connection = getDatabase(),
) {
  return db.transaction(async (tx) => {
    await active(tx, userId);
    z.uuid().parse(targetId);
    await tx
      .delete(blocks)
      .where(and(eq(blocks.blockerId, userId), eq(blocks.blockedId, targetId)));
    const [reverse] = await tx
      .select()
      .from(blocks)
      .where(and(eq(blocks.blockerId, targetId), eq(blocks.blockedId, userId)));
    await tx
      .update(conversations)
      .set({ blockedBy: reverse ? targetId : null })
      .where(
        and(
          eq(conversations.kind, "pair"),
          or(
            and(
              eq(conversations.userA, userId),
              eq(conversations.userB, targetId),
            ),
            and(
              eq(conversations.userA, targetId),
              eq(conversations.userB, userId),
            ),
          ),
        ),
      );
  });
}
export async function listBlockedUsers(
  userId: string,
  db: Connection = getDatabase(),
) {
  await active(db, userId);
  return db
    .select({ id: users.id, name: users.displayName })
    .from(blocks)
    .innerJoin(users, eq(users.id, blocks.blockedId))
    .where(eq(blocks.blockerId, userId))
    .limit(25);
}
async function reportTarget(
  tx: Transaction,
  userId: string,
  type: z.infer<typeof reportInputSchema>["targetType"],
  id: string,
) {
  if (type === "message") {
    const [row] = await tx
      .select({ a: conversations.userA, b: conversations.userB })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(eq(messages.id, id));
    if (!row || ![row.a, row.b].includes(userId))
      throw new DomainError("FORBIDDEN");
  } else if (type === "review") {
    const [r] = await tx
      .select({ status: reviews.status, author: reviews.reviewerId })
      .from(reviews)
      .where(eq(reviews.id, id));
    if (!r || (r.status !== "published" && r.author !== userId))
      throw new DomainError("FORBIDDEN");
  } else if (type === "user") {
    if (
      !(await tx.select({ id: users.id }).from(users).where(eq(users.id, id)))
        .length
    )
      throw new DomainError("FORBIDDEN");
  } else if (type === "service") {
    const [s] = await tx
      .select({ owner: services.freelancerId, status: services.status })
      .from(services)
      .where(eq(services.id, id));
    if (!s || (s.status !== "published" && s.owner !== userId))
      throw new DomainError("FORBIDDEN");
  } else {
    const [j] = await tx
      .select({
        owner: jobs.clientId,
        status: jobs.status,
        visibility: jobs.visibility,
      })
      .from(jobs)
      .where(eq(jobs.id, id));
    if (
      !j ||
      ((j.status !== "open" || j.visibility !== "public") && j.owner !== userId)
    )
      throw new DomainError("FORBIDDEN");
  }
}
export async function createReport(
  userId: string,
  input: unknown,
  db: Connection = getDatabase(),
) {
  const data = reportInputSchema.parse(input);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    await reportTarget(tx, userId, data.targetType, data.targetId);
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`trust:reports:${userId}`},0))`,
    );
    const [existing] = await tx
      .select({ id: reports.id })
      .from(reports)
      .where(
        and(
          eq(reports.reporterId, userId),
          eq(reports.targetType, data.targetType),
          eq(reports.targetId, data.targetId),
          eq(reports.status, "open"),
        ),
      );
    if (existing) return existing;
    await quota(tx, userId, "reports", 10);
    const [row] = await tx
      .insert(reports)
      .values({ ...data, reporterId: userId })
      .returning({ id: reports.id });
    return row!;
  });
}
/** The caller's transaction is essential: strikes must commit with the masked message. */
export async function onMasked(
  tx: Transaction,
  userId: string,
  conversationId: string,
  kinds: ContactMatchKind[],
) {
  await tx.insert(safetyEvents).values({
    type: "contact_info_masked",
    userId,
    refs: { conversationId },
    detail: { kinds: [...new Set(kinds)] },
  });
}
export async function messagingRestriction(
  userId: string,
  db: Connection = getDatabase(),
) {
  const [count] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(safetyEvents)
    .where(
      and(
        eq(safetyEvents.userId, userId),
        eq(safetyEvents.type, "contact_info_masked"),
        gte(safetyEvents.createdAt, new Date(clock.now().getTime() - 30 * DAY)),
      ),
    );
  const [manual] = await db
    .select({ id: safetyEvents.id })
    .from(safetyEvents)
    .where(
      and(
        eq(safetyEvents.userId, userId),
        sql`${safetyEvents.detail}->>'restriction'='contract_only'`,
      ),
    )
    .limit(1);
  return {
    flagged: (count?.count ?? 0) >= 3,
    contractOnly: (count?.count ?? 0) >= 6 || !!manual,
  };
}
const suspensionSchema = z.strictObject({
  reasonCode: z.enum(suspensionReasons),
  message: z.string().trim().min(20).max(2000),
});
const snapshotSchema = z.object({
  published: z.boolean().default(false),
  services: z.array(z.uuid()).default([]),
  jobs: z.array(z.uuid()).default([]),
});
export async function suspendUserInTx(
  tx: Transaction,
  adminId: string,
  userId: string,
  input: unknown,
) {
  const scopes = await requireAdminScope(adminId, "super", tx),
    data = suspensionSchema.parse(input);
  if (adminId === userId) throw new DomainError("FORBIDDEN");
  const [u] = await tx
    .select()
    .from(users)
    .where(eq(users.id, z.uuid().parse(userId)))
    .for("update");
  if (!u) throw new DomainError("FORBIDDEN");
  if (u.status === "suspended") return;
  if (u.status !== "active") throw new DomainError("ILLEGAL_TRANSITION");
  const [profile] = await tx
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, userId))
    .for("update");
  const paused = await tx
    .update(services)
    .set({ status: "paused" })
    .where(
      and(eq(services.freelancerId, userId), eq(services.status, "published")),
    )
    .returning({ id: services.id });
  const closed = await tx
    .update(jobs)
    .set({ status: "closed" })
    .where(and(eq(jobs.clientId, userId), eq(jobs.status, "open")))
    .returning({ id: jobs.id });
  await tx
    .update(freelancerProfiles)
    .set({ published: false })
    .where(eq(freelancerProfiles.userId, userId));
  await tx
    .update(proposals)
    .set({ status: "withdrawn" })
    .where(
      and(
        eq(proposals.freelancerId, userId),
        inArray(proposals.status, ["submitted", "shortlisted"]),
      ),
    );
  await tx
    .update(offers)
    .set({ status: "withdrawn" })
    .where(
      and(
        or(eq(offers.clientId, userId), eq(offers.freelancerId, userId)),
        eq(offers.status, "sent"),
      ),
    );
  const suspension = {
    reason_code: data.reasonCode,
    message: data.message,
    at: clock.now().toISOString(),
    by: adminId,
    appeal_contact: process.env.SUPPORT_EMAIL ?? "/help",
    support_whatsapp: process.env.SUPPORT_WHATSAPP_URL ?? null,
    visibility: {
      published: profile?.published ?? false,
      services: paused.map((s) => s.id),
      jobs: closed.map((j) => j.id),
    },
  };
  await tx
    .update(users)
    .set({ status: "suspended", suspension, updatedAt: clock.now() })
    .where(eq(users.id, userId));
  await holdUserPayouts(tx, userId, "suspended");
  const activeContracts = await tx
    .select({ id: contracts.id })
    .from(contracts)
    .where(
      and(
        or(eq(contracts.clientId, userId), eq(contracts.freelancerId, userId)),
        inArray(contracts.state, [
          "active",
          "paused",
          "in_dispute",
          "awaiting_requirements",
        ]),
      ),
    );
  for (const c of activeContracts)
    await tx.insert(safetyEvents).values({
      type: "suspicious_login",
      userId,
      refs: { contractId: c.id },
      detail: { reason: "account_suspended_contract_review" },
    });
  await audit(
    tx,
    adminId,
    scopes,
    "user.suspended",
    "users",
    userId,
    data.message,
    { status: u.status },
    { status: "suspended", reasonCode: data.reasonCode },
  );
  await notify(
    tx,
    userId,
    "account_status",
    { status: "suspended", reason: data.message },
    { email: true, sms: true },
  );
}
export async function unsuspendUserInTx(
  tx: Transaction,
  adminId: string,
  userId: string,
) {
  const scopes = await requireAdminScope(adminId, "super", tx);
  const [u] = await tx
    .select()
    .from(users)
    .where(eq(users.id, z.uuid().parse(userId)))
    .for("update");
  if (!u) throw new DomainError("FORBIDDEN");
  if (u.status === "active") return;
  if (u.status !== "suspended") throw new DomainError("ILLEGAL_TRANSITION");
  const raw = z
      .object({ visibility: snapshotSchema.optional() })
      .parse(u.suspension),
    visibility = raw.visibility;
  await tx
    .update(users)
    .set({ status: "active", suspension: null, updatedAt: clock.now() })
    .where(eq(users.id, userId));
  if (visibility) {
    if (visibility.published)
      await tx
        .update(freelancerProfiles)
        .set({ published: true })
        .where(
          and(
            eq(freelancerProfiles.userId, userId),
            eq(freelancerProfiles.applicationStatus, "approved"),
            sql`coalesce(${freelancerProfiles.application}->>'publication_hold','false') <> 'true'`,
          ),
        );
    if (visibility.services.length)
      await tx
        .update(services)
        .set({ status: "published" })
        .where(
          and(
            inArray(services.id, visibility.services),
            eq(services.status, "paused"),
          ),
        );
    if (visibility.jobs.length)
      await tx
        .update(jobs)
        .set({ status: "open" })
        .where(
          and(inArray(jobs.id, visibility.jobs), eq(jobs.status, "closed")),
        );
  }
  await audit(
    tx,
    adminId,
    scopes,
    "user.unsuspended",
    "users",
    userId,
    "account_reinstated",
    { status: "suspended" },
    { status: "active" },
  );
  await notify(
    tx,
    userId,
    "account_status",
    { status: "active" },
    { email: true },
  );
}
export const suspendUser = (
  adminId: string,
  userId: string,
  input: unknown,
  db: Connection = getDatabase(),
) => db.transaction((tx) => suspendUserInTx(tx, adminId, userId, input));
export const unsuspendUser = (
  adminId: string,
  userId: string,
  db: Connection = getDatabase(),
) => db.transaction((tx) => unsuspendUserInTx(tx, adminId, userId));
export const reportActionSchema = z.strictObject({
  id: z.uuid(),
  action: z.enum([
    "dismiss",
    "hide_review",
    "unpublish_service",
    "close_job",
    "restrict_messaging",
    "suspend_user",
    "note",
  ]),
  reason: z.string().trim().min(10).max(2000),
});
export async function handleReportInTx(
  tx: Transaction,
  adminId: string,
  input: unknown,
) {
  const data = reportActionSchema.parse(input),
    scopes = await trustAdmin(tx, adminId);
  const [report] = await tx
    .select()
    .from(reports)
    .where(eq(reports.id, data.id))
    .for("update");
  if (!report) throw new DomainError("FORBIDDEN");
  if (report.status !== "open") throw new DomainError("ILLEGAL_TRANSITION");
  if (data.action === "hide_review") {
    if (report.targetType !== "review") throw new DomainError("VALIDATION");
    await hideReviewInTx(tx, adminId, report.targetId, data.reason);
  } else if (data.action === "unpublish_service") {
    if (report.targetType !== "service") throw new DomainError("VALIDATION");
    await tx
      .update(services)
      .set({ status: "paused" })
      .where(eq(services.id, report.targetId));
  } else if (data.action === "close_job") {
    if (report.targetType !== "job") throw new DomainError("VALIDATION");
    await tx
      .update(jobs)
      .set({ status: "closed" })
      .where(eq(jobs.id, report.targetId));
  } else if (
    data.action === "restrict_messaging" ||
    data.action === "suspend_user"
  ) {
    if (report.targetType !== "user") throw new DomainError("VALIDATION");
    if (data.action === "suspend_user")
      await suspendUserInTx(tx, adminId, report.targetId, {
        reasonCode: report.reasonCode,
        message: data.reason,
      });
    else
      await tx.insert(safetyEvents).values({
        type: "contact_info_masked",
        userId: report.targetId,
        refs: { reportId: report.id },
        detail: { restriction: "contract_only", by: adminId },
      });
  }
  const status = data.action === "dismiss" ? "dismissed" : "actioned";
  await tx
    .update(reports)
    .set({
      status,
      action: data.action,
      handledBy: adminId,
      handledAt: clock.now(),
    })
    .where(eq(reports.id, report.id));
  await audit(
    tx,
    adminId,
    scopes,
    "report.handled",
    "reports",
    report.id,
    data.reason,
    { status: report.status },
    { status, action: data.action },
  );
  return { id: report.id, status };
}
export const handleReport = (
  adminId: string,
  input: unknown,
  db: Connection = getDatabase(),
) => db.transaction((tx) => handleReportInTx(tx, adminId, input));

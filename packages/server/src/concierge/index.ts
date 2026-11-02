import "server-only";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  conciergeRequests,
  freelancerProfiles,
  users,
  categories,
  notifications,
  notificationOutbox,
  rateLimits,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { currentAuthContext } from "../auth/context";
import { createLogger } from "../log";
import { hashIdentifier } from "../crypto";
import { requireAdmin } from "../admin/context";
import { writeAudit } from "../admin/action";
import { notify } from "../notify";
import { getOrCreatePairConversation } from "../messaging/conversations";
import { isBlockedBetween } from "../messaging/blocks";
import {
  conciergeInputSchema,
  shortlistSchema,
  type ConciergeInput,
} from "./input";
export type ConciergeConnection = Database | Transaction;
export const referenceCode = (id: string) =>
  `GW-${id.replaceAll("-", "").slice(0, 12).toUpperCase()}`;
async function requireActive(id: string, db: ConciergeConnection) {
  currentAuthContext(id);
  const [u] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, id), eq(users.status, "active")));
  if (!u) throw new DomainError("FORBIDDEN");
  return u;
}
export async function verifyConciergeCaptcha(
  token: string | undefined,
  ip: string,
) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token) throw new DomainError("VALIDATION");
  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8000),
    },
  );
  const result = z
    .object({ success: z.boolean(), hostname: z.string().optional() })
    .safeParse(await response.json());
  const host = new URL(process.env.APP_BASE_URL ?? "http://localhost:3000")
    .hostname;
  if (
    !response.ok ||
    !result.success ||
    !result.data.success ||
    result.data.hostname !== host
  )
    throw new DomainError("VALIDATION");
}
/** Fixed UTC-day buckets: transaction locks prevent concurrent requests from exceeding three. */
async function consumeDaily(tx: Transaction, identifiers: string[]) {
  for (const identifier of [...new Set(identifiers)].sort()) {
    const key = `concierge:${new Date().toISOString().slice(0, 10)}:${hashIdentifier(identifier)}`;
    await tx
      .insert(rateLimits)
      .values({ key, tokens: "3" })
      .onConflictDoNothing();
    const rows = await tx
      .update(rateLimits)
      .set({ tokens: sql`${rateLimits.tokens}-1` })
      .where(and(eq(rateLimits.key, key), sql`${rateLimits.tokens}>0`))
      .returning({ key: rateLimits.key });
    if (!rows.length) throw new DomainError("RATE_LIMITED");
  }
}
export async function createConciergeRequest(
  raw: ConciergeInput,
  context: { userId: string | null; ip: string },
  db: ConciergeConnection = getDatabase(),
  captcha = verifyConciergeCaptcha,
) {
  const parsed = conciergeInputSchema.safeParse(raw);
  if (!parsed.success) throw new DomainError("VALIDATION");
  const input = parsed.data;
  if (context.userId) await requireActive(context.userId, db);
  else await captcha(input.captchaToken, context.ip);
  return db.transaction(async (tx) => {
    await consumeDaily(tx, [
      context.userId ? `user:${context.userId}` : `ip:${context.ip}`,
      ...(input.phone ? [`phone:${input.phone}`] : []),
      ...(input.email ? [`email:${input.email.toLowerCase()}`] : []),
    ]);
    if (input.categoryId) {
      const [c] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.id, input.categoryId));
      if (!c) throw new DomainError("VALIDATION");
    }
    const [row] = await tx
      .insert(conciergeRequests)
      .values({
        clientId: context.userId,
        need: input.need,
        categoryId: input.categoryId || null,
        budgetHint: input.budgetHint ?? null,
        timelineHint: input.timelineHint ?? null,
        contact: {
          name: input.name,
          phone: input.phone,
          email: input.email,
          prefers: input.prefers,
        },
      })
      .returning({ id: conciergeRequests.id });
    // Ops recipient must be an active support admin; the email address never reaches the client.
    const ops = await tx.execute<{ id: string }>(
      sql`select id from (select private.concierge_ops_recipient(${process.env.OPS_EMAIL ?? ""}) id) recipient where id is not null`,
    );
    if (!ops[0]) {
      createLogger("concierge")("concierge.ops_unavailable", {
        configured: !!process.env.OPS_EMAIL,
      });
      throw new Error("Concierge operations recipient is not configured");
    }
    if (ops[0]) {
      await tx.insert(notifications).values({
        userId: ops[0].id,
        type: "request_received",
        titleKey: "concierge.ops.title",
        bodyKey: "concierge.ops.body",
        params: { requestId: row!.id },
        href: `/admin/concierge?id=${row!.id}`,
      });
      await tx.insert(notificationOutbox).values({
        userId: ops[0].id,
        channel: "email",
        template: "concierge_ops",
        params: { requestId: row!.id },
      });
    }
    return { id: row!.id, reference: referenceCode(row!.id) };
  });
}
export async function getConciergeRequest(
  id: string,
  userId: string,
  db: ConciergeConnection = getDatabase(),
) {
  z.uuid().parse(id);
  await requireActive(userId, db);
  const [r] = await db
    .select({
      id: conciergeRequests.id,
      clientId: conciergeRequests.clientId,
      need: conciergeRequests.need,
      status: conciergeRequests.status,
      shortlist: conciergeRequests.shortlist,
      createdAt: conciergeRequests.createdAt,
    })
    .from(conciergeRequests)
    .where(
      and(eq(conciergeRequests.id, id), eq(conciergeRequests.clientId, userId)),
    );
  if (!r) throw new DomainError("FORBIDDEN");
  return {
    ...r,
    reference: referenceCode(r.id),
    shortlist: ["sent", "hired"].includes(r.status)
      ? shortlistSchema.parse(r.shortlist)
      : [],
  };
}
async function mutate(
  id: string,
  adminId: string,
  action: string,
  run: (
    tx: Transaction,
    row: typeof conciergeRequests.$inferSelect,
  ) => Promise<Partial<typeof conciergeRequests.$inferInsert>>,
  db: ConciergeConnection,
) {
  z.uuid().parse(id);
  return db.transaction(async (tx) => {
    const actor = await requireAdmin("support", adminId, tx);
    const [r] = await tx
      .select()
      .from(conciergeRequests)
      .where(eq(conciergeRequests.id, id))
      .for("update");
    if (!r) throw new DomainError("FORBIDDEN");
    const change = await run(tx, r);
    await tx
      .update(conciergeRequests)
      .set(change)
      .where(eq(conciergeRequests.id, id));
    await writeAudit(
      tx,
      actor,
      action,
      { table: "concierge_requests", id },
      { status: r.status },
      { status: change.status ?? r.status },
      "Concierge administration",
    );
    return { id, status: change.status ?? r.status };
  });
}
export async function assignConcierge(
  adminId: string,
  id: string,
  assignedTo: string,
  db: ConciergeConnection = getDatabase(),
) {
  return mutate(
    id,
    adminId,
    "concierge.assign",
    async (tx, r) => {
      if (["closed", "hired"].includes(r.status))
        throw new DomainError("ILLEGAL_TRANSITION");
      const staff = await tx.execute<{ id: string }>(
        sql`select ${z.uuid().parse(assignedTo)}::uuid id where private.concierge_is_support_admin(${assignedTo}::uuid)`,
      );
      if (!staff.length) throw new DomainError("FORBIDDEN");
      return { assignedTo, status: "shortlisting" };
    },
    db,
  );
}
export async function addToShortlist(
  adminId: string,
  id: string,
  freelancerId: string,
  db: ConciergeConnection = getDatabase(),
) {
  return mutate(
    id,
    adminId,
    "concierge.shortlist",
    async (tx, r) => {
      if (!["new", "shortlisting"].includes(r.status))
        throw new DomainError("ILLEGAL_TRANSITION");
      const [p] = await tx
        .select({ id: freelancerProfiles.userId })
        .from(freelancerProfiles)
        .innerJoin(users, eq(users.id, freelancerProfiles.userId))
        .where(
          and(
            eq(freelancerProfiles.userId, z.uuid().parse(freelancerId)),
            eq(freelancerProfiles.published, true),
            eq(freelancerProfiles.applicationStatus, "approved"),
            eq(users.status, "active"),
          ),
        );
      if (!p) throw new DomainError("FORBIDDEN");
      const list = shortlistSchema.parse(r.shortlist);
      if (!list.some((x) => x.freelancerId === freelancerId))
        list.push({ freelancerId, addedAt: new Date().toISOString() });
      return { shortlist: shortlistSchema.parse(list), status: "shortlisting" };
    },
    db,
  );
}
type Invite = (
  tx: Transaction,
  clientId: string,
  jobId: string,
  freelancerId: string,
  source: "concierge",
) => Promise<unknown>;
let invite: Invite | undefined;
export function configureConciergeInvites(handler: Invite) {
  invite = handler;
}
export async function sendShortlist(
  adminId: string,
  id: string,
  db: ConciergeConnection = getDatabase(),
) {
  return mutate(
    id,
    adminId,
    "concierge.send",
    async (tx, r) => {
      if (r.status !== "shortlisting")
        throw new DomainError("ILLEGAL_TRANSITION");
      if (!r.clientId) throw new DomainError("VALIDATION");
      const list = shortlistSchema.parse(r.shortlist);
      if (list.length < 2 || list.length > 3)
        throw new DomainError("VALIDATION");
      for (const item of list) {
        const [p] = await tx
          .select({ id: freelancerProfiles.userId })
          .from(freelancerProfiles)
          .innerJoin(users, eq(users.id, freelancerProfiles.userId))
          .where(
            and(
              eq(freelancerProfiles.userId, item.freelancerId),
              eq(freelancerProfiles.published, true),
              eq(users.status, "active"),
            ),
          );
        if (!p) throw new DomainError("FORBIDDEN");
      }
      if (r.clientId) {
        const open = await tx.execute<{ id: string }>(
          sql`select id from jobs where client_id=${r.clientId}::uuid and status='open' order by published_at desc,id limit 25`,
        );
        if (open.length && !invite) throw new DomainError("VALIDATION");
        for (const job of open)
          for (const item of list)
            await invite!(
              tx,
              r.clientId,
              job.id,
              item.freelancerId,
              "concierge",
            );
        await notify(
          tx,
          r.clientId,
          "concierge_shortlist",
          { requestId: id, need: r.need },
          { email: true },
        );
      }
      return { status: "sent" };
    },
    db,
  );
}
export async function markConciergeHired(
  adminId: string,
  id: string,
  db: ConciergeConnection = getDatabase(),
) {
  return mutate(
    id,
    adminId,
    "concierge.hired",
    (_tx, r) => {
      if (r.status !== "sent") throw new DomainError("ILLEGAL_TRANSITION");
      return Promise.resolve({ status: "hired" as const });
    },
    db,
  );
}
export async function closeConcierge(
  adminId: string,
  id: string,
  db: ConciergeConnection = getDatabase(),
) {
  return mutate(
    id,
    adminId,
    "concierge.close",
    (_tx, r) => {
      if (r.status === "closed") throw new DomainError("ILLEGAL_TRANSITION");
      return Promise.resolve({ status: "closed" as const });
    },
    db,
  );
}
export async function messageShortlisted(
  userId: string,
  id: string,
  freelancerId: string,
  db: ConciergeConnection = getDatabase(),
) {
  return db.transaction(async (tx) => {
    const r = await getConciergeRequest(id, userId, tx);
    if (!r.shortlist.some((x) => x.freelancerId === freelancerId))
      throw new DomainError("FORBIDDEN");
    const [p] = await tx
      .select({ id: freelancerProfiles.userId })
      .from(freelancerProfiles)
      .innerJoin(users, eq(users.id, freelancerProfiles.userId))
      .where(
        and(
          eq(freelancerProfiles.userId, freelancerId),
          eq(freelancerProfiles.published, true),
          eq(users.status, "active"),
        ),
      );
    if (!p || (await isBlockedBetween(userId, freelancerId, tx)))
      throw new DomainError("FORBIDDEN");
    return getOrCreatePairConversation(
      userId,
      freelancerId,
      { conciergeRequestId: id },
      tx,
    );
  });
}
/** Guest ownership is established by a fresh verified Auth email, never by knowing a UUID. */
export async function claimConciergeRequest(
  id: string,
  userId: string,
  db: ConciergeConnection = getDatabase(),
) {
  z.uuid().parse(id);
  const ctx = currentAuthContext(userId);
  if (!ctx.emailVerified && !ctx.phoneVerified)
    throw new DomainError("FORBIDDEN");
  await requireActive(userId, db);
  return db.transaction(async (tx) => {
    const rows = await tx.execute<{ id: string }>(
      sql`select id from (select private.claim_concierge_request(${id}::uuid,${userId}::uuid) id) claimed where id is not null`,
    );
    if (!rows.length) {
      const [row] = await tx
        .select({ id: conciergeRequests.id })
        .from(conciergeRequests)
        .where(
          and(
            eq(conciergeRequests.id, id),
            eq(conciergeRequests.clientId, userId),
          ),
        );
      if (!row) throw new DomainError("FORBIDDEN");
    }
    return { id };
  });
}
export async function replaceShortlist(
  adminId: string,
  id: string,
  raw: unknown,
  db: ConciergeConnection = getDatabase(),
) {
  const items = z
    .array(
      z.object({ freelancerId: z.uuid(), note: z.string().trim().max(500) }),
    )
    .min(1)
    .max(3)
    .parse(raw);
  if (new Set(items.map((x) => x.freelancerId)).size !== items.length)
    throw new DomainError("VALIDATION");
  return mutate(
    id,
    adminId,
    "concierge.shortlist",
    async (tx, r) => {
      if (!["new", "shortlisting"].includes(r.status))
        throw new DomainError("ILLEGAL_TRANSITION");
      for (const item of items) {
        const [p] = await tx
          .select({ id: freelancerProfiles.userId })
          .from(freelancerProfiles)
          .innerJoin(users, eq(users.id, freelancerProfiles.userId))
          .where(
            and(
              eq(freelancerProfiles.userId, item.freelancerId),
              eq(freelancerProfiles.published, true),
              eq(freelancerProfiles.applicationStatus, "approved"),
              eq(users.status, "active"),
            ),
          );
        if (!p) throw new DomainError("FORBIDDEN");
      }
      return {
        shortlist: items.map((x) => ({
          ...x,
          addedAt: new Date().toISOString(),
        })),
        status: "shortlisting",
      };
    },
    db,
  );
}

import "server-only";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { and, eq, gte, lt, lte, sql } from "drizzle-orm";
import {
  getDatabase,
  notifications,
  notificationOutbox,
  platformConfig,
  smsLog,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import type { NotifType } from "@gigwura/shared/enums";
import { clock, type Clock } from "../clock";
import { createLogger } from "../log";
import { retryDelaysMs } from "../scheduler/queue";
import {
  configuredAdapters,
  type EmailAdapter,
  type SmsAdapter,
} from "./adapters";

export type NotificationParams = Readonly<Record<string, string | number>>;
const preferencesSchema = z.object({
  email: z.record(z.string(), z.boolean()).catch({}).default({}),
  sms: z
    .object({ money_events: z.boolean().catch(false).default(false) })
    .catch({ money_events: false })
    .default({ money_events: false }),
});
function preferences(value: unknown) {
  const result = preferencesSchema.safeParse(value);
  return result.success
    ? result.data
    : { email: {}, sms: { money_events: false } };
}
export type NotificationTemplate = (params: NotificationParams) => {
  subject: string;
  text: string;
};
const templates = new Map<string, NotificationTemplate>([
  [
    "test",
    () => ({
      subject: "GigWura delivery test",
      text: "Notification delivery test.",
    }),
  ],
]);
export function registerNotificationTemplate(
  name: string,
  render: NotificationTemplate,
) {
  if (templates.has(name) && templates.get(name) !== render)
    throw new Error(`Template already registered: ${name}`);
  templates.set(name, render);
}
function smsAllowed(type: string, params: NotificationParams) {
  return (
    type === "milestone_funded" ||
    type === "payout_sent" ||
    (type === "dispute_update" && params.state === "decided")
  );
}

export async function notify(
  tx: Transaction,
  userId: string,
  type: NotifType,
  params: NotificationParams,
  options: { email?: boolean; sms?: boolean } = {},
) {
  const [user] = await tx.select().from(users).where(eq(users.id, userId));
  if (!user || user.status === "deleted")
    throw new Error("Notification recipient unavailable");
  const prefs = preferences(user.notificationPrefs);
  const [notification] = await tx
    .insert(notifications)
    .values({
      userId,
      type,
      params,
      titleKey: `notif.${type}.title`,
      bodyKey: `notif.${type}.body`,
    })
    .returning({ id: notifications.id });
  const channels: ("email" | "sms")[] = [];
  if (options.email && user.email && prefs.email?.[type] !== false)
    channels.push("email");
  if (
    options.sms &&
    user.phoneE164 &&
    prefs.sms?.money_events === true &&
    smsAllowed(type, params)
  )
    channels.push("sms");
  if (channels.length)
    await tx
      .insert(notificationOutbox)
      .values(
        channels.map((channel) => ({
          userId,
          channel,
          template: type,
          params,
        })),
      );
  return notification!.id;
}

export async function drainOutbox(
  options: {
    db?: Database | Transaction;
    clock?: Clock;
    limit?: number;
    budgetMs?: number;
    adapters?: { email: EmailAdapter; sms: SmsAdapter };
    templates?: ReadonlyMap<string, NotificationTemplate>;
    hashPepper?: string;
  } = {},
) {
  const db = options.db ?? getDatabase();
  const time = options.clock ?? clock;
  const adapters = options.adapters ?? configuredAdapters();
  const registry = options.templates ?? templates;
  const limit = options.limit ?? 50;
  const budgetMs = options.budgetMs ?? 8000;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isFinite(budgetMs) ||
    budgetMs < 1 ||
    budgetMs > 8000
  )
    throw new RangeError("Invalid outbox bounds");
  await db
    .update(notificationOutbox)
    .set({ status: "pending", lockedAt: null })
    .where(
      and(
        eq(notificationOutbox.status, "sending"),
        lt(
          notificationOutbox.lockedAt,
          new Date(time.now().getTime() - 600_000),
        ),
      ),
    );
  const result = { sent: 0, skipped: 0, retried: 0, failed: 0, deferred: 0 };
  const started = performance.now();
  for (
    let count = 0;
    count < limit && performance.now() - started < budgetMs;
    count++
  ) {
    const outcome = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(notificationOutbox)
        .where(
          and(
            eq(notificationOutbox.status, "pending"),
            lte(notificationOutbox.sendAfter, time.now()),
          ),
        )
        .orderBy(notificationOutbox.sendAfter, notificationOutbox.id)
        .limit(1)
        .for("update", { skipLocked: true });
      if (!row) return null;
      const [user] = await tx
        .select()
        .from(users)
        .where(eq(users.id, row.userId));
      const prefs = preferences(user?.notificationPrefs);
      const params = row.params as NotificationParams;
      const skip =
        !user ||
        user.status === "deleted" ||
        (row.channel === "email"
          ? !user.email || prefs?.email?.[row.template] === false
          : !user.phoneE164 ||
            prefs?.sms?.money_events !== true ||
            !smsAllowed(row.template, params));
      if (skip) {
        await tx
          .update(notificationOutbox)
          .set({ status: "skipped", lockedAt: null })
          .where(eq(notificationOutbox.id, row.id));
        return "skipped" as const;
      }
      const attempt = row.attempts + 1;
      await tx
        .update(notificationOutbox)
        .set({ status: "sending", lockedAt: time.now(), attempts: attempt })
        .where(eq(notificationOutbox.id, row.id));
      try {
        const render = registry.get(row.template);
        if (!render) throw new Error("Notification template not registered");
        const message = render(params);
        if (row.channel === "sms") {
          const pepper = options.hashPepper ?? process.env.HASH_PEPPER;
          if (!pepper || pepper.length < 32)
            throw new Error("HASH_PEPPER must have at least 32 characters");
          // Serialize cap checks across concurrent drainers, without storing the phone.
          await tx.execute(sql`select pg_advisory_xact_lock(718294661)`);
          const [config] = await tx
            .select({ limits: platformConfig.limits })
            .from(platformConfig)
            .where(eq(platformConfig.id, 1));
          const cap = (config?.limits as { sms_daily_cap?: number } | undefined)
            ?.sms_daily_cap;
          if (!Number.isInteger(cap) || cap! < 0)
            throw new Error("SMS cap is not configured");
          const dayStart = new Date(time.now());
          dayStart.setUTCHours(0, 0, 0, 0);
          const [used] = await tx
            .select({ count: sql<number>`count(*)::int` })
            .from(smsLog)
            .where(gte(smsLog.createdAt, dayStart));
          if ((used?.count ?? 0) >= cap!) {
            await tx
              .update(notificationOutbox)
              .set({
                status: "pending",
                attempts: row.attempts,
                lockedAt: null,
                sendAfter: new Date(dayStart.getTime() + 86_400_000),
              })
              .where(eq(notificationOutbox.id, row.id));
            return "deferred" as const;
          }
          await adapters.sms.send({
            to: user.phoneE164!,
            text: message.text,
            idempotencyKey: row.id,
          });
          await tx
            .insert(smsLog)
            .values({
              toHash: createHmac("sha256", pepper)
                .update(user.phoneE164!)
                .digest("hex"),
              template: row.template,
              provider: adapters.sms.name,
              status: "sent",
              createdAt: time.now(),
            });
        } else
          await adapters.email.send({
            to: user.email!,
            ...message,
            idempotencyKey: row.id,
          });
        await tx
          .update(notificationOutbox)
          .set({
            status: "sent",
            sentAt: time.now(),
            lockedAt: null,
            lastError: null,
          })
          .where(eq(notificationOutbox.id, row.id));
        return "sent" as const;
      } catch (error) {
        createLogger(row.id)("notification.failed", {
          channel: row.channel,
          error,
        });
        const delay = retryDelaysMs[attempt - 1];
        await tx
          .update(notificationOutbox)
          .set({
            status: delay === undefined ? "failed" : "pending",
            lockedAt: null,
            lastError: "delivery_failed",
            sendAfter:
              delay === undefined
                ? row.sendAfter
                : new Date(time.now().getTime() + delay),
          })
          .where(eq(notificationOutbox.id, row.id));
        return delay === undefined ? ("failed" as const) : ("retried" as const);
      }
    });
    if (!outcome) break;
    result[outcome]++;
  }
  return result;
}

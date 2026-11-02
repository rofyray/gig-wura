import "server-only";
import { hashIdentifier } from "../crypto";
import { z } from "zod";
import { and, eq, gte, lt, lte, or, sql } from "drizzle-orm";
import {
  getDatabase,
  notifications,
  notificationOutbox,
  platformConfig,
  smsLog,
  users,
  contracts,
  payouts,
  payoutMethods,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { formatGHS, fromPesewas } from "@gigwura/shared/money";
import type { NotifType, OutboxChannel } from "@gigwura/shared/enums";
import { NOTIF_TEMPLATES, notificationHref } from "./templates";
import { clock, type Clock } from "../clock";
import { createLogger } from "../log";
const retryDelaysMs = [300_000, 1_800_000, 7_200_000] as const;
import {
  configuredAdapters,
  assertSmsText,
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
export type NotificationTemplate = (
  params: NotificationParams,
  channel?: OutboxChannel,
) => {
  subject: string;
  text: string;
  html?: string;
  smsText?: string;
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
  templates.set(name, render);
}
export const mandatoryEmail = (type: string) =>
  type === "payout_failed" || type === "account_status";
export function smsAllowed(type: string, params: NotificationParams) {
  return (
    type === "milestone_funded" ||
    type === "payout_sent" ||
    type === "payout_failed" ||
    (type === "dispute_update" && params.state === "decided")
  );
}

export function canonicalParams(
  type: NotifType,
  params: NotificationParams,
): NotificationParams {
  if (typeof params.amount === "number")
    params = {
      ...params,
      amount: formatGHS(params.amount),
      amountCedis: fromPesewas(params.amount),
    };
  if (type === "proposal_status")
    return { ...params, reason: params.reason ?? "" };
  if (type === "account_status")
    return { ...params, status: params.status ?? params.state ?? "" };
  if (type === "application_decided")
    return { ...params, decision: params.decision ?? params.state ?? "" };
  return params;
}
export async function notify(
  tx: Transaction,
  userId: string,
  type: NotifType,
  params: NotificationParams,
  options: { email?: boolean; sms?: boolean } = {},
) {
  params = canonicalParams(type, params);
  const [user] = await tx.select().from(users).where(eq(users.id, userId));
  if (!user || user.status === "deleted")
    throw new Error("Notification recipient unavailable");
  if (
    typeof params.contractId === "string" &&
    z.uuid().safeParse(params.contractId).success
  ) {
    const [contract] = await tx
      .select({
        title: contracts.title,
        clientId: contracts.clientId,
        freelancerId: contracts.freelancerId,
      })
      .from(contracts)
      .where(
        and(
          eq(contracts.id, params.contractId),
          or(
            eq(contracts.clientId, userId),
            eq(contracts.freelancerId, userId),
          ),
        ),
      );
    if (contract) {
      const counterpart =
        contract.clientId === userId
          ? contract.freelancerId
          : contract.clientId;
      const [person] = params.name
        ? []
        : await tx
            .select({ name: users.displayName })
            .from(users)
            .where(eq(users.id, counterpart));
      params = {
        ...params,
        title: params.title ?? contract.title,
        name: params.name ?? person?.name ?? "",
      };
    }
  }
  if (
    typeof params.payoutId === "string" &&
    z.uuid().safeParse(params.payoutId).success
  ) {
    const [method] = await tx
      .select({
        masked: payoutMethods.accountNumberMasked,
        bankCode: payoutMethods.bankCode,
      })
      .from(payouts)
      .innerJoin(payoutMethods, eq(payouts.payoutMethodId, payoutMethods.id))
      .where(
        and(
          eq(payouts.id, params.payoutId),
          eq(payouts.userId, userId),
          eq(payoutMethods.userId, userId),
        ),
      );
    if (method)
      params = {
        ...params,
        method: params.method ?? method.masked,
        masked: params.masked ?? method.masked,
        networkKey: ["MTN", "VOD", "ATL"].includes(method.bankCode)
          ? `common.network.${method.bankCode}`
          : "wallet.methods.bank",
      };
  }
  const prefs = preferences(user.notificationPrefs);
  const [notification] = await tx
    .insert(notifications)
    .values({
      userId,
      type,
      params,
      ...NOTIF_TEMPLATES[type],
      href: notificationHref(type, params),
    })
    .returning({ id: notifications.id });
  const channels: ("email" | "sms")[] = [];
  if (
    options.email !== false &&
    user.email &&
    (mandatoryEmail(type) || prefs.email?.[type] !== false)
  )
    channels.push("email");
  if (
    options.sms &&
    user.phoneE164 &&
    prefs.sms?.money_events === true &&
    smsAllowed(type, params)
  )
    channels.push("sms");
  if (channels.length)
    await tx.insert(notificationOutbox).values(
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
          ? !user.email ||
            (!mandatoryEmail(row.template) &&
              prefs?.email?.[row.template] === false)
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
        const message = render(params, row.channel);
        if (row.channel === "sms") {
          assertSmsText(message.smsText ?? message.text);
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
            .where(
              and(
                gte(smsLog.createdAt, dayStart),
                lt(smsLog.createdAt, new Date(dayStart.getTime() + 86_400_000)),
              ),
            );
          if ((used?.count ?? 0) >= cap!) {
            await tx
              .update(notificationOutbox)
              .set({
                status: "skipped",
                attempts: row.attempts,
                lockedAt: null,
              })
              .where(eq(notificationOutbox.id, row.id));
            return "skipped" as const;
          }
          await adapters.sms.send({
            to: user.phoneE164!,
            text: message.smsText ?? message.text,
            idempotencyKey: row.id,
          });
          await tx.insert(smsLog).values({
            toHash: hashIdentifier(user.phoneE164!, pepper),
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

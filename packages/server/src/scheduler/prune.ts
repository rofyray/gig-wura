import "server-only";
import { and, eq, lt, or } from "drizzle-orm";
import type { Transaction } from "@gigwura/db";
import { rateLimits, smsLog, webhookEvents } from "@gigwura/db";
import { clock } from "../clock";

export async function prune(tx: Transaction, now = clock.now()) {
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
  // Retain unprocessed webhooks for reconciliation even if their receipt is old.
  const webhooks = await tx
    .delete(webhookEvents)
    .where(
      and(
        lt(webhookEvents.receivedAt, daysAgo(30)),
        or(
          eq(webhookEvents.status, "processed"),
          eq(webhookEvents.status, "ignored"),
        ),
      ),
    )
    .returning({ id: webhookEvents.id });
  // A long-lived, actively refilled bucket must not be deleted based on creation time.
  const limits = await tx
    .delete(rateLimits)
    .where(lt(rateLimits.refilledAt, daysAgo(30)))
    .returning({ key: rateLimits.key });
  const messages = await tx
    .delete(smsLog)
    .where(lt(smsLog.createdAt, daysAgo(90)))
    .returning({ id: smsLog.id });
  return {
    webhooks: webhooks.length,
    rateLimits: limits.length,
    sms: messages.length,
  };
}

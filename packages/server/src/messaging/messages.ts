import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import {
  conversations,
  messages,
  notifications,
  users,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import {
  messageInputSchema,
  systemMessageTypes,
  type AttachmentRef,
  type ContactMatchKind,
  type SystemMessageType,
} from "@gigwura/shared/schemas/messaging";
import { z } from "zod";
import { notify } from "../notify";
import { isBlockedBetween } from "./blocks";
import { requireParticipant } from "./conversations";
import { maskContactInfo } from "./contactInfo";
import { validateAttachments } from "./uploads";
import { messagingRestriction, onMasked as recordMasked } from "../trust/index";
import { trustConfig } from "../trust/common";
import { clock } from "../clock";
export type MaskedHook = (
  tx: Transaction,
  senderId: string,
  conversationId: string,
  kinds: ContactMatchKind[],
) => void | Promise<void>;
let onMasked: MaskedHook = recordMasked;
export function registerMaskedHook(hook: MaskedHook) {
  onMasked = hook;
}
export async function sendMessage(
  senderId: string,
  conversationId: string,
  body: string,
  attachments: AttachmentRef[] = [],
  db: Database = getDatabase(),
) {
  const input = messageInputSchema.safeParse({
    conversationId,
    body,
    attachments,
  });
  if (!input.success) throw new DomainError("VALIDATION");
  return db.transaction(async (tx) => {
    // Serialize a sender's rolling quotas, even when sending into different conversations.
    const [sender] = await tx
      .select()
      .from(users)
      .where(eq(users.id, senderId))
      .for("update");
    if (!sender || sender.status !== "active")
      throw new DomainError("SUSPENDED");
    const conversation = await requireParticipant(
      tx,
      senderId,
      conversationId,
      true,
    );
    const recipientId =
      conversation.userA === senderId ? conversation.userB : conversation.userA;
    if (
      conversation.kind !== "contract" &&
      (await isBlockedBetween(senderId, recipientId, tx))
    )
      throw new DomainError("BLOCKED");
    if (
      conversation.kind !== "contract" &&
      (await messagingRestriction(senderId, tx)).contractOnly
    )
      throw new DomainError("FORBIDDEN");
    const now = clock.now(),
      { limits } = await trustConfig(tx),
      minuteLimit = limits.messages_per_minute ?? 30,
      dayLimit = limits.messages_per_day ?? 500;
    const [counts] = await tx
      .select({
        day: sql<number>`count(*)::int`,
        minute: sql<number>`count(*) filter(where ${messages.createdAt} >= ${new Date(now.getTime() - 60000).toISOString()})::int`,
      })
      .from(messages)
      .where(
        and(
          eq(messages.senderId, senderId),
          gte(messages.createdAt, new Date(now.getTime() - 86400000)),
        ),
      );
    if ((counts?.minute ?? 0) >= minuteLimit || (counts?.day ?? 0) >= dayLimit)
      throw new DomainError("RATE_LIMITED");
    const [rate] = await tx.execute<{ allowed: boolean }>(
      sql`select public.consume_rate_limit(${`message:${senderId}`},${Math.max(1, minuteLimit)},${Math.max(1, minuteLimit) / 60}) as allowed`,
    );
    if (!rate?.allowed) throw new DomainError("RATE_LIMITED");
    if (input.data.attachments.length) {
      if (conversation.kind !== "contract" || !conversation.contractId)
        throw new DomainError("FORBIDDEN");
      await validateAttachments(
        tx,
        senderId,
        conversation.contractId,
        input.data.attachments,
      );
    }
    const masked = maskContactInfo(input.data.body, {
      hasContract: conversation.hasContract,
    });
    const [message] = await tx
      .insert(messages)
      .values({
        conversationId,
        senderId,
        body: masked.text,
        masked: masked.masked,
        attachments: input.data.attachments,
        createdAt: sql`clock_timestamp()`,
      })
      .returning();
    await tx
      .update(conversations)
      .set({
        lastMessage: {
          id: message!.id,
          senderId,
          body: masked.text.slice(0, 160),
          createdAt: message!.createdAt.toISOString(),
        },
        updatedAt: sql`(select created_at from public.messages where id=${message!.id})`,
        unread: sql`jsonb_set(${conversations.unread},ARRAY[${recipientId}]::text[],to_jsonb(coalesce((${conversations.unread}->>${recipientId})::int,0)+1))`,
      })
      .where(eq(conversations.id, conversationId));
    const [recent] = await tx
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, recipientId),
          eq(notifications.type, "message_received"),
          sql`${notifications.params}->>'conversationId'=${conversationId}`,
          gte(notifications.createdAt, new Date(now.getTime() - 600000)),
        ),
      )
      .limit(1);
    if (!recent)
      await notify(tx, recipientId, "message_received", {
        conversationId,
        name: sender.displayName,
        preview: masked.text.slice(0, 160),
      });
    if (masked.masked)
      await onMasked(tx, senderId, conversationId, masked.matches);
    return message!;
  });
}
export async function postSystemMessage(
  tx: Transaction,
  conversationId: string,
  type: SystemMessageType,
  params: Record<string, string>,
) {
  z.enum(systemMessageTypes).parse(type);
  z.record(z.string(), z.string().max(4000)).parse(params);
  const [conversation] = await tx
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .for("update");
  if (!conversation) throw new DomainError("FORBIDDEN");
  const [message] = await tx
    .insert(messages)
    .values({
      conversationId,
      system: { type, params },
      createdAt: sql`clock_timestamp()`,
    })
    .returning();
  await tx
    .update(conversations)
    .set({
      lastMessage: {
        id: message!.id,
        system: { type, params },
        createdAt: message!.createdAt.toISOString(),
      },
      updatedAt: sql`(select created_at from public.messages where id=${message!.id})`,
      unread: sql`jsonb_build_object(${conversation.userA}::text,coalesce((${conversations.unread}->>${conversation.userA})::int,0)+1,${conversation.userB}::text,coalesce((${conversations.unread}->>${conversation.userB})::int,0)+1)`,
    })
    .where(eq(conversations.id, conversationId));
}

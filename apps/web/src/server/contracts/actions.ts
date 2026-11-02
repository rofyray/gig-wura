"use server";
import { z } from "zod";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { getDatabase, notifications, messages, offers } from "@gigwura/db";
import { deliveryInputSchema } from "@gigwura/shared/schemas/contracts";
import { action, serviceAction } from "@/lib/action";
import { sendOfferSchema } from "@gigwura/server/contracts/terms";
import {
  sendOffer,
  acceptOffer,
  declineOffer,
  withdrawOffer,
  submitDelivery,
  approveDelivery,
  requestRevision,
  endContract,
  pauseRetainer,
  resumeRetainer,
  cancelRetainer,
} from "@gigwura/server/contracts/index";
import { requireParticipant } from "@gigwura/server/messaging/conversations";
import {
  submitRequirementsSchema,
  submitRequirements,
} from "@gigwura/server/services/requirements";
import { clock } from "@gigwura/server/clock";
export const sendOfferAction = serviceAction(
  sendOfferSchema,
  (input, { user }) => sendOffer(user.id, input),
);
export const offerAction = serviceAction(
  z.strictObject({
    offerId: z.uuid(),
    intent: z.enum(["accept", "decline", "withdraw"]),
    reason: z.string().max(500).optional(),
  }),
  async (input, { user }) => {
    if (input.intent === "accept") return acceptOffer(user.id, input.offerId);
    if (input.intent === "decline")
      await declineOffer(user.id, input.offerId, input.reason ?? "other");
    else await withdrawOffer(user.id, input.offerId);
    return { contractId: null };
  },
);
export const deliverAction = serviceAction(
  deliveryInputSchema.extend({
    checklist: z.array(z.boolean()).max(10).optional(),
  }),
  (input, { user }) => submitDelivery(user.id, input.milestoneId, input),
);
export const reviewAction = serviceAction(
  z.strictObject({
    milestoneId: z.uuid(),
    intent: z.enum(["approve", "revise"]),
    feedback: z.string().max(2000).optional(),
  }),
  (input, { user }) =>
    input.intent === "approve"
      ? approveDelivery(user.id, input.milestoneId)
      : requestRevision(user.id, input.milestoneId, input.feedback ?? ""),
);
export const lifecycleAction = serviceAction(
  z.strictObject({
    contractId: z.uuid(),
    intent: z.enum(["end", "pause", "resume", "cancel"]),
    reason: z
      .enum(["scope_changed", "no_longer_needed", "mutual", "other"])
      .optional(),
    note: z.string().max(1000).optional(),
  }),
  async (input, { user }) => {
    if (input.intent === "end")
      await endContract(
        user.id,
        input.contractId,
        input.reason ?? "other",
        input.note,
      );
    if (input.intent === "pause")
      await pauseRetainer(user.id, input.contractId);
    if (input.intent === "resume")
      await resumeRetainer(user.id, input.contractId);
    if (input.intent === "cancel")
      await cancelRetainer(user.id, input.contractId);
  },
);
export const olderMessages = serviceAction(
  z.strictObject({ conversationId: z.uuid(), beforeId: z.uuid() }),
  async (input, { user }) => {
    const db = getDatabase();
    await requireParticipant(db, user.id, input.conversationId);
    return (
      await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, input.conversationId),
            sql`(${messages.createdAt}, ${messages.id}) < (select created_at, id from messages where id=${input.beforeId} and conversation_id=${input.conversationId})`,
          ),
        )
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(50)
    ).reverse();
  },
);
export const readNotifications = action(
  z.strictObject({ id: z.uuid().optional() }),
  async (input, { tx, user }) => {
    await tx
      .update(notifications)
      .set({ readAt: clock.now() })
      .where(
        and(
          eq(notifications.userId, user.id),
          input.id ? eq(notifications.id, input.id) : undefined,
        ),
      );
  },
);
export const conversationOffers = serviceAction(
  z.strictObject({ conversationId: z.uuid() }),
  async (input, { user }) => {
    const db = getDatabase(),
      conversation = await requireParticipant(
        db,
        user.id,
        input.conversationId,
      );
    return db
      .select()
      .from(offers)
      .where(
        or(
          and(
            eq(offers.clientId, conversation.userA),
            eq(offers.freelancerId, conversation.userB),
          ),
          and(
            eq(offers.clientId, conversation.userB),
            eq(offers.freelancerId, conversation.userA),
          ),
        ),
      )
      .orderBy(desc(offers.createdAt))
      .limit(25);
  },
);

export const requirementsAction = serviceAction(
  submitRequirementsSchema,
  (input, { user }) =>
    submitRequirements(user.id, input.contractId, input.answers),
);
export const notificationSummary = serviceAction(
  z.strictObject({}),
  async (_input, { user }) => {
    const [row] = await getDatabase()
      .select({ unread: sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, user.id),
          sql`${notifications.readAt} is null`,
        ),
      );
    return { unread: row?.unread ?? 0 };
  },
);

"use server";
import { z } from "zod";
import { messageInputSchema } from "@gigwura/shared/schemas/messaging";
import {
  sendMessage,
  markRead,
  listMessages,
  listConversations,
  getOrCreatePairConversation,
  isBlockedBetween,
} from "@gigwura/server/messaging/index";
import { inboxCursorSchema } from "@gigwura/server/messaging/readState";
import { DomainError } from "@gigwura/shared/errors";
import { serviceAction } from "../../lib/action";
export const sendMessageAction = serviceAction(
  messageInputSchema,
  (input, { user }) =>
    sendMessage(user.id, input.conversationId, input.body, input.attachments),
);
export const markConversationRead = serviceAction(
  z.strictObject({ conversationId: z.uuid() }),
  (input, { user }) => markRead(user.id, input.conversationId),
);
export const getConversationMessages = serviceAction(
  z.strictObject({ conversationId: z.uuid() }),
  (input, { user }) => listMessages(user.id, input.conversationId),
);
export const getInbox = serviceAction(
  z.strictObject({ cursor: inboxCursorSchema.optional() }),
  (input, { user }) => listConversations(user.id, input.cursor),
);
export const startConversation = serviceAction(
  z.strictObject({
    recipientId: z.uuid(),
    context: z
      .strictObject({
        jobId: z.uuid().optional(),
        serviceId: z.uuid().optional(),
        proposalId: z.uuid().optional(),
      })
      .optional(),
  }),
  async (input, { user }) => {
    if (await isBlockedBetween(user.id, input.recipientId))
      throw new DomainError("BLOCKED");
    return getOrCreatePairConversation(
      user.id,
      input.recipientId,
      input.context,
    );
  },
);

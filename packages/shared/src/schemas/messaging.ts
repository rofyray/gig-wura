import { z } from "zod";
import { activity_type } from "../enums";
import { attachmentSchema, idSchema } from "./common";

export const contactMatchKinds = [
  "phone",
  "email",
  "whatsapp",
  "telegram",
] as const;
export type ContactMatchKind = (typeof contactMatchKinds)[number];
export type AttachmentRef = z.infer<typeof attachmentSchema>;
export const systemMessageTypes = [
  ...activity_type,
  "offer_sent",
  "offer_accepted",
  "offer_declined",
  "offer_withdrawn",
  "offer_expired",
] as const;
export type SystemMessageType = (typeof systemMessageTypes)[number];
export const messageInputSchema = z.strictObject({
  conversationId: idSchema,
  body: z.string().trim().min(1).max(4000),
  attachments: z.array(attachmentSchema).max(5).default([]),
});

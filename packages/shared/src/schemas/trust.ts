import { z } from "zod";
import { report_target } from "../enums";
import {
  categoryIdSchema,
  idSchema,
  phoneSchema,
  shortTextSchema,
} from "./common";
const rating = z.number().int().min(1).max(5);
const reviewBase = {
  contractId: idSchema,
  text: z.string().trim().min(10).max(1000),
};
export const reviewInputSchema = z.discriminatedUnion("direction", [
  z.strictObject({
    ...reviewBase,
    direction: z.literal("client_to_freelancer"),
    ratings: z.strictObject({
      quality: rating,
      communication: rating,
      timeliness: rating,
      value: rating,
    }),
  }),
  z.strictObject({
    ...reviewBase,
    direction: z.literal("freelancer_to_client"),
    ratings: z.strictObject({
      communication: rating,
      clarity: rating,
      paymentPromptness: rating,
    }),
  }),
]);
export const reportInputSchema = z.strictObject({
  targetType: z.enum(report_target),
  targetId: idSchema,
  reasonCode: z.enum([
    "scam",
    "off_platform_payment",
    "harassment",
    "fake_profile",
    "inappropriate_content",
    "copyright",
    "other",
  ]),
  details: z.string().trim().max(3000),
});
export const conciergeRequestSchema = z.strictObject({
  contact: z
    .strictObject({
      name: shortTextSchema,
      phoneE164: phoneSchema.optional(),
      email: z.email().max(254).optional(),
      prefers: z.enum(["whatsapp", "call", "email"]),
    })
    .refine(
      (v) => (v.prefers === "email" ? !!v.email : !!v.phoneE164),
      "Preferred contact is missing",
    ),
  need: z.string().trim().min(10).max(3000),
  categoryId: categoryIdSchema,
  budgetHint: z.string().max(300).optional(),
  timelineHint: z.string().max(300).optional(),
});
export const payoutMethodInputSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("mobile_money"),
    bankCode: z.enum(["MTN", "VOD", "ATL"]),
    accountNumber: phoneSchema,
  }),
  z.strictObject({
    type: z.literal("bank"),
    bankCode: z.string().regex(/^\d{3,10}$/),
    accountNumber: z.string().regex(/^\d{6,20}$/),
  }),
]);

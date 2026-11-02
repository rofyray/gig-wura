import { z } from "zod";
import { normalizePhone } from "../auth/phone";
export const conciergeInputSchema = z
  .object({
    need: z.string().trim().min(20).max(3000),
    categoryId: z.string().max(100).optional(),
    budgetHint: z.string().trim().max(200).optional(),
    timelineHint: z.string().trim().max(200).optional(),
    name: z.string().trim().min(2).max(100),
    phone: z
      .string()
      .trim()
      .transform((v) => (v ? normalizePhone(v) : ""))
      .default(""),
    email: z.union([z.email(), z.literal("")]).default(""),
    prefers: z.enum(["whatsapp", "call", "email"]),
    captchaToken: z.string().max(2048).optional(),
  })
  .refine((v) => (v.prefers === "email" ? !!v.email : !!v.phone));
export type ConciergeInput = z.input<typeof conciergeInputSchema>;
export const shortlistSchema = z
  .array(
    z.object({
      freelancerId: z.uuid(),
      addedAt: z.string(),
      note: z.string().trim().max(500).optional(),
    }),
  )
  .max(3);

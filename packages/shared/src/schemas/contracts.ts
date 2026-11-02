import { z } from "zod";
import {
  attachmentSchema,
  dateSchema,
  httpUrlSchema,
  idSchema,
  positivePesewasSchema,
  shortTextSchema,
} from "./common";
const termsBase = {
  title: z.string().trim().min(5).max(80),
  description: z.string().min(20).max(2000),
  revisionsPerDelivery: z.number().int().min(0).max(5),
};
export const contractTermsSchema = z
  .discriminatedUnion("type", [
    z.strictObject({
      ...termsBase,
      type: z.literal("milestones"),
      milestones: z
        .array(
          z.strictObject({
            title: z.string().trim().min(3).max(80),
            description: z.string().max(500).optional(),
            amountPesewas: positivePesewasSchema,
            dueDate: dateSchema.optional(),
          }),
        )
        .min(1)
        .max(6),
    }),
    z.strictObject({
      ...termsBase,
      type: z.literal("monthly"),
      monthly: z.strictObject({
        amountPesewas: positivePesewasSchema,
        deliverables: z.array(shortTextSchema.min(3)).min(1).max(10),
        firstCycleStartDate: dateSchema,
        noticeDays: z.number().int().min(7).max(30),
      }),
    }),
  ])
  .refine(
    (v) =>
      v.type !== "milestones" ||
      v.milestones.reduce((sum, m) => sum + BigInt(m.amountPesewas), 0n) <=
        BigInt(Number.MAX_SAFE_INTEGER),
    "Total exceeds safe money range",
  );
export type ContractTerms = z.infer<typeof contractTermsSchema>;
export const offerTermsSchema = contractTermsSchema;
export const deliveryInputSchema = z.strictObject({
  milestoneId: idSchema,
  message: z.string().trim().min(10).max(2000),
  files: z.array(attachmentSchema).max(10).default([]),
  links: z.array(httpUrlSchema).max(10).default([]),
});

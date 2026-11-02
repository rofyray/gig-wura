import { z } from "zod";
import {
  budget_kind,
  contract_type,
  experience_level,
  ghana_region,
  job_visibility,
  language_code,
  location_mode,
  service_billing,
} from "../enums";
import {
  attachmentSchema,
  categoryIdSchema,
  dateSchema,
  idSchema,
  positivePesewasSchema,
  shortTextSchema,
  storagePathSchema,
  tagsSchema,
} from "./common";
export const serviceTierSchema = z.strictObject({
  key: z.enum(["basic", "standard", "premium"]),
  name: shortTextSchema,
  summary: z.string().trim().min(1).max(300),
  pricePesewas: positivePesewasSchema,
  deliveryDays: z.number().int().min(1).max(60),
  revisions: z.number().int().min(0).max(10),
  features: z.array(shortTextSchema).min(1).max(8),
});
const requirementBase = {
  id: z.string().min(1).max(100),
  prompt: z.string().trim().min(1).max(300),
  required: z.boolean(),
};
export const requirementSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...requirementBase, type: z.literal("text") }),
  z.strictObject({ ...requirementBase, type: z.literal("file") }),
  z.strictObject({
    ...requirementBase,
    type: z.literal("choice"),
    options: z.array(shortTextSchema).min(2).max(20),
  }),
]);
export const serviceDraftSchema = z
  .strictObject({
    title: z.string().trim().min(15).max(80),
    categoryId: categoryIdSchema,
    subcategoryId: shortTextSchema,
    description: z.string().max(1500),
    gallery: z
      .array(
        z.strictObject({
          path: storagePathSchema,
          kind: z.enum(["image", "pdf"]),
          thumbPath: storagePathSchema.optional(),
        }),
      )
      .min(1)
      .max(4),
    tags: tagsSchema.max(5),
    billing: z.enum(service_billing),
    tiers: z.array(serviceTierSchema).min(1).max(3),
    requirements: z.array(requirementSchema).max(10),
  })
  .superRefine((v, ctx) => {
    if (new Set(v.tiers.map((tier) => tier.key)).size !== v.tiers.length)
      ctx.addIssue({
        code: "custom",
        path: ["tiers"],
        message: "Duplicate tier key",
      });
    if (
      v.tiers.some(
        (tier, index) =>
          index > 0 && tier.pricePesewas <= v.tiers[index - 1]!.pricePesewas,
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["tiers"],
        message: "Tier prices must increase",
      });
    if (new Set(v.requirements.map((r) => r.id)).size !== v.requirements.length)
      ctx.addIssue({
        code: "custom",
        path: ["requirements"],
        message: "Duplicate requirement ID",
      });
  });
/** Drafts may exist before their first owned media upload; publication uses serviceDraftSchema. */
export const serviceSaveDraftSchema = serviceDraftSchema.safeExtend({
  gallery: z.array(serviceDraftSchema.shape.gallery.element).max(4),
});
export const jobDraftSchema = z
  .strictObject({
    title: z.string().trim().min(10).max(100),
    description: z.string().trim().min(50).max(5000),
    categoryId: categoryIdSchema,
    subcategoryId: shortTextSchema,
    skills: tagsSchema,
    contractType: z.enum(contract_type),
    budgetKind: z.enum(budget_kind),
    budgetMinPesewas: positivePesewasSchema,
    budgetMaxPesewas: positivePesewasSchema,
    startBy: dateSchema.optional(),
    durationDays: z.number().int().min(1).max(3650).optional(),
    experienceLevel: z.enum(experience_level),
    visibility: z.enum(job_visibility),
    locationMode: z.enum(location_mode),
    locationRegion: z.enum(ghana_region).optional(),
    languagePrefs: z.array(z.enum(language_code)).max(10),
    attachments: z.array(attachmentSchema).max(5),
    templateId: shortTextSchema.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.budgetMaxPesewas < v.budgetMinPesewas)
      ctx.addIssue({
        code: "custom",
        path: ["budgetMaxPesewas"],
        message: "Budget range is reversed",
      });
    if (v.budgetKind === "fixed" && v.budgetMaxPesewas !== v.budgetMinPesewas)
      ctx.addIssue({
        code: "custom",
        path: ["budgetMaxPesewas"],
        message: "Fixed budget amounts differ",
      });
    if ((v.contractType === "monthly") !== (v.budgetKind === "monthly"))
      ctx.addIssue({
        code: "custom",
        path: ["budgetKind"],
        message: "Budget does not match contract type",
      });
    if (v.locationMode === "onsite_possible" && !v.locationRegion)
      ctx.addIssue({
        code: "custom",
        path: ["locationRegion"],
        message: "Region required for onsite work",
      });
  });
export const proposalInputSchema = z.strictObject({
  jobId: idSchema,
  coverLetter: z.string().trim().min(50).max(2000),
  pricing: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("milestones"),
      milestones: z
        .array(
          z.strictObject({
            title: shortTextSchema,
            amountPesewas: positivePesewasSchema,
            dueInDays: z.number().int().min(1).max(3650).optional(),
          }),
        )
        .min(1)
        .max(6),
    }),
    z.strictObject({
      kind: z.literal("monthly"),
      amountPesewas: positivePesewasSchema,
    }),
  ]),
  timelineDays: z.number().int().min(1).max(3650),
  attachments: z.array(attachmentSchema).max(5).default([]),
});
export type ServiceDraft = z.infer<typeof serviceDraftSchema>;
/** Validates API input and maps tiers to the PRD03 persisted JSON contract. */
export function serviceTiersForStorage(input: ServiceDraft["tiers"]) {
  const tiers = serviceDraftSchema.shape.tiers.parse(input);
  if (
    new Set(tiers.map((tier) => tier.key)).size !== tiers.length ||
    tiers.some(
      (tier, i) => i > 0 && tier.pricePesewas <= tiers[i - 1]!.pricePesewas,
    )
  )
    throw new Error("Invalid tier ordering");
  return tiers.map(({ pricePesewas, deliveryDays, ...tier }) => ({
    ...tier,
    price_pesewas: pricePesewas,
    delivery_days: deliveryDays,
  }));
}
export type JobDraft = z.infer<typeof jobDraftSchema>;
export type ProposalInput = z.infer<typeof proposalInputSchema>;

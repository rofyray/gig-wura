import { z } from "zod";
import { entity_type, ghana_region, language_code } from "../enums";
import {
  categoryIdSchema,
  dateSchema,
  httpUrlSchema,
  pesewasSchema,
  shortTextSchema,
  tagsSchema,
} from "./common";
export const clientProfileDraftSchema = z.strictObject({
  name: shortTextSchema,
  businessName: z.string().max(120).optional(),
  entityType: z.enum(entity_type).nullable(),
  industry: z.string().max(120).optional(),
  teamSize: z.string().max(50).optional(),
  region: z.enum(ghana_region).nullable(),
  city: z.string().max(120).optional(),
  links: z.array(httpUrlSchema).max(5).default([]),
});
const experience = z
  .strictObject({
    title: shortTextSchema,
    organisation: shortTextSchema,
    startDate: dateSchema,
    endDate: dateSchema.optional(),
    description: z.string().max(1000).optional(),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    path: ["endDate"],
    message: "End date precedes start",
  });
export const freelancerProfileDraftSchema = z.strictObject({
  handle: z
    .string()
    .regex(/^[a-z0-9-]{3,30}$/)
    .refine((value) => !value.startsWith("draft-")),
  headline: z.string().max(70),
  bio: z.string().max(1200),
  region: z.enum(ghana_region).optional(),
  city: z.string().max(120).optional(),
  languages: z
    .array(
      z.strictObject({ code: z.enum(language_code), level: shortTextSchema }),
    )
    .max(10)
    .refine(
      (items) => new Set(items.map((item) => item.code)).size === items.length,
      "Duplicate language",
    ),
  categoryIds: z.array(categoryIdSchema).max(3),
  subcategoryIds: tagsSchema.default([]),
  skills: tagsSchema,
  tools: tagsSchema,
  hourlyGuidePesewas: pesewasSchema.nullable().optional(),
  projectFromPesewas: pesewasSchema.nullable().optional(),
  monthlyFromPesewas: pesewasSchema.nullable().optional(),
  availability: z.strictObject({
    status: z.enum(["available", "limited", "away"]),
    returnDate: dateSchema.optional(),
    message: z.string().max(300).optional(),
  }),
  experience: z.array(experience).max(20).default([]),
  education: z
    .array(
      z.strictObject({
        institution: shortTextSchema,
        qualification: shortTextSchema,
        year: z.number().int().min(1900).max(2200).optional(),
      }),
    )
    .max(20)
    .default([]),
  certifications: z
    .array(
      z.strictObject({
        name: shortTextSchema,
        issuer: shortTextSchema,
        year: z.number().int().min(1900).max(2200).optional(),
      }),
    )
    .max(20)
    .default([]),
});
export const profileDraftSchema = freelancerProfileDraftSchema;
export type FreelancerProfileDraft = z.infer<
  typeof freelancerProfileDraftSchema
>;
export type ClientProfileDraft = z.infer<typeof clientProfileDraftSchema>;

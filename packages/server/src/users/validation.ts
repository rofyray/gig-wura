import { z } from "zod";
import { freelancerProfileDraftSchema } from "@gigwura/shared/schemas/profiles";
import {
  categoryIdSchema,
  httpUrlSchema,
  storagePathSchema,
} from "@gigwura/shared/schemas/common";
export const modesSchema = z
  .strictObject({ client: z.boolean(), freelancer: z.boolean() })
  .refine((v) => v.client || v.freelancer);
export const profilePatchSchema = freelancerProfileDraftSchema
  .extend({
    subcategoryIds:
      freelancerProfileDraftSchema.shape.subcategoryIds.removeDefault(),
    experience: freelancerProfileDraftSchema.shape.experience.removeDefault(),
    education: freelancerProfileDraftSchema.shape.education.removeDefault(),
    certifications:
      freelancerProfileDraftSchema.shape.certifications.removeDefault(),
  })
  .partial();
export const availabilitySchema =
  freelancerProfileDraftSchema.shape.availability;
const reserved = new Set([
  "admin",
  "gigwura",
  "support",
  "help",
  "api",
  "auth",
  "browse",
  "search",
  "dashboard",
  "onboarding",
  "profile",
  "settings",
  "wallet",
  "receipts",
  "pay",
  "sign-in",
  "sign-up",
  "reset",
  "messages",
  "notifications",
  "services",
  "jobs",
  "workroom",
  "concierge",
  "how-ranking-works",
]);
export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{3,30}$/)
  .refine((h) => !reserved.has(h) && !h.startsWith("draft-"));
export const portfolioSchema = z
  .strictObject({
    id: z.uuid().optional(),
    title: z.string().trim().min(1).max(120),
    description: z.string().max(1200).optional(),
    categoryId: categoryIdSchema.optional(),
    media: z
      .array(
        z.strictObject({
          path: storagePathSchema,
          kind: z.enum(["image", "pdf"]),
          w: z.number().int().positive().optional(),
          h: z.number().int().positive().optional(),
          thumb_path: storagePathSchema.optional(),
        }),
      )
      .max(10),
    link: httpUrlSchema.optional(),
  })
  .refine((v) => v.media.length > 0 || !!v.link);
export function profileCompleteness(
  p: {
    avatarPath: string | null;
    handle: string;
    headline: string | null;
    bio: string | null;
    categoryIds: string[];
    skills: string[] | null;
    languages: unknown;
  },
  portfolioCount: number,
) {
  const missing: string[] = [];
  if (!p.avatarPath) missing.push("photo");
  if (!handleSchema.safeParse(p.handle).success) missing.push("handle");
  if (!p.headline?.trim()) missing.push("headline");
  if ((p.bio ?? "").trim().length < 80) missing.push("bio");
  if (!p.categoryIds.length) missing.push("category");
  if ((p.skills?.length ?? 0) < 3) missing.push("skills");
  if (!Array.isArray(p.languages) || !p.languages.length)
    missing.push("language");
  if (portfolioCount < 1) missing.push("portfolio");
  return {
    complete: missing.length === 0,
    missing,
    percent: Math.round(((8 - missing.length) / 8) * 100),
  };
}
/** P6 replaces the conservative initial contact check with the shared safety service. */
export function containsContactInfo(text: string) {
  return /[\w.+-]+\s*@\s*[\w.-]+\.[a-z]{2,}|(?:https?:\/\/|www\.)\S+|(?:\+?233|0)[\s().-]*[235](?:[\s().-]*\d){8}|(?:whats?app|telegram|call|phone)\s*[:+@\d]/i.test(
    text,
  );
}

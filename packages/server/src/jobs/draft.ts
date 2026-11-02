import type { jobs } from "@gigwura/db";
import { jobDraftSchema } from "@gigwura/shared/schemas/marketplace";
export function jobDraftFromRow(job: typeof jobs.$inferSelect) {
  return jobDraftSchema.parse({
    title: job.title,
    description: job.description ?? "",
    categoryId: job.categoryId,
    subcategoryId: job.subcategoryId,
    skills: job.skills ?? [],
    contractType: job.contractType,
    budgetKind: job.budgetKind,
    budgetMinPesewas: job.budgetMinPesewas,
    budgetMaxPesewas: job.budgetMaxPesewas,
    ...(job.startBy ? { startBy: job.startBy } : {}),
    ...(job.durationDays ? { durationDays: job.durationDays } : {}),
    experienceLevel: job.experienceLevel ?? "intermediate",
    visibility: job.visibility,
    locationMode: job.locationMode,
    ...(job.locationRegion ? { locationRegion: job.locationRegion } : {}),
    languagePrefs: job.languagePrefs ?? [],
    attachments: job.attachments,
    ...(job.templateId ? { templateId: job.templateId } : {}),
  });
}

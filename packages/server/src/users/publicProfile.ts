import "server-only";
import { and, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  portfolioItems,
  reviews,
  services,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { z } from "zod";
import { freelancerProfileDraftSchema } from "@gigwura/shared/schemas/profiles";
import { handleSchema, portfolioSchema } from "./validation";
const profileSchema = z.object({
  user_id: z.uuid(),
  handle: z.string(),
  display_name: z.string(),
  avatar_path: z.string().nullable(),
  headline: z.string().nullable(),
  bio: z.string().nullable(),
  region: z.string().nullable(),
  city: z.string().nullable(),
  languages: z.array(z.object({ code: z.string(), level: z.string() })),
  category_ids: z.array(z.string()),
  subcategory_ids: z.array(z.string()).nullable(),
  skills: z.array(z.string()).nullable(),
  tools: z.array(z.string()).nullable(),
  hourly_guide_pesewas: z.coerce
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .nullable(),
  project_from_pesewas: z.coerce
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .nullable(),
  monthly_from_pesewas: z.coerce
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .nullable(),
  availability: z.object({
    status: z.enum(["available", "limited", "away"]),
    return_date: z.string().optional(),
    message: z.string().optional(),
  }),
  experience: freelancerProfileDraftSchema.shape.experience,
  education: freelancerProfileDraftSchema.shape.education,
  certifications: freelancerProfileDraftSchema.shape.certifications,
  badges: z.array(
    z.object({
      type: z.string(),
      granted_at: z.string().optional(),
      expires_at: z.string().optional(),
    }),
  ),
});
export async function getPublicProfile(
  handle: string,
  db: Database | Transaction = getDatabase(),
) {
  const parsed = handleSchema.safeParse(handle);
  if (!parsed.success) return null;
  const rows = await db.execute(
    sql`select user_id,handle,display_name,avatar_path,headline,bio,region,city,languages,category_ids,subcategory_ids,skills,tools,hourly_guide_pesewas,project_from_pesewas,monthly_from_pesewas,availability,experience,education,certifications,badges from public.public_freelancer_profiles where handle=${parsed.data} limit 1`,
  );
  if (!rows[0]) return null;
  const profile = profileSchema.parse(rows[0]);
  const [portfolio, publishedServices, publishedReviews] = await Promise.all([
    db
      .select({
        id: portfolioItems.id,
        title: portfolioItems.title,
        description: portfolioItems.description,
        media: portfolioItems.media,
        link: portfolioItems.link,
      })
      .from(portfolioItems)
      .where(eq(portfolioItems.userId, profile.user_id))
      .orderBy(portfolioItems.sortOrder, portfolioItems.createdAt),
    db
      .select({
        id: services.id,
        title: services.title,
        slug: services.slug,
        categoryId: services.categoryId,
        gallery: services.gallery,
        minPricePesewas: services.minPricePesewas,
      })
      .from(services)
      .where(
        and(
          eq(services.freelancerId, profile.user_id),
          eq(services.status, "published"),
        ),
      )
      .limit(20),
    db
      .select({
        id: reviews.id,
        overall: reviews.overall,
        text: reviews.text,
        publishedAt: reviews.publishedAt,
      })
      .from(reviews)
      .where(
        and(
          eq(reviews.revieweeId, profile.user_id),
          eq(reviews.status, "published"),
        ),
      )
      .limit(20),
  ]);
  return {
    ...profile,
    portfolio: portfolio.map((item) => ({
      ...item,
      media: portfolioSchema.shape.media.parse(item.media),
    })),
    services: publishedServices,
    reviews: publishedReviews,
  };
}
export type PublicProfile = NonNullable<
  Awaited<ReturnType<typeof getPublicProfile>>
>;

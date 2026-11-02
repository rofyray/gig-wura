import { toPesewas } from "@gigwura/shared/money";
import { z } from "zod";
import { ghana_region, language_code } from "@gigwura/shared/enums";
const optionalText = z.string().trim().max(100).optional();
const amount = z.coerce
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER)
  .optional();
export const searchInputSchema = z
  .object({
    q: z.string().trim().max(120).default(""),
    category: optionalText,
    sub: optionalText,
    minPrice: amount,
    maxPrice: amount,
    maxDelivery: z.coerce.number().int().min(1).max(60).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    verified: z.boolean().optional(),
    badge: optionalText,
    language: z.enum(language_code).optional(),
    region: z.enum(ghana_region).optional(),
    available: z.boolean().optional(),
    billing: z.enum(["one_off", "monthly"]).optional(),
    sort: z
      .enum([
        "relevance",
        "rating",
        "price_low",
        "newest",
        "response_time",
        "budget",
      ])
      .default("relevance"),
    page: z.coerce.number().int().min(1).max(400).default(1),
    contractType: z.enum(["milestones", "monthly"]).optional(),
    experienceLevel: optionalText,
    locationMode: z.enum(["remote", "onsite_possible"]).optional(),
    minBudget: amount,
    maxBudget: amount,
  })
  .refine(
    (v) =>
      v.minPrice === undefined ||
      v.maxPrice === undefined ||
      v.minPrice <= v.maxPrice,
  )
  .refine(
    (v) =>
      v.minBudget === undefined ||
      v.maxBudget === undefined ||
      v.minBudget <= v.maxBudget,
  );
export type SearchInput = z.input<typeof searchInputSchema>;
export type SearchFilters = z.output<typeof searchInputSchema>;
export function filtersFromParams(
  params: Record<string, string | string[] | undefined>,
): SearchFilters {
  const raw: Record<string, unknown> = Object.fromEntries(
    Object.entries(params).filter(([, v]) => typeof v === "string" && v !== ""),
  );
  for (const key of ["verified", "available"])
    if (key in raw) raw[key] = raw[key] === "true";
  for (const key of ["minPrice", "maxPrice"])
    if (typeof raw[key] === "string") raw[key] = toPesewas(raw[key]);
  return searchInputSchema.parse(raw);
}

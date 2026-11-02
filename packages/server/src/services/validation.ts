import { z } from "zod";
import {
  serviceDraftSchema,
  serviceSaveDraftSchema,
  serviceTierSchema,
} from "@gigwura/shared/schemas/marketplace";
import { DomainError } from "@gigwura/shared/errors";
export const tierKeySchema = z.enum(["basic", "standard", "premium"]);
export const storedTierSchema = serviceTierSchema
  .omit({ pricePesewas: true, deliveryDays: true })
  .extend({
    price_pesewas: serviceTierSchema.shape.pricePesewas,
    delivery_days: serviceTierSchema.shape.deliveryDays,
  });
export const moderationDecisionSchema = z.strictObject({
  serviceId: z.uuid(),
  decision: z.enum(["published", "changes_requested"]),
  reasonCodes: z
    .array(
      z.enum([
        "contact_details",
        "unclear_scope",
        "wrong_category",
        "image_quality",
        "restricted",
        "prohibited",
      ]),
    )
    .max(6),
  note: z.string().trim().max(1000),
});
export function serviceSlug(title: string, suffix: string) {
  const stem =
    title
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 65)
      .replace(/-$/g, "") || "service";
  if (!/^[a-z0-9]{4}$/.test(suffix)) throw new DomainError("VALIDATION");
  return `${stem}-${suffix}`;
}
export function draftFromRow(row: {
  title: string;
  categoryId: string;
  subcategoryId: string;
  description: string | null;
  gallery: unknown;
  tags: string[];
  billing: string;
  tiers: unknown;
  requirements: unknown;
}) {
  const tiers = z
    .array(storedTierSchema)
    .parse(row.tiers)
    .map(({ price_pesewas, delivery_days, ...tier }) => ({
      ...tier,
      pricePesewas: price_pesewas,
      deliveryDays: delivery_days,
    }));
  return {
    title: row.title,
    categoryId: serviceDraftSchema.shape.categoryId.parse(row.categoryId),
    subcategoryId: row.subcategoryId,
    description: row.description ?? "",
    gallery: serviceSaveDraftSchema.shape.gallery.parse(row.gallery),
    tags: row.tags,
    billing: z.enum(["one_off", "monthly"]).parse(row.billing),
    tiers,
    requirements: serviceDraftSchema.shape.requirements.parse(row.requirements),
  };
}

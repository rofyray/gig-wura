import { z } from "zod";
import {
  serviceSaveDraftSchema,
  serviceTierSchema,
  requirementSchema,
} from "@gigwura/shared/schemas/marketplace";
// The offline mirror retains incomplete typing, but still verifies every structural field.
export const serviceMirrorSchema = z.strictObject({
  ...serviceSaveDraftSchema.shape,
  title: z.string().max(80),
  subcategoryId: z.string().max(120),
  tiers: z
    .array(
      serviceTierSchema.extend({
        name: z.string().max(120),
        summary: z.string().max(300),
        pricePesewas: z.number().int().nonnegative(),
        deliveryDays: z.number().int().min(0).max(60),
        features: z.array(z.string().max(120)).max(8),
      }),
    )
    .min(1)
    .max(3),
  requirements: z
    .array(
      z.discriminatedUnion("type", [
        requirementSchema.options[0].extend({ prompt: z.string().max(300) }),
        requirementSchema.options[1].extend({ prompt: z.string().max(300) }),
        requirementSchema.options[2].extend({
          prompt: z.string().max(300),
          options: z.array(z.string().max(120)).max(20),
        }),
      ]),
    )
    .max(10),
});

const mirrorEnvelopeSchema = z.strictObject({
  baseVersion: z.string().nullable(),
  draft: serviceMirrorSchema,
});
/** A mirror is a recovery buffer for unsaved changes against this exact server version. */
export function restoreServiceMirror(
  raw: string,
  serverVersion: string | null,
) {
  try {
    const value = mirrorEnvelopeSchema.safeParse(JSON.parse(raw));
    return value.success && value.data.baseVersion === serverVersion
      ? value.data.draft
      : null;
  } catch {
    return null;
  }
}
export function encodeServiceMirror(
  draft: z.infer<typeof serviceMirrorSchema>,
  acknowledged: z.infer<typeof serviceMirrorSchema>,
  baseVersion: string | null,
) {
  return JSON.stringify(draft) === JSON.stringify(acknowledged)
    ? null
    : JSON.stringify({ baseVersion, draft });
}

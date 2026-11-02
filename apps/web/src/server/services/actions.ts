"use server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { services } from "@gigwura/db";
import { action, serviceAction } from "@/lib/action";
import { serviceSaveDraftSchema } from "@gigwura/shared/schemas/marketplace";
import {
  saveServiceDraft,
  submitServiceForReview,
  changeServiceStatus,
  requestServiceQuote,
  requireServiceOwner,
} from "@gigwura/server/services/index";
import { prepareServiceCheckout } from "@gigwura/server/services/order";
import {
  submitRequirements,
  submitRequirementsSchema,
} from "@gigwura/server/services/requirements";
import { tierKeySchema } from "@gigwura/server/services/validation";
import { DomainError } from "@gigwura/shared/errors";
import { storagePathSchema } from "@gigwura/shared/schemas/common";
import { createClient } from "@/lib/supabase/server";
export const saveServiceAction = action(
  z.strictObject({
    id: z.uuid(),
    draft: serviceSaveDraftSchema,
    confirmReview: z.boolean().default(false),
  }),
  (input, { user, tx }) => saveServiceDraft(user.id, input, tx),
);
export const submitServiceAction = action(
  z.strictObject({ serviceId: z.uuid() }),
  (input, { user, tx }) => submitServiceForReview(user.id, input.serviceId, tx),
);
export const changeServiceStatusAction = action(
  z.strictObject({
    serviceId: z.uuid(),
    target: z.enum(["paused", "published", "archived"]),
  }),
  (input, { user, tx }) =>
    changeServiceStatus(user.id, input.serviceId, input.target, tx),
);
export const quoteServiceAction = action(
  z.strictObject({ serviceId: z.uuid() }),
  (input, { user, tx }) => requestServiceQuote(user.id, input.serviceId, tx),
);
export const orderServiceAction = serviceAction(
  z.strictObject({ serviceId: z.uuid(), tierKey: tierKeySchema }),
  (input, { user }) =>
    prepareServiceCheckout(user.id, input.serviceId, input.tierKey),
  { rateLimit: { key: "service-order", capacity: 5, refillPerSecond: 1 / 30 } },
);
export const submitServiceRequirementsAction = serviceAction(
  submitRequirementsSchema,
  (input, { user }) =>
    submitRequirements(user.id, input.contractId, input.answers),
);
export const removeServiceMediaAction = action(
  z.strictObject({ serviceId: z.uuid(), path: storagePathSchema }),
  async (input, { user, tx }) => {
    const { service } = await requireServiceOwner(tx, user.id, input.serviceId);
    const gallery = serviceSaveDraftSchema.shape.gallery.parse(service.gallery),
      item = gallery.find((x) => x.path === input.path);
    if (
      !item ||
      !["draft", "changes_requested", "published", "paused"].includes(
        service.status,
      ) ||
      !item.path.startsWith(`${service.id}/${user.id}/`) ||
      (item.thumbPath &&
        !item.thumbPath.startsWith(`${service.id}/${user.id}/`))
    )
      throw new DomainError("FORBIDDEN");
    if (service.status !== "draft" && gallery.length === 1)
      throw new DomainError("VALIDATION");
    const client = await createClient();
    const result = await client.storage
      .from("service-media")
      .remove([item.path, ...(item.thumbPath ? [item.thumbPath] : [])]);
    if (result.error) throw new DomainError("VALIDATION");
    await tx
      .update(services)
      .set({ gallery: gallery.filter((x) => x.path !== item.path) })
      .where(eq(services.id, service.id));
    return { removed: item.path };
  },
);

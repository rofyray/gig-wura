import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  getDatabase,
  services,
  users,
  freelancerProfiles,
  subcategories,
  categories,
  platformConfig,
  reviews,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { z } from "zod";
import {
  serviceDraftSchema,
  serviceSaveDraftSchema,
  serviceTiersForStorage,
} from "@gigwura/shared/schemas/marketplace";
import { platformConfigSchema } from "@gigwura/shared/schemas/config";
import { DomainError } from "@gigwura/shared/errors";
import { assertTransition } from "@gigwura/shared/state/service";
import { readBadges, requireFreelancer } from "../kyc/access";
import { maskContactInfo } from "../messaging/contactInfo";
import { isBlockedBetween } from "../messaging/blocks";
import { getOrCreatePairConversation } from "../messaging/conversations";
import { requireAdmin } from "../admin/context";
import { writeAudit } from "../admin/action";
import { notify } from "../notify";
import { clock } from "../clock";
import {
  draftFromRow,
  moderationDecisionSchema,
  serviceSlug,
  storedTierSchema,
} from "./validation";
export type ServiceConnection = Database | Transaction;
export async function serviceConfig(db: ServiceConnection) {
  const [row] = await db
    .select()
    .from(platformConfig)
    .where(eq(platformConfig.id, 1));
  if (!row) throw new DomainError("VALIDATION");
  return {
    ...platformConfigSchema.parse({
      platformFeeBps: row.platformFeeBps,
      processingFeeBps: row.processingFeeBps,
      timers: row.timers,
      limits: row.limits,
      flags: row.flags,
    }),
    version: row.version,
  };
}
export async function requireServiceCategory(
  tx: ServiceConnection,
  categoryId: string,
  subcategoryId: string,
  badges?: unknown,
) {
  const [row] = await tx
    .select()
    .from(subcategories)
    .where(
      and(
        eq(subcategories.id, subcategoryId),
        eq(subcategories.categoryId, categoryId),
        eq(subcategories.archived, false),
      ),
    );
  if (!row) throw new DomainError("VALIDATION");
  if (
    badges !== undefined &&
    row.restrictedTo &&
    !readBadges(badges).some(
      (b) =>
        b.type === row.restrictedTo &&
        (!b.expires_at || Date.parse(b.expires_at) > clock.now().getTime()),
    )
  )
    throw new DomainError("SUBCATEGORY_RESTRICTED");
  return row;
}
export async function requireServiceOwner(
  tx: Transaction,
  userId: string,
  serviceId: string,
) {
  const identity = await requireFreelancer(tx, userId);
  const [service] = await tx
    .select()
    .from(services)
    .where(
      and(
        eq(services.id, z.uuid().parse(serviceId)),
        eq(services.freelancerId, userId),
      ),
    )
    .for("update");
  if (!service) throw new DomainError("FORBIDDEN");
  return { ...identity, service };
}
export async function validateServiceMedia(
  tx: ServiceConnection,
  serviceId: string,
  userId: string,
  gallery: z.infer<typeof serviceDraftSchema>["gallery"],
) {
  for (const item of gallery) {
    for (const [path, kind] of [
      [item.path, item.kind],
      ...(item.thumbPath ? [[item.thumbPath, "image"]] : []),
    ] as [string, string][]) {
      if (!path.startsWith(`${serviceId}/${userId}/`))
        throw new DomainError("FORBIDDEN");
      const [object] = await tx.execute<{
        metadata: { size?: number; mimetype?: string };
      }>(
        sql`select metadata from storage.objects where bucket_id='service-media' and name=${path}`,
      );
      const mime = object?.metadata?.mimetype,
        size = Number(object?.metadata?.size);
      if (
        !object ||
        !Number.isFinite(size) ||
        size <= 0 ||
        size > 5 * 1024 * 1024 ||
        !(kind === "pdf"
          ? mime === "application/pdf"
          : ["image/webp", "image/jpeg", "image/png"].includes(mime ?? ""))
      )
        throw new DomainError("FORBIDDEN");
    }
  }
}
export async function refreshServiceSnapshots(
  freelancerId: string,
  db: ServiceConnection = getDatabase(),
) {
  await db.execute(
    sql`update public.services s set freelancer_snapshot=jsonb_build_object('handle',f.handle,'display_name',u.display_name,'avatar_path',u.avatar_path,'badges',f.badges,'availability',f.availability,'region',f.region,'languages',f.languages,'rating',coalesce(f.stats->'rating_avg',f.stats->'rating','0'::jsonb),'rating_count',coalesce(f.stats->'rating_count','0'::jsonb),'response_time_mins',f.stats->'response_time_mins') from public.freelancer_profiles f join public.users u on u.id=f.user_id where s.freelancer_id=f.user_id and f.user_id=${freelancerId}::uuid`,
  );
}
async function publishable(tx: Transaction, userId: string, excludeId: string) {
  const { user, profile } = await requireFreelancer(tx, userId);
  if (!profile.published || profile.applicationStatus !== "approved")
    throw new DomainError("FORBIDDEN");
  if (
    maskContactInfo(
      [user.displayName, profile.headline, profile.bio]
        .filter(Boolean)
        .join(" "),
      { hasContract: false },
    ).masked
  )
    throw new DomainError("VALIDATION");
  const config = await serviceConfig(tx);
  const [total] = await tx
    .select({ value: count() })
    .from(services)
    .where(
      and(
        eq(services.freelancerId, userId),
        inArray(services.status, ["published", "pending_review"]),
        ne(services.id, excludeId),
      ),
    );
  if ((total?.value ?? 0) >= config.limits.max_published_services)
    throw new DomainError("VALIDATION", {
      max: config.limits.max_published_services,
    });
  return { user, profile, config };
}
export async function saveServiceDraft(
  userId: string,
  input: unknown,
  db: ServiceConnection = getDatabase(),
) {
  const parsed = z
    .strictObject({
      id: z.uuid(),
      draft: serviceSaveDraftSchema,
      confirmReview: z.boolean().default(false),
    })
    .parse(input);
  return db.transaction(async (tx) => {
    await requireFreelancer(tx, userId);
    const [existing] = await tx
      .select()
      .from(services)
      .where(eq(services.id, parsed.id))
      .for("update");
    if (existing && existing.freelancerId !== userId)
      throw new DomainError("FORBIDDEN");
    if (
      existing &&
      !["draft", "changes_requested", "published", "paused"].includes(
        existing.status,
      )
    )
      throw new DomainError("ILLEGAL_TRANSITION");
    const value = parsed.draft,
      config = await serviceConfig(tx);
    await requireServiceCategory(tx, value.categoryId, value.subcategoryId);
    if (
      value.tiers.some(
        (t) =>
          t.pricePesewas < config.limits.min_milestone_pesewas ||
          t.pricePesewas > config.limits.max_milestone_pesewas,
      )
    )
      throw new DomainError("AMOUNT_OUT_OF_RANGE");
    await validateServiceMedia(tx, parsed.id, userId, value.gallery);
    const tiers = serviceTiersForStorage(value.tiers);
    const significant =
      existing &&
      (existing.title !== value.title ||
        existing.categoryId !== value.categoryId ||
        existing.subcategoryId !== value.subcategoryId ||
        existing.billing !== value.billing ||
        JSON.stringify(z.array(storedTierSchema).parse(existing.tiers)) !==
          JSON.stringify(tiers));
    if (
      existing?.status === "published" &&
      significant &&
      !parsed.confirmReview
    )
      throw new DomainError("VALIDATION");
    if (existing?.status === "paused" && significant)
      throw new DomainError("ILLEGAL_TRANSITION");
    if (
      existing &&
      ["published", "paused"].includes(existing.status) &&
      maskContactInfo(
        [
          value.title,
          value.description,
          ...value.tiers.flatMap((t) => [t.name, t.summary, ...t.features]),
        ].join(" "),
        { hasContract: false },
      ).masked
    )
      throw new DomainError("VALIDATION");
    const values = {
      ...value,
      tiers,
      status:
        existing?.status === "published" && significant
          ? ("pending_review" as const)
          : (existing?.status ?? ("draft" as const)),
    };
    const [result] = existing
      ? await tx
          .update(services)
          .set(values)
          .where(eq(services.id, existing.id))
          .returning()
      : await tx
          .insert(services)
          .values({ id: parsed.id, freelancerId: userId, ...values })
          .returning();
    return result!;
  });
}
export async function submitServiceForReview(
  userId: string,
  serviceId: string,
  db: ServiceConnection = getDatabase(),
) {
  return db.transaction(async (tx) => {
    const { service } = await requireServiceOwner(tx, userId, serviceId);
    assertTransition(service.status, "pending_review");
    const { profile, config } = await publishable(tx, userId, service.id);
    const draft = serviceDraftSchema.parse(draftFromRow(service));
    await requireServiceCategory(
      tx,
      draft.categoryId,
      draft.subcategoryId,
      profile.badges,
    );
    await validateServiceMedia(tx, service.id, userId, draft.gallery);
    if (
      draft.tiers.some(
        (t) =>
          t.pricePesewas < config.limits.min_milestone_pesewas ||
          t.pricePesewas > config.limits.max_milestone_pesewas,
      ) ||
      maskContactInfo(
        [
          draft.title,
          draft.description,
          ...draft.tiers.flatMap((t) => [t.name, t.summary, ...t.features]),
        ].join(" "),
        { hasContract: false },
      ).masked
    )
      throw new DomainError("VALIDATION");
    let slug = service.slug;
    if (!slug)
      for (let i = 0; i < 5; i++) {
        const candidate = serviceSlug(
          service.title,
          randomUUID().replaceAll("-", "").slice(0, 4),
        );
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`service-slug:${candidate}`},0))`,
        );
        const [used] = await tx
          .select({ id: services.id })
          .from(services)
          .where(eq(services.slug, candidate));
        if (!used) {
          slug = candidate;
          break;
        }
      }
    if (!slug) throw new DomainError("VALIDATION");
    await tx
      .update(services)
      .set({ status: "pending_review", slug, moderation: null })
      .where(eq(services.id, service.id));
    await refreshServiceSnapshots(userId, tx);
    return { id: service.id, status: "pending_review" as const, slug };
  });
}
export async function changeServiceStatus(
  userId: string,
  serviceId: string,
  target: "paused" | "published" | "archived",
  db: ServiceConnection = getDatabase(),
) {
  return db.transaction(async (tx) => {
    const { service } = await requireServiceOwner(tx, userId, serviceId);
    if (target === "published" && service.status !== "paused")
      throw new DomainError("ILLEGAL_TRANSITION");
    assertTransition(service.status, target);
    if (target === "published") {
      const { profile } = await publishable(tx, userId, service.id);
      const draft = serviceDraftSchema.parse(draftFromRow(service));
      if (
        maskContactInfo(
          [
            draft.title,
            draft.description,
            ...draft.tiers.flatMap((tier) => [
              tier.name,
              tier.summary,
              ...tier.features,
            ]),
          ].join(" "),
          { hasContract: false },
        ).masked
      )
        throw new DomainError("VALIDATION");
      await requireServiceCategory(
        tx,
        service.categoryId,
        service.subcategoryId,
        profile.badges,
      );
    }
    await tx
      .update(services)
      .set({ status: target })
      .where(eq(services.id, service.id));
    return { id: service.id, status: target };
  });
}
export async function moderateService(
  adminId: string,
  input: unknown,
  db: ServiceConnection = getDatabase(),
) {
  const value = moderationDecisionSchema.parse(input);
  return db.transaction(async (tx) => {
    const actor = await requireAdmin("moderation", adminId, tx);
    const [initial] = await tx
      .select()
      .from(services)
      .where(eq(services.id, value.serviceId));
    if (!initial) throw new DomainError("FORBIDDEN");
    const { service } = await requireServiceOwner(
      tx,
      initial.freelancerId,
      initial.id,
    );
    if (service.status !== "pending_review")
      throw new DomainError("ILLEGAL_TRANSITION");
    assertTransition(service.status, value.decision);
    if (value.decision === "published") {
      const { profile } = await publishable(
        tx,
        service.freelancerId,
        service.id,
      );
      await requireServiceCategory(
        tx,
        service.categoryId,
        service.subcategoryId,
        profile.badges,
      );
      await validateServiceMedia(
        tx,
        service.id,
        service.freelancerId,
        serviceDraftSchema.parse(draftFromRow(service)).gallery,
      );
    } else if (!value.reasonCodes.length) throw new DomainError("VALIDATION");
    const moderation = {
      reason_codes: value.reasonCodes,
      note: value.note,
      reviewed_at: clock.now().toISOString(),
    };
    await tx
      .update(services)
      .set({
        status: value.decision,
        moderation,
        ...(value.decision === "published" && !service.publishedAt
          ? { publishedAt: clock.now() }
          : {}),
      })
      .where(eq(services.id, service.id));
    await refreshServiceSnapshots(service.freelancerId, tx);
    await writeAudit(
      tx,
      actor,
      "service.moderate",
      { table: "services", id: service.id },
      { status: service.status },
      { status: value.decision },
      value.reasonCodes.join(","),
    );
    await notify(tx, service.freelancerId, "account_status", {
      status: `service_${value.decision}`,
      serviceId: service.id,
    });
    return { id: service.id, status: value.decision };
  });
}
export async function listMyServices(
  userId: string,
  db: ServiceConnection = getDatabase(),
) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.status !== "active" || !user.isFreelancer)
    throw new DomainError("FORBIDDEN");
  return db
    .select()
    .from(services)
    .where(eq(services.freelancerId, userId))
    .orderBy(desc(services.updatedAt))
    .limit(100);
}
export async function serviceTaxonomy(db: ServiceConnection = getDatabase()) {
  const [categoryRows, subcategoryRows] = await Promise.all([
    db.select().from(categories).orderBy(categories.sortOrder),
    db
      .select()
      .from(subcategories)
      .where(eq(subcategories.archived, false))
      .orderBy(subcategories.sortOrder),
  ]);
  return { categories: categoryRows, subcategories: subcategoryRows };
}
export async function getPublicService(
  slug: string,
  db: ServiceConnection = getDatabase(),
) {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const [row] = await db
    .select({
      service: services,
      profile: {
        handle: freelancerProfiles.handle,
        headline: freelancerProfiles.headline,
        region: freelancerProfiles.region,
        languages: freelancerProfiles.languages,
        badges: freelancerProfiles.badges,
        stats: freelancerProfiles.stats,
      },
      owner: {
        id: users.id,
        displayName: users.displayName,
        avatarPath: users.avatarPath,
      },
    })
    .from(services)
    .innerJoin(
      freelancerProfiles,
      eq(freelancerProfiles.userId, services.freelancerId),
    )
    .innerJoin(users, eq(users.id, services.freelancerId))
    .where(
      and(
        eq(services.slug, slug),
        eq(services.status, "published"),
        eq(freelancerProfiles.published, true),
        eq(users.status, "active"),
      ),
    );
  if (!row) return null;
  const publicReviews = await db
    .select({ id: reviews.id, text: reviews.text, overall: reviews.overall })
    .from(reviews)
    .where(
      and(
        eq(reviews.revieweeId, row.owner.id),
        eq(reviews.status, "published"),
      ),
    )
    .limit(5);
  return { ...row, reviews: publicReviews, draft: draftFromRow(row.service) };
}
export async function requestServiceQuote(
  userId: string,
  serviceId: string,
  db: ServiceConnection = getDatabase(),
) {
  return db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    const [service] = await tx
      .select()
      .from(services)
      .where(eq(services.id, z.uuid().parse(serviceId)));
    if (
      !user ||
      user.status !== "active" ||
      !service ||
      service.status !== "published" ||
      service.freelancerId === userId
    )
      throw new DomainError("FORBIDDEN");
    if (await isBlockedBetween(userId, service.freelancerId, tx))
      throw new DomainError("BLOCKED");
    const [owner] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, service.freelancerId));
    if (owner?.status !== "active") throw new DomainError("FORBIDDEN");
    const [profile] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, service.freelancerId));
    if (!profile?.published) throw new DomainError("FORBIDDEN");
    return getOrCreatePairConversation(
      userId,
      service.freelancerId,
      { serviceId: service.id },
      tx,
    );
  });
}

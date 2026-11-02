import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  auditLogs,
  clientProfiles,
  freelancerProfiles,
  getDatabase,
  platformConfig,
  portfolioItems,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { clientProfileDraftSchema } from "@gigwura/shared/schemas/profiles";
import { assertTransition } from "@gigwura/shared/state/application";
import { notify } from "../notify/index";
import { currentAuthContext } from "../auth/context";
import { requireAdminScope } from "../auth/admin";
import { recomputeRanking } from "../search/index";
import {
  availabilitySchema,
  containsContactInfo,
  handleSchema,
  modesSchema,
  portfolioSchema,
  profileCompleteness,
  profilePatchSchema,
} from "./validation";
export { profileCompleteness } from "./validation";

type Connection = Database | Transaction;
async function owner(
  tx: Transaction,
  userId: string,
  mode?: "client" | "freelancer",
) {
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user) throw new DomainError("UNAUTHENTICATED");
  if (user.status !== "active") throw new DomainError("SUSPENDED");
  if (mode && !(mode === "client" ? user.isClient : user.isFreelancer))
    throw new DomainError("FORBIDDEN");
  return user;
}
const onboardingSchema = z.record(z.string(), z.string());
function onboarding(value: unknown) {
  return onboardingSchema.parse(value);
}
function handleConflict(error: unknown): never {
  const pg = error instanceof Error && error.cause ? error.cause : error;
  if (
    typeof pg === "object" &&
    pg !== null &&
    "code" in pg &&
    pg.code === "23505"
  )
    throw new DomainError("HANDLE_TAKEN");
  throw error;
}
async function assertProfilePublishable(
  tx: Transaction,
  user: Pick<typeof users.$inferSelect, "avatarPath">,
  profile: typeof freelancerProfiles.$inferSelect,
) {
  const items = await tx
    .select({ id: portfolioItems.id })
    .from(portfolioItems)
    .where(eq(portfolioItems.userId, profile.userId))
    .for("share");
  const completeness = profileCompleteness(
    { ...profile, avatarPath: user.avatarPath },
    items.length,
  );
  if (!completeness.complete)
    throw new DomainError("VALIDATION", {
      missing: completeness.missing.join(","),
    });
  if (containsContactInfo(`${profile.headline} ${profile.bio}`))
    throw new DomainError("VALIDATION");
}
/** Restore only a publication hidden by availability, never an unrelated moderation hold. */
async function applyAvailability(
  tx: Transaction,
  userId: string,
  value: {
    status: string;
    return_date?: string | undefined;
    message?: string | undefined;
  },
) {
  const [profile] = await tx
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, userId))
    .for("update");
  const [user] = await tx.select().from(users).where(eq(users.id, userId));
  if (!profile || !user) throw new DomainError("FORBIDDEN");
  const application = z
    .record(z.string(), z.unknown())
    .parse(profile.application ?? {});
  const eligible =
    profile.applicationStatus === "approved" &&
    user.status === "active" &&
    application.publication_hold !== true;
  const availabilityHidden = application.availability_hidden === true;
  const mayRestore = eligible && (profile.published || availabilityHidden);
  const published = mayRestore && value.status !== "away";
  if (published) await assertProfilePublishable(tx, user, profile);
  await tx
    .update(freelancerProfiles)
    .set({
      availability: value,
      published,
      application: {
        ...application,
        availability_hidden: value.status === "away" && mayRestore,
      },
    })
    .where(eq(freelancerProfiles.userId, userId));
}
export function createUserServices(
  db: Connection = getDatabase(),
  dependencies: { listApplicationAdmins?: () => Promise<string[]> } = {},
) {
  return {
    async chooseModes(userId: string, input: unknown) {
      const choice = modesSchema.parse(input);
      return db.transaction(async (tx) => {
        const user = await owner(tx, userId);
        const isClient = user.isClient || choice.client,
          isFreelancer = user.isFreelancer || choice.freelancer;
        const progress = onboarding(user.onboarding);
        if (choice.client) {
          // Draft profile fields remain null until the client supplies them.
          await tx.execute(
            sql`insert into public.client_profiles(user_id) values (${userId}::uuid) on conflict do nothing`,
          );
          progress.client ??= "started";
        }
        if (choice.freelancer) {
          await tx
            .insert(freelancerProfiles)
            .values({
              userId,
              handle: `draft-${userId.replaceAll("-", "").slice(0, 24)}`,
            })
            .onConflictDoNothing({ target: freelancerProfiles.userId });
          progress.freelancer ??= "started";
        }
        const activeMode = choice.client ? "client" : "freelancer";
        await tx
          .update(users)
          .set({ isClient, isFreelancer, activeMode, onboarding: progress })
          .where(eq(users.id, userId));
        return { activeMode, onboarding: progress };
      });
    },
    async switchMode(userId: string, mode: "client" | "freelancer") {
      return db.transaction(async (tx) => {
        await owner(tx, userId, mode);
        await tx
          .update(users)
          .set({ activeMode: mode })
          .where(eq(users.id, userId));
        return { redirect: "/dashboard", activeMode: mode };
      });
    },
    async addMode(userId: string, mode: "client" | "freelancer") {
      return this.chooseModes(userId, {
        client: mode === "client",
        freelancer: mode === "freelancer",
      });
    },
    async saveClientProfile(userId: string, input: unknown) {
      const values = clientProfileDraftSchema.parse(input);
      return db.transaction(async (tx) => {
        await owner(tx, userId, "client");
        await tx
          .insert(clientProfiles)
          .values({ userId, ...values })
          .onConflictDoUpdate({ target: clientProfiles.userId, set: values });
        return {
          ...values,
          whtNote:
            values.entityType !== null &&
            ["company", "ngo", "government"].includes(values.entityType),
        };
      });
    },
    async completeClientOnboarding(userId: string) {
      return db.transaction(async (tx) => {
        const user = await owner(tx, userId, "client");
        const [profile] = await tx
          .select()
          .from(clientProfiles)
          .where(eq(clientProfiles.userId, userId));
        const ctx = currentAuthContext(userId);
        const verified = { email: ctx.emailVerified, phone: ctx.phoneVerified };
        if (
          !profile?.name?.trim() ||
          !profile.entityType ||
          !profile.region ||
          !(verified?.email || verified?.phone)
        )
          throw new DomainError("VALIDATION");
        await tx
          .update(clientProfiles)
          .set({ verifiedPhone: verified.phone })
          .where(eq(clientProfiles.userId, userId));
        await tx
          .update(users)
          .set({
            onboarding: { ...onboarding(user.onboarding), client: "done" },
          })
          .where(eq(users.id, userId));
        return {
          whtNote: ["company", "ngo", "government"].includes(
            profile.entityType,
          ),
        };
      });
    },
    async reserveHandle(userId: string, value: unknown) {
      const handle = handleSchema.parse(value);
      try {
        return await db.transaction(async (tx) => {
          await owner(tx, userId, "freelancer");
          const [profile] = await tx
            .select()
            .from(freelancerProfiles)
            .where(eq(freelancerProfiles.userId, userId))
            .for("update");
          if (
            !profile ||
            !["draft", "changes_requested"].includes(profile.applicationStatus)
          )
            throw new DomainError("FORBIDDEN");
          await tx
            .update(freelancerProfiles)
            .set({ handle })
            .where(eq(freelancerProfiles.userId, userId));
          return { handle };
        });
      } catch (error) {
        handleConflict(error);
      }
    },
    async saveFreelancerProfile(userId: string, input: unknown) {
      const values = profilePatchSchema.parse(input);
      if (values.handle) values.handle = handleSchema.parse(values.handle);
      if (values.languages && !values.languages.length)
        throw new DomainError("VALIDATION");
      try {
        return await db.transaction(async (tx) => {
          const user = await owner(tx, userId, "freelancer");
          const [profile] = await tx
            .select()
            .from(freelancerProfiles)
            .where(eq(freelancerProfiles.userId, userId))
            .for("update");
          if (!profile) throw new DomainError("FORBIDDEN");
          if (
            values.handle &&
            values.handle !== profile.handle &&
            !["draft", "changes_requested"].includes(profile.applicationStatus)
          )
            throw new DomainError("FORBIDDEN");
          const { availability, ...rest } = values;
          await tx
            .update(freelancerProfiles)
            .set({
              ...rest,
              ...(availability
                ? {
                    availability: {
                      status: availability.status,
                      return_date: availability.returnDate,
                      message: availability.message,
                    },
                  }
                : {}),
            })
            .where(eq(freelancerProfiles.userId, userId));
          const [updated] = await tx
            .select()
            .from(freelancerProfiles)
            .where(eq(freelancerProfiles.userId, userId));
          if (
            updated &&
            ["submitted", "approved"].includes(updated.applicationStatus)
          )
            await assertProfilePublishable(tx, user, updated);
          if (availability)
            await applyAvailability(tx, userId, {
              status: availability.status,
              return_date: availability.returnDate,
              message: availability.message,
            });
          await refreshProfileSnapshots(tx, userId);
          return { saved: true };
        });
      } catch (error) {
        handleConflict(error);
      }
    },
    async savePortfolioItem(userId: string, input: unknown) {
      const item = portfolioSchema.parse(input);
      for (const media of item.media)
        for (const path of [media.path, media.thumb_path])
          if (path && !path.startsWith(`${userId}/`))
            throw new DomainError("FORBIDDEN");
      return db.transaction(async (tx) => {
        await owner(tx, userId, "freelancer");
        const { id, ...values } = item;
        if (id) {
          const rows = await tx
            .update(portfolioItems)
            .set(values)
            .where(
              and(eq(portfolioItems.id, id), eq(portfolioItems.userId, userId)),
            )
            .returning({ id: portfolioItems.id });
          if (!rows.length) throw new DomainError("FORBIDDEN");
          return rows[0]!;
        }
        const [row] = await tx
          .insert(portfolioItems)
          .values({ ...values, userId })
          .returning({ id: portfolioItems.id });
        return row!;
      });
    },
    async deletePortfolioItem(userId: string, id: string) {
      return db.transaction(async (tx) => {
        await owner(tx, userId, "freelancer");
        const rows = await tx
          .delete(portfolioItems)
          .where(
            and(eq(portfolioItems.id, id), eq(portfolioItems.userId, userId)),
          )
          .returning({ id: portfolioItems.id });
        if (!rows.length) throw new DomainError("FORBIDDEN");
      });
    },
    async reorderPortfolio(userId: string, ids: string[]) {
      if (new Set(ids).size !== ids.length || ids.length > 12)
        throw new DomainError("VALIDATION");
      return db.transaction(async (tx) => {
        await owner(tx, userId, "freelancer");
        const items = await tx
          .select({ id: portfolioItems.id })
          .from(portfolioItems)
          .where(eq(portfolioItems.userId, userId));
        if (
          items.length !== ids.length ||
          items.some((i) => !ids.includes(i.id))
        )
          throw new DomainError("FORBIDDEN");
        for (const [sortOrder, id] of ids.entries())
          await tx
            .update(portfolioItems)
            .set({ sortOrder })
            .where(eq(portfolioItems.id, id));
      });
    },
    async submitApplication(userId: string) {
      return db.transaction(async (tx) => {
        const user = await owner(tx, userId, "freelancer");
        const [profile] = await tx
          .select()
          .from(freelancerProfiles)
          .where(eq(freelancerProfiles.userId, userId))
          .for("update");
        if (!profile) throw new DomainError("FORBIDDEN");
        assertTransition(profile.applicationStatus, "submitted");
        await assertProfilePublishable(tx, user, profile);
        const [config] = await tx
          .select({ flags: platformConfig.flags })
          .from(platformConfig)
          .where(eq(platformConfig.id, 1));
        const flags = z
          .object({ kyc_required_for_approval: z.boolean() })
          .parse(config?.flags);
        if (
          flags.kyc_required_for_approval &&
          !["pending", "verified", "manual_review"].includes(profile.kycStatus)
        )
          throw new DomainError("VALIDATION", { missing: "kyc" });
        await tx
          .update(freelancerProfiles)
          .set({
            applicationStatus: "submitted",
            application: {
              submitted_at: new Date().toISOString(),
              publication_hold:
                z
                  .record(z.string(), z.unknown())
                  .parse(profile.application ?? {}).publication_hold === true,
            },
          })
          .where(eq(freelancerProfiles.userId, userId));
        if (!dependencies.listApplicationAdmins)
          throw new Error("Application admin directory is not configured");
        const admins = await dependencies.listApplicationAdmins();
        for (const adminId of admins)
          await notify(
            tx,
            adminId,
            "account_status",
            { state: "application_submitted", userId },
            { email: false },
          );
        return { status: "submitted" as const };
      });
    },
    async decideApplication(
      adminId: string,
      userId: string,
      input: {
        decision: "approved" | "changes_requested" | "rejected";
        reasons: string[];
        note?: string;
        overrideReason?: string;
      },
    ) {
      const decision = z
        .strictObject({
          decision: z.enum(["approved", "changes_requested", "rejected"]),
          reasons: z.array(z.string().min(1).max(80)).max(20),
          note: z.string().max(2000).optional(),
          overrideReason: z.string().trim().min(10).max(500).optional(),
        })
        .parse(input);
      return db.transaction(async (tx) => {
        const scopes = await requireAdminScope(adminId, "moderation", tx);
        const user = await owner(tx, userId, "freelancer");
        const [profile] = await tx
          .select()
          .from(freelancerProfiles)
          .where(eq(freelancerProfiles.userId, userId))
          .for("update");
        if (!profile) throw new DomainError("FORBIDDEN");
        assertTransition(profile.applicationStatus, decision.decision);
        if (decision.decision !== "approved" && !decision.reasons.length)
          throw new DomainError("VALIDATION");
        if (
          decision.decision === "approved" &&
          profile.kycStatus !== "verified" &&
          !decision.overrideReason
        )
          throw new DomainError("VALIDATION");
        if (
          decision.decision === "approved" &&
          profile.kycStatus !== "verified" &&
          !scopes.includes("super")
        )
          throw new DomainError("FORBIDDEN");
        if (decision.decision === "approved")
          await assertProfilePublishable(tx, user, profile);
        const at = new Date().toISOString();
        const availability = z
          .object({ status: z.string() })
          .parse(profile.availability);
        const previousApplication = z
          .record(z.string(), z.unknown())
          .parse(profile.application ?? {});
        const mayPublish =
          decision.decision === "approved" &&
          previousApplication.publication_hold !== true;
        const badges = z
          .array(z.object({ type: z.string() }).passthrough())
          .parse(profile.badges);
        if (
          decision.decision === "approved" &&
          profile.kycStatus === "verified" &&
          !badges.some((b) => b.type === "verified_id")
        )
          badges.push({ type: "verified_id", granted_at: at });
        await tx
          .update(freelancerProfiles)
          .set({
            applicationStatus: decision.decision,
            published: mayPublish && availability.status !== "away",
            badges,
            application: {
              ...previousApplication,
              submitted_at: z
                .object({ submitted_at: z.string().optional() })
                .parse(profile.application).submitted_at,
              decided_at: at,
              decided_by: adminId,
              reasons: decision.reasons,
              note: decision.note,
              availability_hidden: mayPublish && availability.status === "away",
            },
          })
          .where(eq(freelancerProfiles.userId, userId));
        if (decision.decision === "approved")
          await tx
            .update(users)
            .set({
              onboarding: {
                ...onboarding(user.onboarding),
                freelancer: "done",
              },
            })
            .where(eq(users.id, userId));
        await tx.insert(auditLogs).values({
          actorId: adminId,
          scopes,
          action: `application.${decision.decision}`,
          targetTable: "freelancer_profiles",
          targetId: userId,
          before: { status: profile.applicationStatus },
          after: { status: decision.decision },
          reason:
            decision.overrideReason ?? decision.reasons.join(",") ?? "approved",
        });
        await notify(
          tx,
          userId,
          "application_decided",
          { state: decision.decision },
          { email: true },
        );
        await refreshProfileSnapshots(tx, userId);
        return { status: decision.decision };
      });
    },
    async setAvailability(userId: string, input: unknown) {
      const value = availabilitySchema.parse(input);
      return db.transaction(async (tx) => {
        await owner(tx, userId, "freelancer");
        await applyAvailability(tx, userId, {
          status: value.status,
          return_date: value.returnDate,
          message: value.message,
        });
        await refreshProfileSnapshots(tx, userId);
      });
    },
  };
}
/** Trusted moderation integration: authenticate the operator before calling this helper. */
export async function setProfilePublication(
  tx: Transaction,
  userId: string,
  publish: boolean,
) {
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  const [profile] = await tx
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, userId))
    .for("update");
  if (!profile || !user) throw new DomainError("FORBIDDEN");
  const application = z
    .record(z.string(), z.unknown())
    .parse(profile.application ?? {});
  const away =
    z.object({ status: z.string() }).parse(profile.availability).status ===
    "away";
  if (publish) {
    if (user.status !== "active" || profile.applicationStatus !== "approved")
      throw new DomainError("FORBIDDEN");
    await assertProfilePublishable(tx, user, profile);
  }
  await tx
    .update(freelancerProfiles)
    .set({
      published: publish && !away,
      application: {
        ...application,
        publication_hold: !publish,
        availability_hidden: publish && away,
      },
    })
    .where(eq(freelancerProfiles.userId, userId));
  await refreshProfileSnapshots(tx, userId);
}
/** Keeps public service identity, availability and ranking fields current. */
export async function refreshProfileSnapshots(tx: Transaction, userId: string) {
  await recomputeRanking(userId, tx);
  await tx.execute(
    sql`update public.services s set freelancer_snapshot=jsonb_build_object('handle',f.handle,'display_name',u.display_name,'avatar_path',u.avatar_path,'badges',f.badges,'availability',f.availability,'region',f.region,'languages',f.languages,'rating',coalesce(f.stats->'rating_avg',f.stats->'rating','0'::jsonb),'rating_count',coalesce(f.stats->'rating_count','0'::jsonb),'response_time_mins',f.stats->'response_time_mins') from public.freelancer_profiles f join public.users u on u.id=f.user_id where s.freelancer_id=f.user_id and f.user_id=${userId}::uuid`,
  );
}
export async function resetExpiredAvailability(
  tx: Transaction,
  now = new Date(),
) {
  const day = now.toISOString().slice(0, 10);
  const rows = await tx
    .select({ id: freelancerProfiles.userId })
    .from(freelancerProfiles)
    .where(
      sql`${freelancerProfiles.availability}->>'status'='away' and ${freelancerProfiles.availability}->>'return_date' <= ${day}`,
    )
    .for("update", { skipLocked: true });
  for (const row of rows) {
    await applyAvailability(tx, row.id, { status: "available" });
    await refreshProfileSnapshots(tx, row.id);
    await notify(tx, row.id, "account_status", {
      state: "availability_restored",
    });
  }
  return rows.length;
}
export async function isSuspended(userId: string) {
  const [row] = await getDatabase()
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  return !row || row.status !== "active";
}
export async function getPostAuthRedirect(
  userId: string,
  db: Connection = getDatabase(),
) {
  const [row] = await db
    .select({
      onboarding: users.onboarding,
      activeMode: users.activeMode,
      status: users.status,
    })
    .from(users)
    .where(eq(users.id, userId));
  if (row?.status === "suspended") return "/account/suspended";
  return row && onboarding(row.onboarding)[row.activeMode] === "done"
    ? "/dashboard"
    : "/onboarding";
}
export const submitApplication = (userId: string) =>
  createUserServices().submitApplication(userId);
export const resubmitApplication = submitApplication;
export const decideApplication = (
  ...args: Parameters<
    ReturnType<typeof createUserServices>["decideApplication"]
  >
) => createUserServices().decideApplication(...args);

export { getPublicProfile } from "./publicProfile";
export type { PublicProfile } from "./publicProfile";

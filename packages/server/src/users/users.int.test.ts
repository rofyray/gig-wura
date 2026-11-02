import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  clientProfiles,
  freelancerProfiles,
  type Transaction,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { withAuthContext, type AuthContext } from "../auth/context";
import { requireAdminScope } from "../auth/admin";
import { issueStepUpToken, requireStepUp } from "../auth/stepUp";
import {
  createUserServices,
  resetExpiredAvailability,
  setProfilePublication,
  getPostAuthRedirect,
} from "./index";
import { getPublicProfile } from "./publicProfile";
const url = process.env.DATABASE_URL;
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
  throw new Error("Local auth tests only");
const connection = createDatabase(url);
const clients = localClients();
const ids: string[] = [];
let uid: string, adminId: string;
const rollback = new Error("Test rollback");
async function rolledBack(fn: (tx: Transaction) => Promise<void>) {
  try {
    await connection.db.transaction(async (tx) => {
      await tx.execute(sql`set local role service_role`);
      await fn(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
function ctx(id: string, admin = false): AuthContext {
  return {
    userId: id,
    sessionId: randomUUID(),
    amr: [],
    emailVerified: true,
    phoneVerified: false,
    appMetadata: admin ? { role: "admin", admin_scopes: ["moderation"] } : {},
  };
}
beforeAll(async () => {
  const user = await clients.actor();
  uid = user.id;
  ids.push(uid);
  const admin = await clients.actor("admin");
  adminId = admin.id;
  ids.push(adminId);
  await user.client.auth.signOut();
  await admin.client.auth.signOut();
});
afterAll(async () => {
  for (const id of ids) await clients.admin.auth.admin.deleteUser(id);
  await connection.close();
});
const valid = {
  handle: "efua-test",
  headline: "Bookkeeping for small firms",
  bio: "I help small businesses keep accurate books, reconcile their bank records and prepare clear monthly reports.",
  categoryIds: ["accounting-finance"],
  skills: ["Bookkeeping", "Excel", "Reporting"],
  tools: ["Excel"],
  languages: [{ code: "en", level: "fluent" }],
};
it("requires completion of the active mode before the post-auth dashboard redirect", () =>
  rolledBack(async (tx) => {
    expect(await getPostAuthRedirect(uid, tx)).toBe("/onboarding");
    await tx
      .update(users)
      .set({
        activeMode: "client",
        onboarding: { client: "started", freelancer: "done" },
      })
      .where(eq(users.id, uid));
    expect(await getPostAuthRedirect(uid, tx)).toBe("/onboarding");
    await tx
      .update(users)
      .set({ onboarding: { client: "done", freelancer: "started" } })
      .where(eq(users.id, uid));
    expect(await getPostAuthRedirect(uid, tx)).toBe("/dashboard");
    await tx
      .update(users)
      .set({ activeMode: "freelancer" })
      .where(eq(users.id, uid));
    expect(await getPostAuthRedirect(uid, tx)).toBe("/onboarding");
  }));
it("routes suspended sign-ins to the appeal screen regardless of onboarding", () =>
  rolledBack(async (tx) => {
    await tx
      .update(users)
      .set({
        status: "suspended",
        onboarding: { client: "done", freelancer: "done" },
      })
      .where(eq(users.id, uid));
    expect(await getPostAuthRedirect(uid, tx)).toBe("/account/suspended");
  }));
async function complete(tx: Transaction) {
  const service = createUserServices(tx, {
    listApplicationAdmins: () => Promise.resolve([adminId]),
  });
  await service.chooseModes(uid, { client: true, freelancer: true });
  await service.reserveHandle(uid, `efua-${uid.slice(0, 8)}`);
  await service.saveFreelancerProfile(uid, {
    ...valid,
    handle: `efua-${uid.slice(0, 8)}`,
  });
  await tx
    .update(users)
    .set({ avatarPath: `${uid}/avatar.webp` })
    .where(eq(users.id, uid));
  await tx
    .update(freelancerProfiles)
    .set({ kycStatus: "verified" })
    .where(eq(freelancerProfiles.userId, uid));
  await service.savePortfolioItem(uid, {
    title: "Sample books",
    media: [],
    link: "https://example.test/work",
  });
  return service;
}
describe("runtime-role user services", () => {
  it("creates both empty profiles, preserves progress and refuses mode escalation", () =>
    rolledBack(async (tx) => {
      const service = createUserServices(tx);
      await expect(service.switchMode(uid, "freelancer")).rejects.toMatchObject(
        { code: "FORBIDDEN" },
      );
      await service.chooseModes(uid, { client: true, freelancer: true });
      const [client] = await tx
        .select()
        .from(clientProfiles)
        .where(eq(clientProfiles.userId, uid));
      expect(client).toMatchObject({ entityType: null, region: null });
      expect(await service.switchMode(uid, "freelancer")).toMatchObject({
        activeMode: "freelancer",
      });
      await tx
        .update(users)
        .set({ onboarding: { client: "done", freelancer: "started" } })
        .where(eq(users.id, uid));
      await service.chooseModes(uid, { client: true, freelancer: false });
      expect(
        (await tx.select().from(users).where(eq(users.id, uid)))[0]?.onboarding,
      ).toEqual({ client: "done", freelancer: "started" });
    }));
  it("completes client onboarding only from required fields and verified Auth contact", () =>
    rolledBack(async (tx) => {
      const service = createUserServices(tx);
      await service.chooseModes(uid, { client: true, freelancer: false });
      await withAuthContext(ctx(uid), async () => {
        await expect(
          service.completeClientOnboarding(uid),
        ).rejects.toMatchObject({ code: "VALIDATION" });
        await service.saveClientProfile(uid, {
          name: "Efua",
          entityType: "company",
          region: "greater-accra",
          links: [],
        });
        expect(await service.completeClientOnboarding(uid)).toEqual({
          whtNote: true,
        });
      });
      expect(
        (await tx.select().from(users).where(eq(users.id, uid)))[0]?.onboarding,
      ).toEqual({ client: "done" });
    }));
  it("rejects invalid profile patches, foreign evidence and immutable handles", () =>
    rolledBack(async (tx) => {
      const service = await complete(tx);
      await expect(
        service.saveFreelancerProfile(uid, { published: true }),
      ).rejects.toThrow();
      await expect(
        service.savePortfolioItem(uid, {
          title: "Foreign",
          media: [{ kind: "image", path: `${adminId}/photo.webp` }],
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await tx
        .update(freelancerProfiles)
        .set({ applicationStatus: "submitted" })
        .where(eq(freelancerProfiles.userId, uid));
      await expect(
        service.reserveHandle(uid, "new-handle"),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }));
  it("submits, requests changes, resubmits and approves with audit and publication atomically", () =>
    rolledBack(async (tx) => {
      const service = await complete(tx);
      await service.submitApplication(uid);
      await expect(service.submitApplication(uid)).rejects.toMatchObject({
        code: "ILLEGAL_TRANSITION",
      });
      await withAuthContext(ctx(adminId, true), async () => {
        await expect(
          service.decideApplication(adminId, uid, {
            decision: "changes_requested",
            reasons: [],
          }),
        ).rejects.toMatchObject({ code: "VALIDATION" });
        await service.decideApplication(adminId, uid, {
          decision: "changes_requested",
          reasons: ["bio"],
        });
      });
      await service.submitApplication(uid);
      await withAuthContext(ctx(adminId, true), () =>
        service.decideApplication(adminId, uid, {
          decision: "approved",
          reasons: [],
        }),
      );
      const [profile] = await tx
        .select()
        .from(freelancerProfiles)
        .where(eq(freelancerProfiles.userId, uid));
      expect(profile).toMatchObject({
        applicationStatus: "approved",
        published: true,
      });
      expect(profile?.badges).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "verified_id" }),
        ]),
      );
      const logs = await tx.execute(
        sql`select 1 from public.audit_logs where target_id=${uid}`,
      );
      expect(logs).toHaveLength(2);
      const publicProfile = await getPublicProfile(profile!.handle, tx);
      expect(publicProfile?.handle).toBe(profile!.handle);
      for (const key of [
        "application",
        "kyc_status",
        "stats",
        "email",
        "phone_e164",
        "ranking_score",
      ])
        expect(publicProfile).not.toHaveProperty(key);
    }));
  it("denies forged admin status and incomplete/contact-bearing applications", () =>
    rolledBack(async (tx) => {
      const service = await complete(tx);
      await withAuthContext(ctx(uid), () =>
        expect(requireAdminScope(uid, "moderation", tx)).rejects.toMatchObject({
          code: "FORBIDDEN",
        }),
      );
      await service.saveFreelancerProfile(uid, {
        bio: valid.bio + " Email efua@example.com",
      });
      await expect(service.submitApplication(uid)).rejects.toMatchObject({
        code: "VALIDATION",
      });
    }));
  it("refreshes availability snapshots and resets expired away dates", () =>
    rolledBack(async (tx) => {
      const service = await complete(tx);
      const serviceId = randomUUID();
      await tx.execute(
        sql`update public.freelancer_profiles set stats='{"rating_avg":4.8,"rating_count":12,"response_time_mins":45}'::jsonb where user_id=${uid}::uuid`,
      );
      await tx.execute(
        sql`insert into public.services(id,freelancer_id,status,title,category_id,subcategory_id,gallery,tiers) values(${serviceId}::uuid,${uid}::uuid,'published','Public bookkeeping service','accounting-finance','bookkeeping','[{"path":"fixture/media.webp"}]','[{"key":"basic","name":"Basic","summary":"A scoped package","price_pesewas":5000,"delivery_days":7,"revisions":1,"features":["A report"]}]')`,
      );
      await service.setAvailability(uid, {
        status: "away",
        returnDate: "2026-01-01",
        message: "Back soon",
      });
      expect(
        await resetExpiredAvailability(tx, new Date("2026-11-02")),
      ).toBeGreaterThanOrEqual(1);
      expect(
        (
          await tx
            .select()
            .from(freelancerProfiles)
            .where(eq(freelancerProfiles.userId, uid))
        )[0]?.availability,
      ).toEqual({ status: "available" });
      const [listing] = await tx.execute<{
        freelancer_snapshot: Record<string, unknown>;
      }>(
        sql`select freelancer_snapshot from public.services where id=${serviceId}::uuid`,
      );
      expect(listing?.freelancer_snapshot).toMatchObject({
        availability: { status: "available" },
        languages: valid.languages,
        rating: 4.8,
        rating_count: 12,
        response_time_mins: 45,
      });
    }));
  it("binds step-up to the current user, session and purpose and consumes once", () =>
    rolledBack(async (tx) => {
      const recent = {
        ...ctx(uid),
        amr: [{ method: "otp", timestamp: Math.floor(Date.now() / 1000) }],
      };
      const token = await withAuthContext(recent, () =>
        issueStepUpToken(uid, "withdrawal", tx),
      );
      await withAuthContext(
        { ...recent, amr: [], stepUpToken: token },
        async () => {
          await expect(
            requireStepUp(uid, "payout_method", tx),
          ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
          await requireStepUp(uid, "withdrawal", tx);
          await expect(
            requireStepUp(uid, "withdrawal", tx),
          ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
        },
      );
      const other = await withAuthContext(recent, () =>
        issueStepUpToken(uid, "withdrawal", tx),
      );
      await withAuthContext(
        { ...recent, sessionId: randomUUID(), amr: [], stepUpToken: other },
        () =>
          expect(requireStepUp(uid, "withdrawal", tx)).rejects.toMatchObject({
            code: "STEP_UP_REQUIRED",
          }),
      );
    }));
});

it("restores availability-hidden approval through all return paths without overriding moderation", () =>
  rolledBack(async (tx) => {
    const service = await complete(tx);
    await service.setAvailability(uid, {
      status: "away",
      returnDate: "2026-01-01",
    });
    await service.submitApplication(uid);
    await withAuthContext(ctx(adminId, true), () =>
      service.decideApplication(adminId, uid, {
        decision: "approved",
        reasons: [],
      }),
    );
    expect(await getPublicProfile(`efua-${uid.slice(0, 8)}`, tx)).toBeNull();
    await service.setAvailability(uid, { status: "available" });
    expect(
      await getPublicProfile(`efua-${uid.slice(0, 8)}`, tx),
    ).not.toBeNull();
    await service.setAvailability(uid, {
      status: "away",
      returnDate: "2026-01-01",
    });
    await resetExpiredAvailability(tx, new Date("2026-11-02"));
    expect(
      await getPublicProfile(`efua-${uid.slice(0, 8)}`, tx),
    ).not.toBeNull();
    await service.saveFreelancerProfile(uid, {
      availability: { status: "away" },
    });
    expect(await getPublicProfile(`efua-${uid.slice(0, 8)}`, tx)).toBeNull();
    await service.saveFreelancerProfile(uid, {
      availability: { status: "limited" },
    });
    expect(
      await getPublicProfile(`efua-${uid.slice(0, 8)}`, tx),
    ).not.toBeNull();
    // A separate unpublication is not an availability transition and must persist.
    await tx
      .update(freelancerProfiles)
      .set({ published: false })
      .where(eq(freelancerProfiles.userId, uid));
    await service.setAvailability(uid, {
      status: "away",
      returnDate: "2026-01-01",
    });
    await resetExpiredAvailability(tx, new Date("2026-11-02"));
    expect(await getPublicProfile(`efua-${uid.slice(0, 8)}`, tx)).toBeNull();
    await setProfilePublication(tx, uid, true);
    await service.setAvailability(uid, {
      status: "away",
      returnDate: "2026-01-01",
    });
    await setProfilePublication(tx, uid, false);
    await resetExpiredAvailability(tx, new Date("2026-11-02"));
    expect(await getPublicProfile(`efua-${uid.slice(0, 8)}`, tx)).toBeNull();
    // Explicit moderation holds and inactive accounts always prevent restoration.
    await tx.execute(
      sql`update public.freelancer_profiles set application=application||'{"availability_hidden":true,"publication_hold":true}'::jsonb where user_id=${uid}::uuid`,
    );
    await service.setAvailability(uid, { status: "available" });
    expect(await getPublicProfile(`efua-${uid.slice(0, 8)}`, tx)).toBeNull();
    await tx.execute(
      sql`update public.freelancer_profiles set availability='{"status":"away","return_date":"2026-01-01"}',application=application||'{"availability_hidden":true,"publication_hold":false}'::jsonb where user_id=${uid}::uuid`,
    );
    await tx
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, uid));
    await resetExpiredAvailability(tx, new Date("2026-11-02"));
    expect(
      (
        await tx
          .select()
          .from(freelancerProfiles)
          .where(eq(freelancerProfiles.userId, uid))
      )[0]?.published,
    ).toBe(false);
  }));

it("rejects invalid submitted edits and rechecks current profile before approval", () =>
  rolledBack(async (tx) => {
    const service = await complete(tx);
    await service.submitApplication(uid);
    for (const bio of [
      "Incomplete",
      valid.bio + " Contact private@example.com",
    ]) {
      await expect(
        service.saveFreelancerProfile(uid, { bio }),
      ).rejects.toMatchObject({ code: "VALIDATION" });
      expect(
        (
          await tx
            .select()
            .from(freelancerProfiles)
            .where(eq(freelancerProfiles.userId, uid))
        )[0]?.bio,
      ).toBe(valid.bio);
      // Simulate a direct owner-column write outside the service; approval must still fail.
      await tx
        .update(freelancerProfiles)
        .set({ bio })
        .where(eq(freelancerProfiles.userId, uid));
      await withAuthContext(ctx(adminId, true), () =>
        expect(
          service.decideApplication(adminId, uid, {
            decision: "approved",
            reasons: [],
          }),
        ).rejects.toMatchObject({ code: "VALIDATION" }),
      );
      const [profile] = await tx
        .select()
        .from(freelancerProfiles)
        .where(eq(freelancerProfiles.userId, uid));
      expect(profile).toMatchObject({
        applicationStatus: "submitted",
        published: false,
      });
      await tx
        .update(freelancerProfiles)
        .set({ bio: valid.bio })
        .where(eq(freelancerProfiles.userId, uid));
    }
    await tx.execute(
      sql`delete from public.portfolio_items where user_id=${uid}::uuid`,
    );
    await withAuthContext(ctx(adminId, true), () =>
      expect(
        service.decideApplication(adminId, uid, {
          decision: "approved",
          reasons: [],
        }),
      ).rejects.toMatchObject({ code: "VALIDATION" }),
    );
    expect(
      await tx.execute(
        sql`select 1 from public.audit_logs where target_id=${uid}`,
      ),
    ).toHaveLength(0);
  }));

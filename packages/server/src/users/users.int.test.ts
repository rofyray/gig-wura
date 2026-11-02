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
import { createUserServices, resetExpiredAvailability } from "./index";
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

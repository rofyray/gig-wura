import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { sql, eq, and } from "drizzle-orm";
import {
  createDatabase,
  users,
  freelancerProfiles,
  credentials,
  kycVerifications,
  auditLogs,
  notifications,
  reports,
  type Transaction,
} from "@gigwura/db";
import { withAuthContext, type AuthContext } from "../auth/context";
import { rolledBack } from "../securepay/fixtures";
import { createAdminQueues, queueKinds, safeChecks } from "./queues";
import { createAdminOperations } from "./operations";
import { createAdminTrust } from "./trust";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local admin queue tests only");
const { db, close } = createDatabase(url);
afterAll(close);
function context(id: string, scopes: string[] = ["super"]): AuthContext {
  return {
    userId: id,
    sessionId: randomUUID(),
    amr: [],
    emailVerified: true,
    phoneVerified: false,
    appMetadata: scopes.length ? { role: "admin", admin_scopes: scopes } : {},
  };
}
async function fixture(tx: Transaction) {
  const adminId = randomUUID(),
    userId = randomUUID();
  for (const id of [adminId, userId])
    await tx.execute(
      sql`insert into auth.users(id,email) values(${id},${`${id}@example.test`})`,
    );
  await tx
    .update(users)
    .set({ isFreelancer: true, displayName: "Queue test freelancer" })
    .where(eq(users.id, userId));
  await tx.insert(freelancerProfiles).values({
    userId,
    handle: `adm-${userId.slice(0, 20)}`,
    applicationStatus: "submitted",
    application: { submitted_at: "2000-01-01T00:00:00Z" },
    kycStatus: "manual_review",
  });
  const [credential] = await tx
    .insert(credentials)
    .values({
      userId,
      body: "ACCA",
      memberNumber: "QUEUE-TEST",
      status: "submitted",
    })
    .returning();
  const [identity] = await tx
    .insert(kycVerifications)
    .values({
      userId,
      provider: "mock",
      status: "manual_review",
      attempt: 1,
      consentAt: new Date(),
      maskedIdNumber: "GHA-********-1",
      idNumberHash: randomUUID(),
      verifiedName: "Queue test freelancer",
      checks: {
        id_found: true,
        face_match: true,
        liveness_passed: true,
        name_match: "exact",
        private: "must not escape",
      },
    })
    .returning();
  return { adminId, userId, credential: credential!, identity: identity! };
}
it("executes every queue under service-role permissions and denies ordinary / wrong-scope reads", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx.execute(sql`set local role service_role`);
    await withAuthContext(context(f.adminId), async () => {
      for (const kind of queueKinds)
        expect(
          Array.isArray(await createAdminQueues(tx).list(f.adminId, kind, {})),
        ).toBe(true);
      const list = await createAdminQueues(tx).list(
        f.adminId,
        "applications",
        {},
      );
      expect(list.some((row) => row.id === f.userId)).toBe(true);
      const detail = await createAdminQueues(tx).application(
        f.adminId,
        f.userId,
      );
      expect(detail.identity?.checks).not.toHaveProperty("private");
      expect(JSON.stringify(detail)).not.toContain(f.identity.idNumberHash!);
    });
    await withAuthContext(context(f.adminId, ["moderation"]), async () => {
      expect(
        await createAdminQueues(tx).list(f.adminId, "reports", {}),
      ).toBeDefined();
    });
    await withAuthContext(context(f.adminId, []), () =>
      expect(
        createAdminQueues(tx).list(f.adminId, "applications", {}),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
    await withAuthContext(context(f.adminId, ["support"]), () =>
      expect(
        createAdminQueues(tx).verification(f.adminId, f.identity.id, "kyc"),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
  }));
it("verifies a credential through the domain service with immediate badge, notification and atomic audit", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx.execute(sql`set local role service_role`);
    await withAuthContext(context(f.adminId, ["moderation"]), () =>
      createAdminOperations(tx).reviewCredential(f.adminId, {
        id: f.credential.id,
        decision: {
          status: "verified",
          note: "Member register checked",
          expiresAt: new Date(Date.now() + 86400000),
        },
        reason: "Member register checked",
      }),
    );
    const [profile] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, f.userId));
    expect(JSON.stringify(profile!.badges)).toContain("acca");
    expect(
      await tx
        .select()
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.targetId, f.credential.id),
            eq(auditLogs.action, "admin.credential.review"),
          ),
        ),
    ).toHaveLength(1);
    expect(
      await tx
        .select()
        .from(notifications)
        .where(eq(notifications.userId, f.userId)),
    ).toHaveLength(1);
  }));
it("manual identity decisions require current moderation scope and publish only sanitized checks", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx.execute(sql`set local role service_role`);
    const input = {
      id: f.identity.id,
      decision: "verified",
      reason: "Identity checks confirmed manually",
    };
    await withAuthContext(context(f.adminId, ["finance"]), () =>
      expect(
        createAdminOperations(tx).resolveIdentity(f.adminId, input),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
    await withAuthContext(context(f.adminId, ["moderation"]), () =>
      createAdminOperations(tx).resolveIdentity(f.adminId, input),
    );
    const [profile] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, f.userId));
    expect(profile!.kycStatus).toBe("verified");
    expect(
      await tx
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, "admin.kyc.resolve")),
    ).toHaveLength(1);
  }));
it("strips unexpected provider check fields", () => {
  expect(
    safeChecks({ id_found: true, full_id: "private", image: "private" }),
  ).toEqual({ id_found: true });
});

it("shows only safe reported-profile fields and audits moderation access", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const [report] = await tx
      .insert(reports)
      .values({
        reporterId: f.adminId,
        targetType: "user",
        targetId: f.userId,
        reasonCode: "spam",
        details: "Repeated unsolicited contact",
      })
      .returning();
    await tx.execute(sql`set local role service_role`);
    await withAuthContext(context(f.adminId, ["moderation"]), async () => {
      const detail = await createAdminTrust(undefined, tx).report(f.adminId, {
        id: report!.id,
      });
      expect(detail.preview).toEqual({
        title: "Queue test freelancer",
        body: null,
      });
      expect(JSON.stringify(detail)).not.toContain("@example.test");
      expect(
        await tx
          .select()
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.targetId, report!.id),
              eq(auditLogs.action, "admin.report.view"),
            ),
          ),
      ).toHaveLength(1);
    });
    await withAuthContext(context(f.adminId, ["finance"]), () =>
      expect(
        createAdminTrust(undefined, tx).report(f.adminId, { id: report!.id }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
  }));

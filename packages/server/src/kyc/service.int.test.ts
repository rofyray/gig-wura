import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  freelancerProfiles,
  kycVerifications,
  notifications,
  webhookEvents,
  safetyEvents,
  scheduledTasks,
  auditLogs,
  credentials,
  type Transaction,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { createKycService } from "./service";
import { createCredentialService } from "./credentials";
import { createMockProvider, mockResult, signMockResult } from "./providers";
import { hashGhanaCard } from "./ghanaCard";
import { DomainError } from "@gigwura/shared/errors";
import type { KycProvider } from "./types";
const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local DB required");
const { db, close } = createDatabase(url),
  clients = localClients();
const actors: Awaited<ReturnType<typeof clients.actor>>[] = [];
const secret = "kyc-test-secret-".repeat(4),
  pepper = "kyc-test-pepper-".repeat(4);
const rollback = new Error("rollback KYC test");
let now = new Date();
const time = { now: () => new Date(now) };
beforeAll(async () => {
  for (let i = 0; i < 4; i++)
    actors.push(await clients.actor(i === 3 ? "admin" : "user"));
});
afterAll(async () => {
  for (const actor of actors) {
    await actor.client.auth.signOut();
    await clients.admin.auth.admin.deleteUser(actor.id);
  }
  await close();
});
async function inTest(run: (tx: Transaction) => Promise<void>) {
  now = new Date();
  try {
    await db.transaction(async (tx) => {
      for (const [index, actor] of actors.entries()) {
        await tx
          .update(users)
          .set({
            displayName: "Amina Fatou Clearwater",
            isFreelancer: true,
            activeMode: "freelancer",
          })
          .where(eq(users.id, actor.id));
        await tx.insert(freelancerProfiles).values({
          userId: actor.id,
          handle: `kyc-${randomUUID().slice(0, 16)}`,
          applicationStatus: index === 0 ? "approved" : "draft",
        });
      }
      await tx.execute(sql`set local role service_role`);
      await run(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
const input = (digit = 0) => ({
  idNumber: `GHA-123456780-${digit}`,
  givenNames: "Amina Fatou",
  lastName: "Clearwater",
  consent: true as const,
});
function service(
  tx: Transaction,
  provider: KycProvider = createMockProvider(secret),
) {
  return createKycService({
    db: tx,
    provider,
    clock: time,
    hashPepper: pepper,
    appBaseUrl: "https://gigwura.example",
    requireModerator: (id) => {
      if (id !== actors[3]!.id) throw new DomainError("FORBIDDEN");
      return Promise.resolve(["moderation"]);
    },
  });
}
async function begin(
  tx: Transaction,
  digit = 0,
  actor = actors[0]!,
  driver = createMockProvider(secret),
) {
  const api = service(tx, driver),
    session = await api.startVerification(actor.id, input(digit));
  const result = mockResult({
    ...input(digit),
    verificationId: session.verificationId,
  });
  return { api, session, result, driver, actor };
}
it("starts only with consent and freelancer mode, stores only masked/hash identifiers", () =>
  inTest(async (tx) => {
    const api = service(tx);
    await expect(
      api.startVerification(actors[0]!.id, { ...input(), consent: false }),
    ).rejects.toThrow("VALIDATION");
    await tx
      .update(users)
      .set({ activeMode: "client" })
      .where(eq(users.id, actors[1]!.id));
    await expect(api.startVerification(actors[1]!.id, input())).rejects.toThrow(
      "FORBIDDEN",
    );
    const session = await api.startVerification(actors[0]!.id, input());
    const [row] = await tx
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, session.verificationId));
    expect(row).toMatchObject({
      status: "initiated",
      attempt: 1,
      maskedIdNumber: "GHA-*******80-0",
      idNumberHash: hashGhanaCard(input().idNumber, pepper),
    });
    expect(JSON.stringify(row)).not.toContain(input().idNumber);
    expect(
      (await api.getMyVerificationStatus(actors[0]!.id)).verification,
    ).not.toHaveProperty("idNumberHash");
  }));
it.each([0, 1, 2, 3, 4, 5, 6, 7])(
  "persists mock outcome %i and exact notification/badge state without full identity",
  (digit) =>
    inTest(async (tx) => {
      const { api, session, result, actor } = await begin(tx, digit);
      await api.markSubmitted(
        actor.id,
        session.verificationId,
        result.providerJobId,
      );
      const raw = Buffer.from(
        JSON.stringify({
          ...result,
          id_number: input(digit).idNumber,
          image_links: { selfie_image: "https://private.test/selfie.jpg" },
        }),
      );
      const headers = new Headers({
        "x-mock-signature": signMockResult(raw, secret),
      });
      expect(await api.processWebhook(headers, raw)).toEqual({
        duplicate: false,
      });
      expect(await api.processWebhook(headers, raw)).toEqual({
        duplicate: true,
      });
      const expected = [
        "verified",
        "failed",
        "failed",
        "failed",
        "manual_review",
        "failed",
        "pending",
        "manual_review",
      ][digit];
      const [profile] = await tx
        .select()
        .from(freelancerProfiles)
        .where(eq(freelancerProfiles.userId, actor.id));
      expect(profile?.kycStatus).toBe(expected);
      expect(JSON.stringify(profile?.badges).includes("verified_id")).toBe(
        digit === 0,
      );
      const notes = await tx
        .select()
        .from(notifications)
        .where(eq(notifications.userId, actor.id));
      expect(notes).toHaveLength(1);
      expect(notes[0]?.params).toMatchObject({ result: expected });
      const rows = await tx
        .select()
        .from(kycVerifications)
        .where(eq(kycVerifications.id, session.verificationId));
      const events = await tx
        .select()
        .from(webhookEvents)
        .where(
          sql`${webhookEvents.dedupeKey} like ${`smileid:${result.providerJobId}:%`}`,
        );
      const safety = await tx
        .select()
        .from(safetyEvents)
        .where(eq(safetyEvents.userId, actor.id));
      expect(JSON.stringify({ rows, events, notes, safety })).not.toMatch(
        /GHA-\d{9}-\d|private\.test|selfie_image|image_links/,
      );
      expect(safety.some((event) => event.type === "kyc_spoof_detected")).toBe(
        digit === 3,
      );
      if (digit === 5)
        expect(
          (await api.getMyVerificationStatus(actor.id)).attemptsRemaining,
        ).toBe(3);
    }),
);
it("denies forged submission ownership and preserves terminal status on late callbacks", () =>
  inTest(async (tx) => {
    const { api, session, result, actor } = await begin(tx);
    await expect(
      api.markSubmitted(
        actors[1]!.id,
        session.verificationId,
        result.providerJobId,
      ),
    ).rejects.toThrow("FORBIDDEN");
    await api.applyKycResult(result);
    expect(
      await api.markSubmitted(
        actor.id,
        session.verificationId,
        result.providerJobId,
      ),
    ).toEqual({ status: "verified" });
    expect(
      await api.applyKycResult({
        ...result,
        outcome: "block",
        reason: "spoof",
      }),
    ).toEqual({ status: "verified" });
  }));
it("commits manual review when a fourth failed-attempt session is blocked", () =>
  inTest(async (tx) => {
    const api = service(tx),
      actor = actors[0]!;
    for (let i = 0; i < 3; i++) {
      const session = await api.startVerification(actor.id, input(3));
      await api.applyKycResult(
        mockResult({ ...input(3), verificationId: session.verificationId }),
      );
      now = new Date(now.getTime() + 3_600_001);
    }
    await expect(api.startVerification(actor.id, input(3))).rejects.toThrow(
      "KYC_ATTEMPTS_EXCEEDED",
    );
    expect((await api.getMyVerificationStatus(actor.id)).status).toBe(
      "manual_review",
    );
  }));
it("does not count unusable-image failures but enforces three sessions per hour", () =>
  inTest(async (tx) => {
    const api = service(tx),
      actor = actors[0]!;
    for (let i = 0; i < 3; i++) {
      const session = await api.startVerification(actor.id, input(5));
      await api.applyKycResult(
        mockResult({ ...input(5), verificationId: session.verificationId }),
      );
    }
    expect(
      (await api.getMyVerificationStatus(actor.id)).attemptsRemaining,
    ).toBe(3);
    await expect(api.startVerification(actor.id, input(5))).rejects.toThrow(
      "RATE_LIMITED",
    );
  }));
it("routes a duplicate ID to manual review and does not grant its badge", () =>
  inTest(async (tx) => {
    const first = await begin(tx);
    await first.api.applyKycResult(first.result);
    const second = await begin(tx, 0, actors[1]);
    expect(await second.api.applyKycResult(second.result)).toEqual({
      status: "manual_review",
    });
    expect(await second.api.hasBadge(actors[1]!.id, "verified_id")).toBe(false);
    const [event] = await tx
      .select()
      .from(safetyEvents)
      .where(
        and(
          eq(safetyEvents.userId, actors[1]!.id),
          eq(safetyEvents.type, "duplicate_id"),
        ),
      );
    expect(event).toBeDefined();
  }));
it("polls late results and moves an unresolved 24-hour check to manual review", () =>
  inTest(async (tx) => {
    const { api, session, result, actor } = await begin(tx);
    await api.markSubmitted(
      actor.id,
      session.verificationId,
      result.providerJobId,
    );
    const [task] = await tx
      .select()
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.refId, session.verificationId),
          eq(scheduledTasks.status, "pending"),
        ),
      );
    await api.retryPoll(task!, tx);
    expect((await api.getMyVerificationStatus(actor.id)).status).toBe(
      "verified",
    );
    const late = await begin(tx, 6, actors[1]);
    await late.api.markSubmitted(
      late.actor.id,
      late.session.verificationId,
      late.result.providerJobId,
    );
    const [pending] = await tx
      .select()
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.refId, late.session.verificationId),
          eq(scheduledTasks.status, "pending"),
        ),
      );
    await late.api.retryPoll(pending!, tx);
    expect(
      (
        await tx
          .select()
          .from(scheduledTasks)
          .where(
            and(
              eq(scheduledTasks.refId, late.session.verificationId),
              eq(scheduledTasks.status, "pending"),
            ),
          )
      ).length,
    ).toBe(2);
    now = new Date(now.getTime() + 86_400_001);
    await late.api.retryPoll(pending!, tx);
    expect((await late.api.getMyVerificationStatus(late.actor.id)).status).toBe(
      "manual_review",
    );
  }));
it("guards applications and payouts, denying absent and failed verification", () =>
  inTest(async (tx) => {
    const { api, session, result, actor } = await begin(tx);
    expect(await api.kycGuard(actor.id)).toBe(false);
    await expect(api.assertVerifiedForPayout(actor.id)).rejects.toThrow(
      "PAYOUT_ON_HOLD",
    );
    await api.markSubmitted(
      actor.id,
      session.verificationId,
      result.providerJobId,
    );
    expect(await api.kycGuard(actor.id)).toBe(true);
    await api.applyKycResult(result);
    await expect(
      api.assertVerifiedForPayout(actor.id),
    ).resolves.toBeUndefined();
  }));
it("requires moderator scope for safe review list and decisions, and records an audit", () =>
  inTest(async (tx) => {
    const { api, result, session, actor } = await begin(tx, 4);
    await api.applyKycResult(result);
    await expect(api.listManualReviews(actor.id)).rejects.toThrow("FORBIDDEN");
    await expect(
      api.resolveManualReview(
        actor.id,
        session.verificationId,
        "verified",
        "checked",
      ),
    ).rejects.toThrow("FORBIDDEN");
    const rows = await api.listManualReviews(actors[3]!.id);
    expect(rows[0]).not.toHaveProperty("idNumberHash");
    await api.resolveManualReview(
      actors[3]!.id,
      session.verificationId,
      "verified",
      "Authority evidence reviewed",
    );
    expect((await api.getMyVerificationStatus(actor.id)).status).toBe(
      "verified",
    );
    const [audit] = await tx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetId, session.verificationId));
    expect(audit?.actorId).toBe(actors[3]!.id);
  }));
it("professional credential review grants confirmed badges, expiry preserves other valid grants", () =>
  inTest(async (tx) => {
    const actor = actors[0]!,
      moderator = (id: string) => {
        if (id !== actors[3]!.id) throw new DomainError("FORBIDDEN");
        return Promise.resolve(["moderation"]);
      };
    const api = createCredentialService({
        db: tx,
        clock: time,
        requireModerator: moderator,
      }),
      kyc = service(tx);
    const credential = {
      body: "ICAG",
      memberNumber: "ICAG-1234",
      claimsPractisingLicence: true,
      evidencePath: `${actor.id}/certificate.pdf`,
    };
    await expect(
      api.submitCredential(actor.id, { ...credential, status: "verified" }),
    ).rejects.toThrow("VALIDATION");
    await expect(
      api.submitCredential(actor.id, {
        ...credential,
        evidencePath: `${actors[1]!.id}/certificate.pdf`,
      }),
    ).rejects.toThrow("FORBIDDEN");
    const first = await api.submitCredential(actor.id, credential),
      second = await api.submitCredential(actor.id, credential);
    await expect(
      api.reviewCredential(actor.id, first.id, {
        status: "verified",
        expiresAt: new Date(now.getTime() + 86400000),
        practisingConfirmed: true,
        note: "Register checked",
      }),
    ).rejects.toThrow("FORBIDDEN");
    for (const [index, row] of [first, second].entries())
      await api.reviewCredential(actors[3]!.id, row.id, {
        status: "verified",
        expiresAt: new Date(now.getTime() + (index + 1) * 86400000),
        practisingConfirmed: true,
        note: "Register checked",
      });
    expect(await kyc.hasBadge(actor.id, "icag_practising")).toBe(true);
    await expect(
      kyc.assertSubcategoryAllowed(actor.id, "statutory-audit"),
    ).resolves.toBeUndefined();
    const [warning] = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.dedupeKey, `expire_credentials:${first.id}:0`));
    await api.expireCredential(warning!, tx);
    await api.expireCredential(warning!, tx);
    expect(
      await tx
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.type, "credential_expiring"),
            sql`${notifications.params}->>'credentialId' = ${first.id}`,
          ),
        ),
    ).toHaveLength(1);
    now = new Date(now.getTime() + 86400001);
    const [expiry] = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.dedupeKey, `expire_credentials:${first.id}:1`));
    await api.expireCredential(expiry!, tx);
    expect(await kyc.hasBadge(actor.id, "icag_practising")).toBe(true);
    now = new Date(now.getTime() + 86400001);
    const [lastExpiry] = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.dedupeKey, `expire_credentials:${second.id}:1`));
    await api.expireCredential(lastExpiry!, tx);
    expect(await kyc.hasBadge(actor.id, "icag_practising")).toBe(false);
    await expect(
      kyc.assertSubcategoryAllowed(actor.id, "statutory-audit"),
    ).rejects.toThrow("SUBCATEGORY_RESTRICTED");
  }));
it("provider session failure preserves a safe retryable record and consumes no failed attempt", () =>
  inTest(async (tx) => {
    const driver: KycProvider = {
      ...createMockProvider(secret),
      createSession: () =>
        Promise.reject(
          new Error(
            "unsafe provider body https://private.test/photo GHA-123456789-0",
          ),
        ),
    };
    const api = service(tx, driver);
    await expect(api.startVerification(actors[0]!.id, input())).rejects.toThrow(
      "KYC_PROVIDER_UNAVAILABLE",
    );
    const status = await api.getMyVerificationStatus(actors[0]!.id);
    expect(status.status).toBe("failed");
    expect(status.attemptsRemaining).toBe(3);
    expect(
      JSON.stringify(
        await tx
          .select()
          .from(kycVerifications)
          .where(eq(kycVerifications.userId, actors[0]!.id)),
      ),
    ).not.toMatch(/private\.test|GHA-\d{9}-\d/);
  }));
it("rolls back webhook dedupe after processing fails so a valid retry can succeed", () =>
  inTest(async (tx) => {
    const { api, result, session } = await begin(tx);
    const invalid = { ...result, verificationRef: randomUUID() },
      raw = Buffer.from(JSON.stringify(invalid));
    await expect(
      api.processWebhook(
        new Headers({ "x-mock-signature": signMockResult(raw, secret) }),
        raw,
      ),
    ).rejects.toThrow("FORBIDDEN");
    expect(
      await tx
        .select()
        .from(webhookEvents)
        .where(
          sql`${webhookEvents.dedupeKey} like ${`smileid:${result.providerJobId}:%`}`,
        ),
    ).toHaveLength(0);
    const good = Buffer.from(JSON.stringify(result));
    await api.processWebhook(
      new Headers({ "x-mock-signature": signMockResult(good, secret) }),
      good,
    );
    const [row] = await tx
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, session.verificationId));
    expect(row?.status).toBe("verified");
  }));
it("serializes concurrent starts and duplicate verified-ID grants across database connections", async () => {
  const selected = actors.slice(0, 2),
    ids = selected.map((a) => a.id),
    verificationIds: string[] = [];
  for (const actor of selected) {
    await db
      .update(users)
      .set({
        displayName: "Amina Fatou Clearwater",
        isFreelancer: true,
        activeMode: "freelancer",
      })
      .where(eq(users.id, actor.id));
    await db
      .insert(freelancerProfiles)
      .values({ userId: actor.id, handle: `kyc-${randomUUID().slice(0, 16)}` });
  }
  const driver = createMockProvider(secret);
  const runtime = <T>(
    run: (api: ReturnType<typeof createKycService>) => Promise<T>,
  ) =>
    db.transaction(async (tx) => {
      await tx.execute(sql`set local role service_role`);
      return run(service(tx, driver));
    });
  try {
    const starts = await Promise.allSettled([
      runtime((api) => api.startVerification(ids[0]!, input())),
      runtime((api) => api.startVerification(ids[0]!, input())),
    ]);
    expect(starts.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const first = starts.find((x) => x.status === "fulfilled");
    if (!first || first.status !== "fulfilled") throw new Error("No session");
    const second = await runtime((api) =>
      api.startVerification(ids[1]!, input()),
    );
    verificationIds.push(first.value.verificationId, second.verificationId);
    const results = await Promise.all(
      verificationIds.map((verificationId) =>
        runtime((api) =>
          api.applyKycResult(mockResult({ ...input(), verificationId })),
        ),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([
      "manual_review",
      "verified",
    ]);
    expect(
      await db
        .select()
        .from(kycVerifications)
        .where(
          and(
            inArray(kycVerifications.userId, ids),
            eq(kycVerifications.status, "verified"),
          ),
        ),
    ).toHaveLength(1);
  } finally {
    await db.delete(notifications).where(inArray(notifications.userId, ids));
    await db.delete(safetyEvents).where(inArray(safetyEvents.userId, ids));
    if (verificationIds.length)
      await db
        .delete(scheduledTasks)
        .where(inArray(scheduledTasks.refId, verificationIds));
    await db
      .delete(kycVerifications)
      .where(inArray(kycVerifications.userId, ids));
    await db
      .delete(freelancerProfiles)
      .where(inArray(freelancerProfiles.userId, ids));
  }
});
it("records a bounded operational outage without provider payloads and deduplicates the hourly alert", () =>
  inTest(async (tx) => {
    const { recordProviderUnavailable } = await import("./incidents");
    const future = new Date("2040-01-01T00:00:00Z");
    await recordProviderUnavailable("wallet", tx, future);
    await recordProviderUnavailable("wallet", tx, future);
    const rows = await tx
      .select()
      .from(safetyEvents)
      .where(
        and(
          eq(safetyEvents.type, "provider_unavailable"),
          gte(safetyEvents.createdAt, future),
        ),
      );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.detail).toEqual({ provider: "smileid", reason: "wallet" });
  }));
it("makes abandoned capture retryable without charging a failed attempt and ignores late callbacks", () =>
  inTest(async (tx) => {
    const { api, session, result, actor } = await begin(tx);
    await expect(
      api.abandonVerification(actors[1]!.id, session.verificationId),
    ).rejects.toThrow("FORBIDDEN");
    expect(
      await api.abandonVerification(actor.id, session.verificationId),
    ).toEqual({ status: "expired" });
    const next = await api.startVerification(actor.id, input());
    expect(next.verificationId).not.toBe(session.verificationId);
    expect(await api.applyKycResult(result)).toEqual({ status: "expired" });
    expect((await api.getMyVerificationStatus(actor.id)).status).toBe(
      "initiated",
    );
    expect(
      (await api.getMyVerificationStatus(actor.id)).attemptsRemaining,
    ).toBe(3);
    await api.markSubmitted(
      actor.id,
      next.verificationId,
      `mock_${next.verificationId}`,
    );
    expect(
      await api.abandonVerification(actor.id, next.verificationId),
    ).toEqual({ status: "pending" });
  }));
it("durably expires an initiated capture at token TTL and rejects its late submission", () =>
  inTest(async (tx) => {
    const { api, session, actor, result } = await begin(tx);
    const [task] = await tx
      .select()
      .from(scheduledTasks)
      .where(
        eq(
          scheduledTasks.dedupeKey,
          `kyc_retry_poll:${session.verificationId}:0`,
        ),
      );
    expect(task?.runAt.getTime()).toBe(now.getTime() + 900000);
    now = new Date(now.getTime() + 900001);
    await api.retryPoll(task!, tx);
    expect(
      await api.markSubmitted(
        actor.id,
        session.verificationId,
        result.providerJobId,
      ),
    ).toEqual({ status: "expired" });
    expect(await api.applyKycResult(result)).toEqual({ status: "expired" });
    expect(
      (await api.getMyVerificationStatus(actor.id)).attemptsRemaining,
    ).toBe(3);
    expect(await api.startVerification(actor.id, input())).toHaveProperty(
      "token",
    );
  }));
it("recovers stale capture even before a late worker runs, including admin reset", () =>
  inTest(async (tx) => {
    const first = await begin(tx);
    now = new Date(now.getTime() + 25 * 3600000);
    const resumed = await first.api.startVerification(first.actor.id, input());
    const [old] = await tx
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, first.session.verificationId));
    expect(old?.status).toBe("expired");
    now = new Date(now.getTime() + 25 * 3600000);
    await first.api.resetAttempts(
      actors[3]!.id,
      first.actor.id,
      "Capture expired before submission",
    );
    const [second] = await tx
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, resumed.verificationId));
    expect(second?.status).toBe("expired");
    expect(
      await first.api.startVerification(first.actor.id, input()),
    ).toHaveProperty("token");
  }));
it("continues signed result, timeout and credential expiry for suspended users without restoring access", () =>
  inTest(async (tx) => {
    const first = await begin(tx),
      second = await begin(tx, 6, actors[1]);
    await first.api.markSubmitted(
      first.actor.id,
      first.session.verificationId,
      first.result.providerJobId,
    );
    await second.api.markSubmitted(
      second.actor.id,
      second.session.verificationId,
      second.result.providerJobId,
    );
    const credentialApi = createCredentialService({
      db: tx,
      clock: time,
      requireModerator: () => Promise.resolve(["moderation"]),
    });
    const credential = await credentialApi.submitCredential(first.actor.id, {
      body: "ICAG",
      memberNumber: "fixture-member",
      claimsPractisingLicence: true,
    });
    await credentialApi.reviewCredential(actors[3]!.id, credential.id, {
      status: "verified",
      expiresAt: new Date(now.getTime() + 60000),
      practisingConfirmed: true,
      note: "Local regression",
    });
    await tx
      .update(users)
      .set({ status: "suspended" })
      .where(inArray(users.id, [first.actor.id, second.actor.id]));
    await tx
      .update(freelancerProfiles)
      .set({ published: false })
      .where(
        inArray(freelancerProfiles.userId, [first.actor.id, second.actor.id]),
      );
    const raw = Buffer.from(JSON.stringify(first.result));
    await first.api.processWebhook(
      new Headers({ "x-mock-signature": signMockResult(raw, secret) }),
      raw,
    );
    expect(await first.api.hasBadge(first.actor.id, "verified_id")).toBe(false);
    await expect(
      first.api.assertVerifiedForPayout(first.actor.id),
    ).rejects.toThrow("PAYOUT_ON_HOLD");
    await expect(
      first.api.getMyVerificationStatus(first.actor.id),
    ).rejects.toThrow("SUSPENDED");
    now = new Date(now.getTime() + 25 * 3600000);
    const [poll] = await tx
      .select()
      .from(scheduledTasks)
      .where(
        eq(
          scheduledTasks.dedupeKey,
          `kyc_retry_poll:${second.session.verificationId}:1`,
        ),
      );
    const [expiry] = await tx
      .select()
      .from(scheduledTasks)
      .where(
        eq(scheduledTasks.dedupeKey, `expire_credentials:${credential.id}:1`),
      );
    await second.api.retryPoll(poll!, tx);
    await credentialApi.expireCredential(expiry!, tx);
    const [profile] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, first.actor.id));
    expect(profile?.published).toBe(false);
    expect(profile?.kycStatus).toBe("verified");
    const [pendingProfile] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, second.actor.id));
    expect(pendingProfile?.kycStatus).toBe("manual_review");
    expect(pendingProfile?.published).toBe(false);
    const [stored] = await tx
      .select()
      .from(credentials)
      .where(eq(credentials.id, credential.id));
    expect(stored?.status).toBe("expired");
    await tx
      .update(users)
      .set({ status: "active" })
      .where(eq(users.id, first.actor.id));
    expect(await first.api.hasBadge(first.actor.id, "icag_practising")).toBe(
      false,
    );
  }));
it("writes webhook_signature_failed for malformed Unicode Smile signature over the HTTP handler", () =>
  inTest(async (tx) => {
    const { createKycWebhookHandler } = await import("./http"),
      { createSmileIdProvider } = await import("./providers");
    const driver = createSmileIdProvider({ partnerId: "123", apiKey: secret });
    const api = service(tx, driver);
    const handler = createKycWebhookHandler({
      process: api.processWebhook,
      signatureFailure: async () => {
        await tx.insert(safetyEvents).values({
          type: "webhook_signature_failed",
          userId: actors[0]!.id,
          detail: { provider: "smileid" },
        });
      },
    });
    const response = await handler(
      new Request("https://example.test/api/webhooks/smileid", {
        method: "POST",
        headers: {
          "Response-Timestamp": new Date().toISOString(),
          "Response-Signature": "é".repeat(44),
        },
        body: "{}",
      }),
    );
    expect(response.status).toBe(401);
    expect(
      await tx
        .select()
        .from(safetyEvents)
        .where(
          and(
            eq(safetyEvents.userId, actors[0]!.id),
            eq(safetyEvents.type, "webhook_signature_failed"),
          ),
        ),
    ).toHaveLength(1);
  }));
it("serializes capture abandonment against submission so late results cannot resurrect an abandoned session", async () => {
  now = new Date();
  const actor = actors[2]!,
    verificationIds: string[] = [];
  await db
    .update(users)
    .set({
      displayName: "Amina Fatou Clearwater",
      isFreelancer: true,
      activeMode: "freelancer",
    })
    .where(eq(users.id, actor.id));
  await db
    .insert(freelancerProfiles)
    .values({ userId: actor.id, handle: `race-${actor.id.slice(0, 12)}` });
  const driver = createMockProvider(secret);
  const runtime = <T>(
    run: (api: ReturnType<typeof createKycService>) => Promise<T>,
  ) =>
    db.transaction(async (tx) => {
      await tx.execute(sql`set local role service_role`);
      return run(service(tx, driver));
    });
  try {
    const session = await runtime((api) =>
      api.startVerification(actor.id, input()),
    );
    verificationIds.push(session.verificationId);
    const result = mockResult({
      ...input(),
      verificationId: session.verificationId,
    });
    await Promise.all([
      runtime((api) =>
        api.abandonVerification(actor.id, session.verificationId),
      ),
      runtime((api) =>
        api.markSubmitted(
          actor.id,
          session.verificationId,
          result.providerJobId,
        ),
      ),
    ]);
    const [row] = await db
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, session.verificationId));
    expect(["expired", "pending"]).toContain(row?.status);
    const after = await runtime((api) => api.applyKycResult(result));
    expect(after.status).toBe(
      row?.status === "expired" ? "expired" : "verified",
    );
    if (row?.status === "expired") {
      const retry = await runtime((api) =>
        api.startVerification(actor.id, input()),
      );
      verificationIds.push(retry.verificationId);
      await runtime((api) => api.applyKycResult(result));
      expect(
        (await runtime((api) => api.getMyVerificationStatus(actor.id))).status,
      ).toBe("initiated");
    }
  } finally {
    await db.delete(notifications).where(eq(notifications.userId, actor.id));
    if (verificationIds.length)
      await db
        .delete(scheduledTasks)
        .where(inArray(scheduledTasks.refId, verificationIds));
    await db
      .delete(kycVerifications)
      .where(eq(kycVerifications.userId, actor.id));
    await db
      .delete(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, actor.id));
  }
});

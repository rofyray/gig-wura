import "server-only";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { and, desc, eq, gt, gte, ne, sql } from "drizzle-orm";
import {
  getDatabase,
  users,
  freelancerProfiles,
  kycVerifications,
  safetyEvents,
  webhookEvents,
  auditLogs,
  platformConfig,
  subcategories,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { clock, type Clock } from "../clock";
import { enqueueTask, cancelTasks, type Task } from "../scheduler/queue";
import { notify } from "../notify/outbox";
import { hashGhanaCard, maskGhanaCard, normaliseGhanaCard } from "./ghanaCard";
import { resultSchema, mapKycResult } from "./results";
import { getKycProvider } from "./providers";
import {
  requireFreelancer,
  lockFreelancer,
  readBadges,
  denyModerator,
  type ModeratorGuard,
} from "./access";
import type { KycProvider, KycResult, MappedResult } from "./types";
import { writeBadgeSnapshots } from "./credentials";

const captureTtlMs = 15 * 60_000;

const name = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[\p{L}\p{M} '\u2019.-]+$/u);
export const startVerificationSchema = z.strictObject({
  idNumber: z.string().min(1).max(32),
  givenNames: name,
  lastName: name,
  consent: z.literal(true),
});
export interface KycDependencies {
  db?: Database | Transaction;
  provider?: KycProvider;
  clock?: Clock;
  hashPepper?: string;
  appBaseUrl?: string;
  requireModerator?: ModeratorGuard;
}
export function createKycService(options: KycDependencies = {}) {
  const db = () => options.db ?? getDatabase(),
    provider = () => options.provider ?? getKycProvider(),
    time = options.clock ?? clock;
  const moderator = options.requireModerator ?? denyModerator;
  async function countFailures(tx: Transaction, userId: string) {
    const [reset] = await tx
      .select({ at: auditLogs.createdAt })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.action, "kyc.reset_attempts"),
          eq(auditLogs.targetId, userId),
        ),
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    const since = new Date(
      Math.max(time.now().getTime() - 86_400_000, reset?.at.getTime() ?? 0),
    );
    const [row] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(kycVerifications)
      .where(
        and(
          eq(kycVerifications.userId, userId),
          eq(kycVerifications.status, "failed"),
          gte(kycVerifications.createdAt, since),
          reset ? gt(kycVerifications.createdAt, reset.at) : undefined,
          sql`coalesce(${kycVerifications.checks}->>'attempt_counted','true') <> 'false'`,
        ),
      );
    return row?.count ?? 0;
  }
  async function expireCapture(
    tx: Transaction,
    row: typeof kycVerifications.$inferSelect,
    reason: "capture_abandoned" | "capture_expired",
  ) {
    if (row.status !== "initiated") return { status: row.status };
    await tx
      .update(kycVerifications)
      .set({
        status: "expired",
        completedAt: time.now(),
        resultCode: reason,
        checks: { attempt_counted: false, reason },
      })
      .where(eq(kycVerifications.id, row.id));
    await tx
      .update(freelancerProfiles)
      .set({ kycStatus: "expired", kycVerifiedAt: null })
      .where(eq(freelancerProfiles.userId, row.userId));
    await cancelTasks(tx, "kyc_retry_poll", row.id, { skipLocked: true });
    return { status: "expired" as const };
  }
  async function expireStaleCapture(
    tx: Transaction,
    userId: string,
    status: string,
  ) {
    if (status !== "initiated") return status;
    const [row] = await tx
      .select()
      .from(kycVerifications)
      .where(
        and(
          eq(kycVerifications.userId, userId),
          eq(kycVerifications.status, "initiated"),
        ),
      )
      .orderBy(desc(kycVerifications.createdAt), desc(kycVerifications.id))
      .limit(1)
      .for("update");
    if (row && time.now().getTime() - row.createdAt.getTime() >= captureTtlMs)
      return (await expireCapture(tx, row, "capture_expired")).status;
    return status;
  }
  async function abandonVerification(userId: string, verificationId: string) {
    if (!z.uuid().safeParse(verificationId).success)
      throw new DomainError("VALIDATION");
    return db().transaction(async (tx) => {
      await requireFreelancer(tx, userId);
      const [row] = await tx
        .select()
        .from(kycVerifications)
        .where(
          and(
            eq(kycVerifications.id, verificationId),
            eq(kycVerifications.userId, userId),
          ),
        )
        .for("update");
      if (!row) throw new DomainError("FORBIDDEN");
      // onClose after submission must not cancel a real provider reconciliation.
      return expireCapture(tx, row, "capture_abandoned");
    });
  }
  async function startVerification(userId: string, rawInput: unknown) {
    const parsed = startVerificationSchema.safeParse(rawInput);
    if (!parsed.success) throw new DomainError("VALIDATION");
    const input = {
      ...parsed.data,
      idNumber: normaliseGhanaCard(parsed.data.idNumber),
    };
    const driver = provider(),
      now = time.now(),
      id = randomUUID();
    const prepared = await db().transaction(async (tx) => {
      const { user, profile } = await requireFreelancer(tx, userId, true);
      const currentStatus = await expireStaleCapture(
        tx,
        userId,
        profile.kycStatus,
      );
      if (
        ["verified", "manual_review", "pending", "initiated"].includes(
          currentStatus,
        )
      )
        throw new DomainError("ILLEGAL_TRANSITION");
      const failures = await countFailures(tx, userId);
      if (failures >= 3) {
        await tx
          .update(freelancerProfiles)
          .set({ kycStatus: "manual_review", kycVerifiedAt: null })
          .where(eq(freelancerProfiles.userId, userId));
        const [latest] = await tx
          .select({ id: kycVerifications.id })
          .from(kycVerifications)
          .where(eq(kycVerifications.userId, userId))
          .orderBy(desc(kycVerifications.createdAt), desc(kycVerifications.id))
          .limit(1);
        if (latest)
          await tx
            .update(kycVerifications)
            .set({ status: "manual_review" })
            .where(eq(kycVerifications.id, latest.id));
        await notify(tx, userId, "verification_result", {
          result: "manual_review",
          messageKey: "kyc.result.review",
        });
        return { blocked: true as const };
      }
      const [sessions] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(kycVerifications)
        .where(
          and(
            eq(kycVerifications.userId, userId),
            gte(
              kycVerifications.createdAt,
              new Date(now.getTime() - 3_600_000),
            ),
          ),
        );
      if ((sessions?.count ?? 0) >= 3) throw new DomainError("RATE_LIMITED");
      await tx.insert(kycVerifications).values({
        id,
        userId,
        provider: driver.name,
        status: "initiated",
        attempt: failures + 1,
        consentAt: now,
        createdAt: now,
        maskedIdNumber: maskGhanaCard(input.idNumber),
        idNumberHash: hashGhanaCard(input.idNumber, options.hashPepper),
      });
      await tx
        .update(freelancerProfiles)
        .set({ kycStatus: "initiated", kycVerifiedAt: null })
        .where(eq(freelancerProfiles.userId, userId));
      await enqueueTask(
        tx,
        "kyc_retry_poll",
        id,
        new Date(now.getTime() + captureTtlMs),
        0,
      );
      return { blocked: false as const, user };
    });
    if (prepared.blocked) throw new DomainError("KYC_ATTEMPTS_EXCEEDED");
    try {
      const base = options.appBaseUrl ?? process.env.APP_BASE_URL;
      if (!base) throw new DomainError("KYC_PROVIDER_UNAVAILABLE");
      const session = await driver.createSession({
        verificationId: id,
        userId,
        ...input,
        consentAt: now,
        callbackUrl: new URL("/api/webhooks/smileid", base).href,
        ...(prepared.user.email ? { email: prepared.user.email } : {}),
        ...(prepared.user.phoneE164
          ? { phoneE164: prepared.user.phoneE164 }
          : {}),
      });
      return { verificationId: id, ...session };
    } catch (error) {
      await db().transaction(async (tx) => {
        await lockFreelancer(tx, userId);
        await cancelTasks(tx, "kyc_retry_poll", id, { skipLocked: true });
        const changed = await tx
          .update(kycVerifications)
          .set({
            status: "failed",
            completedAt: time.now(),
            resultCode: "session_unavailable",
            checks: {
              attempt_counted: false,
              reason: "provider_session_failed",
            },
          })
          .where(
            and(
              eq(kycVerifications.id, id),
              eq(kycVerifications.status, "initiated"),
            ),
          )
          .returning({ id: kycVerifications.id });
        if (changed.length)
          await tx
            .update(freelancerProfiles)
            .set({ kycStatus: "failed" })
            .where(eq(freelancerProfiles.userId, userId));
      });
      if (error instanceof DomainError) throw error;
      throw new DomainError("KYC_PROVIDER_UNAVAILABLE");
    }
  }
  async function markSubmitted(
    userId: string,
    verificationId: string,
    providerJobId: string,
  ) {
    if (
      !z.uuid().safeParse(verificationId).success ||
      !/^[A-Za-z0-9_-]{1,120}$/.test(providerJobId)
    )
      throw new DomainError("VALIDATION");
    return db().transaction(async (tx) => {
      await requireFreelancer(tx, userId);
      const [row] = await tx
        .select()
        .from(kycVerifications)
        .where(
          and(
            eq(kycVerifications.id, verificationId),
            eq(kycVerifications.userId, userId),
          ),
        )
        .for("update");
      if (!row) throw new DomainError("FORBIDDEN");
      if (row.providerJobId && row.providerJobId !== providerJobId)
        throw new DomainError("FORBIDDEN");
      if (row.provider === "mock" && providerJobId !== `mock_${verificationId}`)
        throw new DomainError("VALIDATION");
      if (
        row.provider === "smileid" &&
        !/^job_[0-9a-z]{26}$/.test(providerJobId)
      )
        throw new DomainError("VALIDATION");
      if (row.status !== "initiated") return { status: row.status };
      if (time.now().getTime() - row.createdAt.getTime() >= captureTtlMs)
        return expireCapture(tx, row, "capture_expired");
      await cancelTasks(tx, "kyc_retry_poll", row.id, { skipLocked: true });
      await tx
        .update(kycVerifications)
        .set({ providerJobId, status: "pending" })
        .where(eq(kycVerifications.id, row.id));
      await tx
        .update(freelancerProfiles)
        .set({ kycStatus: "pending" })
        .where(eq(freelancerProfiles.userId, userId));
      await enqueueTask(
        tx,
        "kyc_retry_poll",
        row.id,
        new Date(time.now().getTime() + 600_000),
        1,
      );
      return { status: "pending" as const };
    });
  }
  async function updateResult(
    tx: Transaction,
    row: typeof kycVerifications.$inferSelect,
    mapped: MappedResult,
    result?: KycResult,
  ) {
    const { user, profile } = await lockFreelancer(tx, row.userId);
    if (mapped.status === "verified") {
      if (!row.idNumberHash) throw new DomainError("VALIDATION");
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`kyc:${row.idNumberHash}`},0))`,
      );
      const [duplicate] = await tx
        .select({ id: kycVerifications.id })
        .from(kycVerifications)
        .where(
          and(
            eq(kycVerifications.idNumberHash, row.idNumberHash),
            eq(kycVerifications.status, "verified"),
            ne(kycVerifications.id, row.id),
          ),
        )
        .limit(1);
      if (duplicate) {
        mapped = {
          status: "manual_review",
          checks: { ...mapped.checks, reason: "duplicate_id" },
          messageKey: "kyc.result.review",
        };
        await tx.insert(safetyEvents).values({
          type: "duplicate_id",
          userId: row.userId,
          refs: { verificationId: row.id },
          detail: { reason: "duplicate_id" },
        });
      }
    }
    const terminal = mapped.status !== "pending";
    await tx
      .update(kycVerifications)
      .set({
        status: mapped.status,
        checks: mapped.checks,
        completedAt: terminal ? time.now() : null,
        ...(result
          ? {
              providerJobId: result.providerJobId,
              verifiedName: result.verifiedName ?? null,
              resultCode:
                result.rawResultCode ??
                `${result.outcome}:${result.reason ?? "complete"}`,
            }
          : {}),
      })
      .where(eq(kycVerifications.id, row.id));
    const badges = readBadges(profile.badges).filter(
      (b) => b.type !== "verified_id",
    );
    if (
      mapped.status === "verified" &&
      profile.applicationStatus === "approved"
    )
      badges.push({
        type: "verified_id",
        granted_at: time.now().toISOString(),
      });
    await tx
      .update(freelancerProfiles)
      .set({
        kycStatus: mapped.status,
        kycVerifiedAt: mapped.status === "verified" ? time.now() : null,
        badges,
        ...(mapped.status === "verified" &&
        profile.applicationStatus === "submitted"
          ? {
              application: sql`coalesce(${freelancerProfiles.application},'{}'::jsonb) || jsonb_build_object('kyc_priority',true)`,
            }
          : {}),
      })
      .where(eq(freelancerProfiles.userId, row.userId));
    await writeBadgeSnapshots(tx, row.userId, badges);
    if (mapped.checks.reason === "spoof")
      await tx.insert(safetyEvents).values({
        type: "kyc_spoof_detected",
        userId: row.userId,
        refs: { verificationId: row.id },
        detail: { reason: "spoof" },
      });
    if (terminal)
      await cancelTasks(tx, "kyc_retry_poll", row.id, { skipLocked: true });
    else {
      if (row.status === "initiated")
        await cancelTasks(tx, "kyc_retry_poll", row.id, { skipLocked: true });
      await enqueueTask(
        tx,
        "kyc_retry_poll",
        row.id,
        new Date(time.now().getTime() + 600_000),
        1,
      );
    }
    if (user.status !== "deleted")
      await notify(tx, row.userId, "verification_result", {
        result: mapped.status,
        messageKey: mapped.messageKey,
      });
    return { status: mapped.status };
  }
  async function applyInTransaction(tx: Transaction, raw: KycResult) {
    const result = resultSchema.parse(raw);
    const [found] = await tx
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, result.verificationRef));
    if (!found || found.provider !== provider().name)
      throw new DomainError("FORBIDDEN");
    const { user } = await lockFreelancer(tx, found.userId);
    const [row] = await tx
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, found.id))
      .for("update");
    if (!row) throw new DomainError("FORBIDDEN");
    if (row.providerJobId && row.providerJobId !== result.providerJobId)
      throw new DomainError("FORBIDDEN");
    if (!["initiated", "pending"].includes(row.status))
      return { status: row.status };
    if (
      row.status === "initiated" &&
      time.now().getTime() - row.createdAt.getTime() >= captureTtlMs
    )
      return expireCapture(tx, row, "capture_expired");
    return updateResult(
      tx,
      row,
      mapKycResult(result, user.displayName),
      result,
    );
  }
  async function applyKycResult(result: KycResult) {
    return db().transaction((tx) => applyInTransaction(tx, result));
  }
  async function processWebhook(headers: Headers, rawBody: Buffer) {
    const result = await provider().parseWebhook({ headers, rawBody });
    const dedupeKey = `smileid:${result.providerJobId}:${result.rawResultCode ?? `${result.outcome}:${result.reason ?? "complete"}`}`;
    return db().transaction(async (tx) => {
      const [event] = await tx
        .insert(webhookEvents)
        .values({
          provider: "smileid",
          dedupeKey,
          event: "verification_result",
          payloadHash: createHash("sha256").update(rawBody).digest("hex"),
        })
        .onConflictDoNothing({ target: webhookEvents.dedupeKey })
        .returning({ id: webhookEvents.id });
      if (!event) return { duplicate: true };
      await applyInTransaction(tx, result);
      await tx
        .update(webhookEvents)
        .set({ status: "processed", processedAt: time.now() })
        .where(eq(webhookEvents.id, event.id));
      return { duplicate: false };
    });
  }
  async function getMyVerificationStatus(userId: string) {
    return db().transaction(async (tx) => {
      const { profile } = await requireFreelancer(tx, userId);
      const [row] = await tx
        .select({
          id: kycVerifications.id,
          status: kycVerifications.status,
          checks: kycVerifications.checks,
          maskedIdNumber: kycVerifications.maskedIdNumber,
          completedAt: kycVerifications.completedAt,
        })
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, userId))
        .orderBy(desc(kycVerifications.createdAt), desc(kycVerifications.id))
        .limit(1);
      return {
        status: profile.kycStatus,
        verification: row ?? null,
        attemptsRemaining: Math.max(0, 3 - (await countFailures(tx, userId))),
      };
    });
  }
  async function kycGuard(userId: string) {
    const [row] = await db()
      .select({
        status: freelancerProfiles.kycStatus,
        flags: platformConfig.flags,
      })
      .from(freelancerProfiles)
      .crossJoin(platformConfig)
      .where(
        and(eq(freelancerProfiles.userId, userId), eq(platformConfig.id, 1)),
      );
    if (!row) return false;
    return (
      z.object({ kyc_required_for_approval: z.boolean() }).safeParse(row.flags)
        .data?.kyc_required_for_approval === false ||
      ["pending", "verified", "manual_review"].includes(row.status)
    );
  }
  async function assertVerifiedForPayout(userId: string) {
    const [row] = await db()
      .select({ status: freelancerProfiles.kycStatus, account: users.status })
      .from(freelancerProfiles)
      .innerJoin(users, eq(users.id, freelancerProfiles.userId))
      .where(eq(users.id, userId));
    if (row?.status !== "verified" || row.account !== "active")
      throw new DomainError("PAYOUT_ON_HOLD");
  }
  async function hasBadge(userId: string, badge: string) {
    const [row] = await db()
      .select({ badges: freelancerProfiles.badges })
      .from(freelancerProfiles)
      .innerJoin(users, eq(users.id, freelancerProfiles.userId))
      .where(and(eq(users.id, userId), eq(users.status, "active")));
    return readBadges(row?.badges).some(
      (b) =>
        b.type === badge &&
        (!b.expires_at || Date.parse(b.expires_at) > time.now().getTime()),
    );
  }
  async function assertSubcategoryAllowed(
    userId: string,
    subcategoryId: string,
  ) {
    const [category] = await db()
      .select({ badge: subcategories.restrictedTo })
      .from(subcategories)
      .where(eq(subcategories.id, subcategoryId));
    if (!category) throw new DomainError("VALIDATION");
    if (category.badge && !(await hasBadge(userId, category.badge)))
      throw new DomainError("SUBCATEGORY_RESTRICTED", {
        badge: category.badge,
      });
  }
  async function resolveManualReview(
    adminId: string,
    verificationId: string,
    decision: "verified" | "failed",
    note: string,
  ) {
    const scopes = await moderator(adminId);
    if (
      !note.trim() ||
      note.length > 1000 ||
      !["verified", "failed"].includes(decision)
    )
      throw new DomainError("VALIDATION");
    return db().transaction(async (tx) => {
      const [found] = await tx
        .select()
        .from(kycVerifications)
        .where(eq(kycVerifications.id, verificationId));
      if (!found) throw new DomainError("FORBIDDEN");
      await lockFreelancer(tx, found.userId);
      const [row] = await tx
        .select()
        .from(kycVerifications)
        .where(eq(kycVerifications.id, found.id))
        .for("update");
      if (!row || row.status !== "manual_review")
        throw new DomainError("ILLEGAL_TRANSITION");
      const mapped: MappedResult = {
        status: decision,
        checks: { attempt_counted: true },
        messageKey:
          decision === "verified" ? "kyc.result.verified" : "kyc.result.review",
      };
      const result = await updateResult(tx, row, mapped);
      if (decision === "verified" && result.status !== "verified")
        throw new DomainError("DUPLICATE_ID");
      await tx.insert(auditLogs).values({
        actorId: adminId,
        scopes: [...scopes],
        action: "kyc.manual_review",
        targetTable: "kyc_verifications",
        targetId: row.id,
        before: { status: row.status },
        after: { status: result.status },
        reason: note,
      });
      return result;
    });
  }
  async function listManualReviews(adminId: string) {
    await moderator(adminId);
    return db()
      .select({
        id: kycVerifications.id,
        userId: kycVerifications.userId,
        maskedIdNumber: kycVerifications.maskedIdNumber,
        verifiedName: kycVerifications.verifiedName,
        profileName: users.displayName,
        checks: kycVerifications.checks,
        attempt: kycVerifications.attempt,
      })
      .from(kycVerifications)
      .innerJoin(users, eq(users.id, kycVerifications.userId))
      .where(eq(kycVerifications.status, "manual_review"))
      .orderBy(kycVerifications.createdAt)
      .limit(100);
  }
  async function resetAttempts(adminId: string, userId: string, note: string) {
    const scopes = await moderator(adminId);
    if (!note.trim() || note.length > 1000) throw new DomainError("VALIDATION");
    await db().transaction(async (tx) => {
      const { profile } = await lockFreelancer(tx, userId);
      const currentStatus = await expireStaleCapture(
        tx,
        userId,
        profile.kycStatus,
      );
      if (
        currentStatus === "verified" ||
        ["pending", "initiated"].includes(currentStatus)
      )
        throw new DomainError("ILLEGAL_TRANSITION");
      await tx
        .update(kycVerifications)
        .set({
          status: "failed",
          checks: sql`coalesce(${kycVerifications.checks},'{}'::jsonb) || '{"attempt_counted":false}'::jsonb`,
        })
        .where(
          and(
            eq(kycVerifications.userId, userId),
            eq(kycVerifications.status, "manual_review"),
          ),
        );
      await tx
        .update(freelancerProfiles)
        .set({ kycStatus: "failed" })
        .where(eq(freelancerProfiles.userId, userId));
      await tx.insert(auditLogs).values({
        actorId: adminId,
        scopes: [...scopes],
        action: "kyc.reset_attempts",
        targetTable: "users",
        targetId: userId,
        reason: note,
        createdAt: time.now(),
      });
    });
  }
  async function retryPoll(task: Task, tx: Transaction) {
    const [found] = await tx
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, task.refId));
    if (!found || !["initiated", "pending"].includes(found.status)) return;
    await lockFreelancer(tx, found.userId);
    const [row] = await tx
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.id, found.id))
      .for("update");
    if (!row) return;
    if (row.status === "initiated") {
      if (time.now().getTime() - row.createdAt.getTime() >= captureTtlMs)
        await expireCapture(tx, row, "capture_expired");
      return;
    }
    if (row.status !== "pending") return;
    if (time.now().getTime() - row.createdAt.getTime() >= 86_400_000) {
      await updateResult(tx, row, {
        status: "manual_review",
        checks: { attempt_counted: false, reason: "timeout" },
        messageKey: "kyc.result.review",
      });
      return;
    }
    let result: KycResult | null = null;
    try {
      if (row.providerJobId)
        result = (await provider().fetchResult?.(row.providerJobId)) ?? null;
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
    }
    if (result && mapKycResult(result, "").status !== "pending") {
      await applyInTransaction(tx, result);
      return;
    }
    const previousSeq = Number(task.dedupeKey.split(":").at(-1));
    const delay = previousSeq <= 1 ? 1_800_000 : 7_200_000;
    await enqueueTask(
      tx,
      "kyc_retry_poll",
      row.id,
      new Date(
        Math.min(
          time.now().getTime() + delay,
          row.createdAt.getTime() + 86_400_000,
        ),
      ),
      previousSeq + 1,
    );
  }
  return {
    startVerification,
    abandonVerification,
    markSubmitted,
    applyKycResult,
    processWebhook,
    getMyVerificationStatus,
    kycGuard,
    assertVerifiedForPayout,
    hasBadge,
    assertSubcategoryAllowed,
    assertEligibleForSubcategory: assertSubcategoryAllowed,
    resolveManualReview,
    listManualReviews,
    resetAttempts,
    retryPoll,
  };
}

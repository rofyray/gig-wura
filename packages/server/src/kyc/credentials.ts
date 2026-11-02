import "server-only";
import { recomputeRanking } from "../search/index";
import { z } from "zod";
import { and, eq, gt, sql } from "drizzle-orm";
import {
  getDatabase,
  credentials,
  freelancerProfiles,
  auditLogs,
  services,
  proposals,
  notifications,
  type Transaction,
} from "@gigwura/db";
import { credential_body } from "@gigwura/shared/enums";
import { storagePathSchema } from "@gigwura/shared/schemas/common";
import { DomainError } from "@gigwura/shared/errors";
import { clock } from "../clock";
import { notify } from "../notify/outbox";
import { enqueueTask, type Task } from "../scheduler/queue";
import {
  readBadges,
  requireFreelancer,
  lockFreelancer,
  denyModerator,
} from "./access";
import type { KycDependencies } from "./service";

export const submitCredentialSchema = z
  .strictObject({
    body: z.enum(credential_body),
    memberNumber: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[\p{L}\p{N} /.-]+$/u)
      .refine((value) => !/^GHA[- ]?\d/i.test(value)),
    claimsPractisingLicence: z.boolean(),
    evidencePath: storagePathSchema.optional(),
  })
  .refine((value) => !value.claimsPractisingLicence || value.body === "ICAG");
export const credentialDecisionSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("verified"),
    expiresAt: z.coerce.date(),
    practisingConfirmed: z.boolean().default(false),
    note: z.string().trim().min(1).max(1000),
  }),
  z.strictObject({
    status: z.literal("rejected"),
    note: z.string().trim().min(1).max(1000),
  }),
]);
const credentialBadges = new Set([
  "icag_member",
  "icag_practising",
  "acca",
  "cima",
  "citg",
  "cimg",
]);
export async function writeBadgeSnapshots(
  tx: Transaction,
  userId: string,
  badges: ReturnType<typeof readBadges>,
) {
  await tx
    .update(freelancerProfiles)
    .set({ badges })
    .where(eq(freelancerProfiles.userId, userId));
  await tx
    .update(services)
    .set({
      freelancerSnapshot: sql`coalesce(${services.freelancerSnapshot},'{}'::jsonb) || jsonb_build_object('badges',${JSON.stringify(badges)}::jsonb)`,
    })
    .where(eq(services.freelancerId, userId));
  await tx
    .update(proposals)
    .set({
      freelancerSnapshot: sql`coalesce(${proposals.freelancerSnapshot},'{}'::jsonb) || jsonb_build_object('badges',${JSON.stringify(badges)}::jsonb)`,
    })
    .where(eq(proposals.freelancerId, userId));
  await recomputeRanking(userId, tx);
}
export function createCredentialService(options: KycDependencies = {}) {
  const db = () => options.db ?? getDatabase(),
    time = options.clock ?? clock,
    moderator = options.requireModerator ?? denyModerator;
  async function refreshBadges(tx: Transaction, userId: string) {
    const { profile } = await lockFreelancer(tx, userId);
    const rows = await tx
      .select()
      .from(credentials)
      .where(
        and(
          eq(credentials.userId, userId),
          eq(credentials.status, "verified"),
          gt(credentials.expiresAt, time.now()),
        ),
      );
    const badges = readBadges(profile.badges).filter(
      (b) => !credentialBadges.has(b.type),
    );
    const granted = new Map<
      string,
      { type: string; granted_at: string; expires_at: string }
    >();
    for (const row of rows) {
      const types =
        row.body === "ICAG"
          ? [
              "icag_member",
              ...(row.claimsPractisingLicence ? ["icag_practising"] : []),
            ]
          : [row.body.toLowerCase()];
      for (const type of types) {
        const previous = granted.get(type);
        if (
          !previous ||
          Date.parse(previous.expires_at) < row.expiresAt!.getTime()
        )
          granted.set(type, {
            type,
            granted_at: row.reviewedAt!.toISOString(),
            expires_at: row.expiresAt!.toISOString(),
          });
      }
    }
    badges.push(...granted.values());
    await writeBadgeSnapshots(tx, userId, badges);
  }
  async function submitCredential(userId: string, raw: unknown) {
    const parsed = submitCredentialSchema.safeParse(raw);
    if (!parsed.success) throw new DomainError("VALIDATION");
    const input = parsed.data;
    if (input.evidencePath && !input.evidencePath.startsWith(userId + "/"))
      throw new DomainError("FORBIDDEN");
    return db().transaction(async (tx) => {
      await requireFreelancer(tx, userId);
      const [row] = await tx
        .insert(credentials)
        .values({ userId, ...input, status: "submitted" })
        .returning({ id: credentials.id, status: credentials.status });
      return row!;
    });
  }
  async function reviewCredential(
    adminId: string,
    id: string,
    rawDecision: unknown,
  ) {
    const scopes = await moderator(adminId);
    const parsed = credentialDecisionSchema.safeParse(rawDecision);
    if (!parsed.success) throw new DomainError("VALIDATION");
    const decision = parsed.data,
      now = time.now();
    if (decision.status === "verified" && decision.expiresAt <= now)
      throw new DomainError("VALIDATION");
    return db().transaction(async (tx) => {
      const [found] = await tx
        .select()
        .from(credentials)
        .where(eq(credentials.id, id));
      if (!found) throw new DomainError("FORBIDDEN");
      const { user } = await lockFreelancer(tx, found.userId);
      const [row] = await tx
        .select()
        .from(credentials)
        .where(eq(credentials.id, id))
        .for("update");
      if (!row || row.status !== "submitted")
        throw new DomainError("ILLEGAL_TRANSITION");
      if (
        decision.status === "verified" &&
        decision.practisingConfirmed &&
        (row.body !== "ICAG" || !row.claimsPractisingLicence)
      )
        throw new DomainError("VALIDATION");
      await tx
        .update(credentials)
        .set({
          status: decision.status,
          reviewedBy: adminId,
          reviewedAt: now,
          note: decision.note,
          ...(decision.status === "verified"
            ? {
                expiresAt: decision.expiresAt,
                claimsPractisingLicence: decision.practisingConfirmed,
              }
            : {}),
        })
        .where(eq(credentials.id, id));
      await refreshBadges(tx, row.userId);
      await tx.insert(auditLogs).values({
        actorId: adminId,
        scopes: [...scopes],
        action: "credential.review",
        targetTable: "credentials",
        targetId: id,
        before: { status: row.status },
        after: { status: decision.status },
        reason: decision.note,
      });
      if (user.status !== "deleted")
        await notify(tx, row.userId, "credential_result", {
          result: decision.status,
          body: row.body,
          credentialId: row.id,
        });
      if (decision.status === "verified") {
        await enqueueTask(
          tx,
          "expire_credentials",
          id,
          new Date(
            Math.max(
              now.getTime(),
              decision.expiresAt.getTime() - 30 * 86_400_000,
            ),
          ),
          0,
        );
        await enqueueTask(tx, "expire_credentials", id, decision.expiresAt, 1);
      }
      return { id, status: decision.status };
    });
  }
  async function expireCredential(task: Task, tx: Transaction) {
    const [found] = await tx
      .select()
      .from(credentials)
      .where(eq(credentials.id, task.refId));
    if (!found || found.status !== "verified" || !found.expiresAt) return;
    const { user } = await lockFreelancer(tx, found.userId);
    const [row] = await tx
      .select()
      .from(credentials)
      .where(eq(credentials.id, found.id))
      .for("update");
    if (!row || row.status !== "verified" || !row.expiresAt) return;
    if (row.expiresAt <= time.now()) {
      await tx
        .update(credentials)
        .set({ status: "expired" })
        .where(eq(credentials.id, row.id));
      await refreshBadges(tx, row.userId);
      if (user.status !== "deleted")
        await notify(tx, row.userId, "credential_result", {
          result: "expired",
          body: row.body,
          credentialId: row.id,
        });
    } else if (
      row.expiresAt.getTime() - time.now().getTime() <=
      30 * 86_400_000
    ) {
      const [alreadyWarned] = await tx
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, row.userId),
            eq(notifications.type, "credential_expiring"),
            sql`${notifications.params}->>'credentialId' = ${row.id}`,
            sql`${notifications.params}->>'expiresAt' = ${row.expiresAt.toISOString()}`,
          ),
        )
        .limit(1);
      if (alreadyWarned) return;
      if (user.status !== "deleted")
        await notify(tx, row.userId, "credential_expiring", {
          body: row.body,
          date: row.expiresAt.toISOString().slice(0, 10),
          credentialId: row.id,
          expiresAt: row.expiresAt.toISOString(),
        });
    }
  }
  return { submitCredential, reviewCredential, expireCredential };
}

import "server-only";
import { z } from "zod";
import { and, eq, ilike, or, sql, desc } from "drizzle-orm";
import {
  adminNotes,
  kycVerifications,
  contracts,
  payouts,
  payoutMethods,
  ledgerAccounts,
  reports,
  freelancerProfiles,
  users,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import {
  user_status,
  kyc_status,
  application_status,
} from "@gigwura/shared/enums";
import { optionalQuery, queryPage } from "./query";
import { DomainError } from "@gigwura/shared/errors";
import { adminAction } from "./action";
import { requireAdmin } from "./context";
import { createUserServices, setProfilePublication } from "../users/index";
export const userSearchSchema = z.object({
  query: z.string().trim().max(100).default(""),
  status: optionalQuery(z.enum(user_status)),
  mode: optionalQuery(z.enum(["client", "freelancer"])),
  kyc: optionalQuery(z.enum(kyc_status)),
  application: optionalQuery(z.enum(application_status)),
  flagged: z.preprocess(
    (value) =>
      value === "on" || value === "true"
        ? true
        : value === ""
          ? undefined
          : value,
    z.boolean().optional(),
  ),
  page: queryPage,
});
export function createAdminUsers(db: Database | Transaction = getDatabase()) {
  return {
    async search(adminId: string, raw: unknown) {
      await requireAdmin("support", adminId, db);
      const q = userSearchSchema.parse(raw),
        term = `%${q.query.replace(/[\\%_]/g, "\\$&")}%`;
      return db
        .select({
          id: users.id,
          displayName: users.displayName,
          email: users.email,
          status: users.status,
          isClient: users.isClient,
          isFreelancer: users.isFreelancer,
          handle: freelancerProfiles.handle,
          kyc: freelancerProfiles.kycStatus,
          application: freelancerProfiles.applicationStatus,
        })
        .from(users)
        .leftJoin(freelancerProfiles, eq(freelancerProfiles.userId, users.id))
        .where(
          and(
            q.query
              ? or(
                  ilike(users.displayName, term),
                  ilike(users.email, term),
                  ilike(users.phoneE164, term),
                  ilike(freelancerProfiles.handle, term),
                  sql`${users.id}::text = ${q.query}`,
                )
              : undefined,
            q.status ? eq(users.status, q.status) : undefined,
            q.mode === "client"
              ? eq(users.isClient, true)
              : q.mode === "freelancer"
                ? eq(users.isFreelancer, true)
                : undefined,
            q.kyc ? eq(freelancerProfiles.kycStatus, q.kyc) : undefined,
            q.application
              ? eq(freelancerProfiles.applicationStatus, q.application)
              : undefined,
            q.flagged
              ? sql`exists(select 1 from public.safety_events s where s.user_id=${users.id})`
              : undefined,
          ),
        )
        .orderBy(users.displayName, users.id)
        .limit(26)
        .offset((q.page - 1) * 25);
    },
    async detail(adminId: string, id: string) {
      await requireAdmin("support", adminId, db);
      z.uuid().parse(id);
      const [profile] = await db
        .select({
          id: users.id,
          displayName: users.displayName,
          status: users.status,
          isClient: users.isClient,
          isFreelancer: users.isFreelancer,
          handle: freelancerProfiles.handle,
          kyc: freelancerProfiles.kycStatus,
          badges: freelancerProfiles.badges,
        })
        .from(users)
        .leftJoin(freelancerProfiles, eq(users.id, freelancerProfiles.userId))
        .where(eq(users.id, id));
      const notes = await db
        .select({
          id: adminNotes.id,
          body: adminNotes.body,
          createdAt: adminNotes.createdAt,
          authorId: adminNotes.authorId,
        })
        .from(adminNotes)
        .where(
          and(eq(adminNotes.targetTable, "users"), eq(adminNotes.targetId, id)),
        )
        .orderBy(desc(adminNotes.createdAt))
        .limit(50);
      const safety = await db.execute<{ type: string; count: number }>(
        sql`select type, count(*)::int as count from public.safety_events where user_id=${id}::uuid group by type`,
      );
      const [identity] = await db
        .select({
          status: kycVerifications.status,
          maskedIdNumber: kycVerifications.maskedIdNumber,
        })
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, id))
        .orderBy(desc(kycVerifications.createdAt))
        .limit(1);
      const userContracts = await db
        .select({
          id: contracts.id,
          title: contracts.title,
          state: contracts.state,
        })
        .from(contracts)
        .where(or(eq(contracts.clientId, id), eq(contracts.freelancerId, id)))
        .orderBy(desc(contracts.createdAt))
        .limit(50);
      const userPayouts = await db
        .select({
          id: payouts.id,
          status: payouts.status,
          amountPesewas: payouts.amountPesewas,
          accountMasked: payoutMethods.accountNumberMasked,
        })
        .from(payouts)
        .leftJoin(payoutMethods, eq(payouts.payoutMethodId, payoutMethods.id))
        .where(eq(payouts.userId, id))
        .orderBy(desc(payouts.createdAt))
        .limit(50);
      const wallet = await db
        .select({
          id: ledgerAccounts.id,
          balancePesewas: ledgerAccounts.balancePesewas,
        })
        .from(ledgerAccounts)
        .where(sql`${ledgerAccounts.id} like ${`wallet:${id}:%`}`);
      const userReports = await db
        .select({
          id: reports.id,
          reasonCode: reports.reasonCode,
          status: reports.status,
        })
        .from(reports)
        .where(and(eq(reports.targetType, "user"), eq(reports.targetId, id)))
        .orderBy(desc(reports.createdAt))
        .limit(50);
      return {
        profile,
        notes,
        safety,
        identity,
        contracts: userContracts,
        payouts: userPayouts,
        wallet,
        reports: userReports,
      };
    },
    addNote: adminAction(
      "support",
      z.strictObject({
        userId: z.uuid(),
        body: z.string().trim().min(1).max(4000),
      }),
      async (input, { tx, adminId }) => {
        const [target] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, input.userId));
        if (!target) throw new DomainError("VALIDATION");
        const [note] = await tx
          .insert(adminNotes)
          .values({
            targetTable: "users",
            targetId: input.userId,
            authorId: adminId,
            body: input.body,
          })
          .returning({ id: adminNotes.id });
        return {
          result: note!,
          audit: {
            action: "user.note.add",
            target: { table: "users", id: input.userId },
            after: { noteId: note!.id },
          },
        };
      },
      { db },
    ),
    setPublication: adminAction(
      "moderation",
      z.strictObject({
        userId: z.uuid(),
        publish: z.boolean(),
        reason: z.string().trim().min(10).max(2000),
      }),
      async (input, { tx }) => {
        await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, input.userId))
          .for("update");
        const [before] = await tx
          .select({ published: freelancerProfiles.published })
          .from(freelancerProfiles)
          .where(eq(freelancerProfiles.userId, input.userId));
        await setProfilePublication(tx, input.userId, input.publish);
        const [after] = await tx
          .select({ published: freelancerProfiles.published })
          .from(freelancerProfiles)
          .where(eq(freelancerProfiles.userId, input.userId));
        return {
          result: after!,
          audit: {
            action: "user.publication.update",
            target: { table: "freelancer_profiles", id: input.userId },
            before,
            after,
          },
        };
      },
      { db, requireReason: true },
    ),
    decideApplication: adminAction(
      "moderation",
      z.strictObject({
        userId: z.uuid(),
        decision: z.enum(["approved", "changes_requested", "rejected"]),
        reasons: z.array(z.string().min(1).max(80)).max(20),
        note: z.string().max(2000).optional(),
        overrideReason: z.string().trim().min(10).max(500).optional(),
        reason: z.string().trim().min(10).max(2000),
      }),
      async (input, { tx, adminId }) => {
        const { userId, reason: _reason, ...decision } = input;
        void _reason;
        const result = await createUserServices(tx).decideApplication(
          adminId,
          userId,
          {
            decision: decision.decision,
            reasons: decision.reasons,
            ...(decision.note ? { note: decision.note } : {}),
            ...(decision.overrideReason
              ? { overrideReason: decision.overrideReason }
              : {}),
          },
        );
        return {
          result,
          audit: {
            action: "admin.application.decide",
            target: { table: "freelancer_profiles", id: userId },
            after: { status: result.status },
          },
        };
      },
      { db, requireReason: true },
    ),
  };
}

import "server-only";
import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  users,
  freelancerProfiles,
  portfolioItems,
  credentials,
  kycVerifications,
  services,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import {
  requireAdmin,
  requireAdminAny,
  type AdminRequirement,
} from "./context";
import { optionalQuery, queryPage } from "./query";

export const queueKinds = [
  "applications",
  "kyc",
  "credentials",
  "services",
  "jobs",
  "payouts",
  "refunds",
  "concierge",
  "reports",
  "disputes",
] as const;
export type QueueKind = (typeof queueKinds)[number];
export const queueScope: Record<QueueKind, AdminRequirement> = {
  applications: "moderation",
  kyc: "moderation",
  credentials: "moderation",
  services: "moderation",
  jobs: "moderation",
  payouts: "finance",
  refunds: "finance",
  concierge: "support",
  reports: ["support", "moderation"],
  disputes: "support",
};
export const queueQuerySchema = z.object({
  page: queryPage,
  messagePage: queryPage,
  id: optionalQuery(z.uuid()),
  status: optionalQuery(
    z.enum(["new", "shortlisting", "sent", "hired", "closed"]),
  ),
});
export type QueueRow = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  dueAt: string | null;
  amount: number | null;
};
const checksSchema = z.object({
  id_found: z.boolean().optional(),
  face_match: z.boolean().optional(),
  liveness_passed: z.boolean().optional(),
  name_match: z.enum(["exact", "partial", "none"]).optional(),
  attempt_counted: z.boolean().optional(),
});
export function safeChecks(value: unknown) {
  const parsed = checksSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

export function createAdminQueues(db: Database | Transaction = getDatabase()) {
  async function duplicates(userId: string) {
    const [row] = await db.execute<{ identity: number; payout: number }>(sql`
      select (select count(distinct other.user_id)::int from public.kyc_verifications own join public.kyc_verifications other on other.id_number_hash=own.id_number_hash and other.user_id<>own.user_id where own.user_id=${userId}::uuid) as identity,
      (select count(distinct other.user_id)::int from public.payout_methods own join public.payout_methods other on other.account_number_hash=own.account_number_hash and other.user_id<>own.user_id where own.user_id=${userId}::uuid) as payout`);
    return row ?? { identity: 0, payout: 0 };
  }
  return {
    async list(adminId: string, kind: QueueKind, raw: unknown) {
      const scope = queueScope[kind];
      if (typeof scope === "string") await requireAdmin(scope, adminId, db);
      else await requireAdminAny(scope, adminId, db);
      const q = queueQuerySchema.parse(raw);
      // Fixed query fragments only; query values remain bound parameters.
      const selects = {
        applications: sql`select f.user_id as id,u.display_name as title,f.application_status::text as status,coalesce(nullif(f.application->>'submitted_at','')::timestamptz,f.updated_at) as created_at,coalesce(nullif(f.application->>'submitted_at','')::timestamptz,f.updated_at) + make_interval(hours => (select (timers->>'application_target_hours')::int from public.platform_config where id=1)) as due_at,null::bigint as amount from public.freelancer_profiles f join public.users u on u.id=f.user_id where f.application_status='submitted'`,
        kyc: sql`select k.id,u.display_name as title,k.status::text,k.created_at,k.created_at+interval '48 hours' as due_at,null::bigint as amount from public.kyc_verifications k join public.users u on u.id=k.user_id where k.status='manual_review'`,
        credentials: sql`select c.id,u.display_name as title,c.status::text,c.created_at,c.created_at+interval '48 hours' as due_at,null::bigint as amount from public.credentials c join public.users u on u.id=c.user_id where c.status='submitted'`,
        services: sql`select id,title,status::text,updated_at as created_at,updated_at+interval '24 hours' as due_at,min_price_pesewas as amount from public.services where status='pending_review'`,
        jobs: sql`select id,title,status::text,updated_at as created_at,updated_at+interval '24 hours' as due_at,budget_max_pesewas as amount from public.jobs where status='pending_review' or (status='open' and moderation->'review_required'='true'::jsonb)`,
        payouts: sql`select p.id,u.display_name as title,p.status::text,p.created_at,p.created_at+interval '24 hours' as due_at,p.amount_pesewas as amount from public.payouts p join public.users u on u.id=p.user_id where p.status in ('on_hold','failed') or (p.status='processing' and p.created_at<now()-interval '24 hours')`,
        refunds: sql`select id,payment_id::text as title,status::text,created_at,null::timestamptz as due_at,amount_pesewas as amount from public.refunds where status in ('needs_attention','failed')`,
        concierge: sql`select id,left(need,100) as title,status::text,created_at,null::timestamptz as due_at,null::bigint as amount from public.concierge_requests ${q.status ? sql`where status=${q.status}` : sql``}`,
        reports: sql`select min(id::text)::uuid as id,target_id::text as title,'open'::text as status,min(created_at) as created_at,null::timestamptz as due_at,null::bigint as amount from public.reports where status='open' group by target_type,target_id`,
        disputes: sql`select d.id,c.title,d.state::text as status,d.created_at,d.target_decision_at as due_at,d.amount_pesewas as amount from public.disputes d join public.contracts c on c.id=d.contract_id where d.state in ('open','under_review','awaiting_response')`,
      };
      const rows = await db.execute<{
        id: string;
        title: string;
        status: string;
        created_at: Date | string;
        due_at: Date | string | null;
        amount: number | string | null;
      }>(
        sql`select * from (${selects[kind]}) queue order by ${kind === "disputes" ? sql`due_at nulls last,` : sql``} created_at,id limit 26 offset ${(q.page - 1) * 25}`,
      );
      return rows.map(
        (row) =>
          ({
            id: row.id,
            title: row.title,
            status: row.status,
            createdAt: new Date(row.created_at).toISOString(),
            dueAt: row.due_at ? new Date(row.due_at).toISOString() : null,
            amount: row.amount === null ? null : Number(row.amount),
          }) satisfies QueueRow,
      );
    },
    async application(adminId: string, id: string) {
      await requireAdmin("moderation", adminId, db);
      z.uuid().parse(id);
      const [profile] = await db
        .select({
          id: users.id,
          displayName: users.displayName,
          avatarPath: users.avatarPath,
          languages: freelancerProfiles.languages,
          experience: freelancerProfiles.experience,
          education: freelancerProfiles.education,
          certifications: freelancerProfiles.certifications,
          hourlyGuidePesewas: freelancerProfiles.hourlyGuidePesewas,
          projectFromPesewas: freelancerProfiles.projectFromPesewas,
          monthlyFromPesewas: freelancerProfiles.monthlyFromPesewas,
          handle: freelancerProfiles.handle,
          headline: freelancerProfiles.headline,
          bio: freelancerProfiles.bio,
          region: freelancerProfiles.region,
          city: freelancerProfiles.city,
          skills: freelancerProfiles.skills,
          tools: freelancerProfiles.tools,
          status: freelancerProfiles.applicationStatus,
          kycStatus: freelancerProfiles.kycStatus,
          badges: freelancerProfiles.badges,
        })
        .from(freelancerProfiles)
        .innerJoin(users, eq(users.id, freelancerProfiles.userId))
        .where(eq(freelancerProfiles.userId, id));
      if (!profile) throw new DomainError("FORBIDDEN");
      const [identity] = await db
        .select({
          status: kycVerifications.status,
          checks: kycVerifications.checks,
          maskedIdNumber: kycVerifications.maskedIdNumber,
          attempt: kycVerifications.attempt,
        })
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, id))
        .orderBy(desc(kycVerifications.createdAt))
        .limit(1);
      const portfolio = await db
        .select({
          id: portfolioItems.id,
          title: portfolioItems.title,
          description: portfolioItems.description,
          media: portfolioItems.media,
          link: portfolioItems.link,
        })
        .from(portfolioItems)
        .where(eq(portfolioItems.userId, id))
        .orderBy(portfolioItems.sortOrder)
        .limit(12);
      const professional = await db
        .select({
          id: credentials.id,
          body: credentials.body,
          status: credentials.status,
          expiresAt: credentials.expiresAt,
        })
        .from(credentials)
        .where(eq(credentials.userId, id))
        .orderBy(desc(credentials.createdAt))
        .limit(20);
      const safety = await db.execute<{ type: string; count: number }>(
        sql`select type,count(*)::int as count from public.safety_events where user_id=${id}::uuid group by type`,
      );
      return {
        profile,
        identity: identity
          ? { ...identity, checks: safeChecks(identity.checks) }
          : null,
        portfolio,
        credentials: professional,
        safety,
        duplicates: await duplicates(id),
      };
    },
    async verification(
      adminId: string,
      id: string,
      kind: "kyc" | "credentials",
    ) {
      await requireAdmin("moderation", adminId, db);
      z.uuid().parse(id);
      if (kind === "kyc") {
        const [row] = await db
          .select({
            id: kycVerifications.id,
            userId: kycVerifications.userId,
            status: kycVerifications.status,
            profileName: users.displayName,
            verifiedName: kycVerifications.verifiedName,
            maskedIdNumber: kycVerifications.maskedIdNumber,
            attempt: kycVerifications.attempt,
            checks: kycVerifications.checks,
          })
          .from(kycVerifications)
          .innerJoin(users, eq(users.id, kycVerifications.userId))
          .where(eq(kycVerifications.id, id));
        if (!row) throw new DomainError("FORBIDDEN");
        return {
          kind,
          ...row,
          checks: safeChecks(row.checks),
          duplicates: await duplicates(row.userId),
        };
      }
      const [row] = await db
        .select({
          id: credentials.id,
          userId: credentials.userId,
          profileName: users.displayName,
          body: credentials.body,
          memberNumber: credentials.memberNumber,
          status: credentials.status,
          claimsPractisingLicence: credentials.claimsPractisingLicence,
          evidencePath: credentials.evidencePath,
        })
        .from(credentials)
        .innerJoin(users, eq(users.id, credentials.userId))
        .where(eq(credentials.id, id));
      if (!row) throw new DomainError("FORBIDDEN");
      return { kind, ...row };
    },
    async service(adminId: string, id: string) {
      await requireAdmin("moderation", adminId, db);
      z.uuid().parse(id);
      const [row] = await db
        .select({
          id: services.id,
          freelancerId: services.freelancerId,
          title: services.title,
          description: services.description,
          status: services.status,
          categoryId: services.categoryId,
          subcategoryId: services.subcategoryId,
          gallery: services.gallery,
          tiers: services.tiers,
          requirements: services.requirements,
          moderation: services.moderation,
          tags: services.tags,
        })
        .from(services)
        .where(eq(services.id, id));
      if (!row) throw new DomainError("FORBIDDEN");
      return row;
    },
  };
}

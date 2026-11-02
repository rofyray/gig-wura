import "server-only";
import { and, desc, eq, gte, lte, or, sql, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  getDatabase,
  jobs,
  jobInvites,
  users,
  templates,
  subcategories,
  freelancerProfiles,
  proposalAllowances,
  proposals,
  type Transaction,
} from "@gigwura/db";
import {
  contract_type,
  ghana_region,
  language_code,
} from "@gigwura/shared/enums";
import { activeUser, jobConfig, monthPeriod, ownedJob } from "./common";
import { clock } from "../clock";

export const jobQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  category: z.string().max(100).optional(),
  contractType: z.enum(contract_type).optional(),
  region: z.enum(ghana_region).optional(),
  language: z.enum(language_code).optional(),
  minBudget: z.coerce.number().int().nonnegative().optional(),
  maxBudget: z.coerce.number().int().nonnegative().optional(),
  sort: z.enum(["newest", "budget"]).default("newest"),
});
const snapshot = z.object({
  display_name: z.string().max(120),
  region: z.string().nullable().optional(),
  verified_phone: z.boolean().optional(),
  verified_payment: z.boolean().optional(),
});
export function publicJob(job: typeof jobs.$inferSelect) {
  const client = snapshot.safeParse(job.clientSnapshot);
  return {
    id: job.id,
    title: job.title,
    description: job.description,
    categoryId: job.categoryId,
    subcategoryId: job.subcategoryId,
    skills: job.skills ?? [],
    contractType: job.contractType,
    budgetKind: job.budgetKind,
    budgetMinPesewas: job.budgetMinPesewas,
    budgetMaxPesewas: job.budgetMaxPesewas,
    startBy: job.startBy,
    durationDays: job.durationDays,
    experienceLevel: job.experienceLevel,
    locationMode: job.locationMode,
    locationRegion: job.locationRegion,
    languagePrefs: job.languagePrefs ?? [],
    proposalCount: job.proposalCount,
    proposalCap: job.proposalCap,
    publishedAt: job.publishedAt,
    clientSnapshot: client.success ? client.data : null,
    activeClient:
      !!job.lastClientActivityAt &&
      job.lastClientActivityAt.getTime() >=
        clock.now().getTime() - 7 * 86400000,
  };
}
export async function listAvailableJobs(
  userId: string | null,
  raw: unknown,
  tx?: Transaction,
): Promise<(ReturnType<typeof publicJob> & { invited: boolean })[]> {
  if (!tx)
    return getDatabase().transaction((t) => listAvailableJobs(userId, raw, t));
  const input = jobQuerySchema.parse(raw);
  if (userId) await activeUser(tx, userId);
  const inviteIds = userId
    ? tx
        .select({ id: jobInvites.jobId })
        .from(jobInvites)
        .where(eq(jobInvites.freelancerId, userId))
    : undefined;
  const rows = await tx
    .select({
      job: jobs,
      invited: sql<boolean>`${userId ? sql`exists(select 1 from ${jobInvites} where ${jobInvites.jobId}=${jobs.id} and ${jobInvites.freelancerId}=${userId})` : sql`false`}`,
    })
    .from(jobs)
    .innerJoin(
      users,
      and(eq(users.id, jobs.clientId), eq(users.status, "active")),
    )
    .where(
      and(
        eq(jobs.status, "open"),
        or(
          eq(jobs.visibility, "public"),
          inviteIds ? inArray(jobs.id, inviteIds) : undefined,
        ),
        input.category ? eq(jobs.categoryId, input.category) : undefined,
        input.contractType
          ? eq(jobs.contractType, input.contractType)
          : undefined,
        input.region ? eq(jobs.locationRegion, input.region) : undefined,
        input.language
          ? sql`${input.language}=any(${jobs.languagePrefs})`
          : undefined,
        input.minBudget !== undefined
          ? gte(jobs.budgetMaxPesewas, input.minBudget)
          : undefined,
        input.maxBudget !== undefined
          ? lte(jobs.budgetMinPesewas, input.maxBudget)
          : undefined,
      ),
    )
    .orderBy(
      input.sort === "budget"
        ? desc(jobs.budgetMaxPesewas)
        : desc(jobs.publishedAt),
      desc(jobs.id),
    )
    .limit(25)
    .offset((input.page - 1) * 25);
  return rows.map(({ job, invited }) => ({ ...publicJob(job), invited }));
}
export async function getAvailableJob(
  jobId: string,
  userId: string | null,
  tx?: Transaction,
): Promise<(ReturnType<typeof publicJob> & { invited: boolean }) | null> {
  if (!tx)
    return getDatabase().transaction((t) => getAvailableJob(jobId, userId, t));
  if (!z.uuid().safeParse(jobId).success) return null;
  if (userId) await activeUser(tx, userId);
  const [job] = await tx
    .select({ job: jobs })
    .from(jobs)
    .innerJoin(
      users,
      and(eq(users.id, jobs.clientId), eq(users.status, "active")),
    )
    .where(and(eq(jobs.id, jobId), eq(jobs.status, "open")));
  if (!job) return null;
  const [invite] = userId
    ? await tx
        .select()
        .from(jobInvites)
        .where(
          and(eq(jobInvites.jobId, jobId), eq(jobInvites.freelancerId, userId)),
        )
    : [];
  if (job.job.visibility !== "public" && !invite) return null;
  return { ...publicJob(job.job), invited: !!invite };
}
export async function jobEditorData(tx: Transaction) {
  const taxonomy = await tx
    .select({
      id: subcategories.id,
      categoryId: subcategories.categoryId,
      nameKey: subcategories.nameKey,
    })
    .from(subcategories)
    .where(eq(subcategories.archived, false))
    .orderBy(subcategories.sortOrder)
    .limit(100);
  const starterTemplates = await tx
    .select()
    .from(templates)
    .where(eq(templates.kind, "job"))
    .limit(25);
  return { taxonomy, templates: starterTemplates, config: await jobConfig(tx) };
}
export async function myJobs(tx: Transaction, userId: string, page = 1) {
  await activeUser(tx, userId, "client");
  return tx
    .select()
    .from(jobs)
    .where(eq(jobs.clientId, userId))
    .orderBy(desc(jobs.createdAt), desc(jobs.id))
    .limit(25)
    .offset((z.number().int().min(1).max(10000).parse(page) - 1) * 25);
}
export async function clientJob(
  tx: Transaction,
  userId: string,
  jobId: string,
  tab = "all",
  page = 1,
) {
  const job = await ownedJob(tx, userId, jobId);
  const status = z.enum(["all", "shortlisted", "declined"]).parse(tab);
  const rows = await tx
    .select()
    .from(proposals)
    .where(
      and(
        eq(proposals.jobId, jobId),
        status === "all" ? undefined : eq(proposals.status, status),
      ),
    )
    .orderBy(desc(proposals.createdAt), desc(proposals.id))
    .limit(25)
    .offset((z.number().int().min(1).max(10000).parse(page) - 1) * 25);
  return { job, proposals: rows };
}
export async function proposalEligibility(
  tx: Transaction,
  userId: string,
  jobId: string,
) {
  const user = await activeUser(tx, userId);
  const config = await jobConfig(tx);
  const [profile] = await tx
    .select({ published: freelancerProfiles.published })
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, userId));
  const [allowance] = await tx
    .select()
    .from(proposalAllowances)
    .where(
      and(
        eq(proposalAllowances.userId, userId),
        eq(proposalAllowances.period, monthPeriod()),
      ),
    );
  const [existing] = await tx
    .select({ id: proposals.id })
    .from(proposals)
    .where(and(eq(proposals.jobId, jobId), eq(proposals.freelancerId, userId)));
  const [job] = await tx
    .select({ clientId: jobs.clientId })
    .from(jobs)
    .where(eq(jobs.id, jobId));
  return {
    approved:
      user.isFreelancer && !!profile?.published && job?.clientId !== userId,
    remaining:
      (allowance?.limit ?? config.limits.proposal_monthly_allowance) -
      (allowance?.used ?? 0),
    existingId: existing?.id ?? null,
    config,
  };
}
export async function myProposals(
  tx: Transaction,
  userId: string,
  tab = "active",
  page = 1,
) {
  await activeUser(tx, userId, "freelancer");
  const key = z.enum(["active", "shortlisted", "hired", "archived"]).parse(tab);
  const statuses = {
    active: ["submitted", "shortlisted"],
    shortlisted: ["shortlisted"],
    hired: ["hired"],
    archived: ["declined", "withdrawn", "closed"],
  } as const;
  return tx
    .select({ proposal: proposals, title: jobs.title, jobStatus: jobs.status })
    .from(proposals)
    .innerJoin(jobs, eq(jobs.id, proposals.jobId))
    .where(
      and(
        eq(proposals.freelancerId, userId),
        inArray(proposals.status, [...statuses[key]]),
      ),
    )
    .orderBy(desc(proposals.createdAt), desc(proposals.id))
    .limit(25)
    .offset((z.number().int().min(1).max(10000).parse(page) - 1) * 25);
}
export async function jobAttachmentList(
  tx: Transaction,
  userId: string,
  jobId: string,
) {
  const user = await activeUser(tx, userId);
  const [job] = await tx
    .select()
    .from(jobs)
    .where(eq(jobs.id, z.uuid().parse(jobId)));
  if (!job) return [];
  if (job.clientId !== user.id) {
    const visible = await getAvailableJob(jobId, userId, tx);
    const [profile] = await tx
      .select({ published: freelancerProfiles.published })
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, user.id));
    if (!visible || !profile?.published) return [];
  }
  return z
    .array(z.object({ name: z.string(), path: z.string() }))
    .parse(job.attachments);
}

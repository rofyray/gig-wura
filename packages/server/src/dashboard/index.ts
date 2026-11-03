import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  jobs,
  payments,
  receipts,
  milestones,
  freelancerProfiles,
  proposalAllowances,
  platformConfig,
} from "@gigwura/db";
import { z } from "zod";
import { listNeedsYou } from "../contracts/queries";
import { clock } from "../clock";
import {
  dashboardUser,
  type DashboardConnection,
  type DashboardMode,
} from "./access";
export { dashboardUser } from "./access";
export {
  currentEarningsPeriod,
  earningsPeriodSchema,
  earningsStatement,
  earningsSummary,
} from "./earnings";
export async function dashboardNeedsYou(
  userId: string,
  mode: DashboardMode,
  db: DashboardConnection = getDatabase(),
) {
  await dashboardUser(userId, db, mode);
  return listNeedsYou(userId, db, mode);
}
async function activeContracts(
  userId: string,
  mode: DashboardMode,
  db: DashboardConnection,
) {
  const rows =
    await db.execute(sql`select c.id,c.title,c.type,c.state,m.id as "milestoneId",m.title as "milestoneTitle",m.due_date as "dueAt",coalesce((select sum(a.balance_pesewas) from public.milestones held join public.ledger_accounts a on a.id='hold:'||held.id::text where held.contract_id=c.id),0) as "inSecurePay"
    from public.contracts c left join lateral (select id,title,due_date from public.milestones where contract_id=c.id and state not in ('released','refunded','cancelled') order by seq limit 1) m on true
    where ${mode === "client" ? sql`c.client_id=${userId}::uuid` : sql`c.freelancer_id=${userId}::uuid`} and c.state in ('active','paused','awaiting_requirements','in_dispute') order by c.updated_at desc,c.id limit 12`);
  return z
    .array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        type: z.enum(["milestones", "monthly"]),
        state: z.string(),
        milestoneId: z.uuid().nullable(),
        milestoneTitle: z.string().nullable(),
        dueAt: z.coerce.date().nullable(),
        inSecurePay: z.coerce.number().int().nonnegative().safe(),
      }),
    )
    .parse(rows);
}
export async function clientDashboard(
  userId: string,
  db: DashboardConnection = getDatabase(),
) {
  await dashboardUser(userId, db, "client");
  const [contracts, myJobs, recentPayments] = await Promise.all([
    activeContracts(userId, "client", db),
    db
      .select({
        id: jobs.id,
        title: jobs.title,
        status: jobs.status,
        proposalCount: jobs.proposalCount,
      })
      .from(jobs)
      .where(eq(jobs.clientId, userId))
      .orderBy(desc(jobs.updatedAt), desc(jobs.id))
      .limit(6),
    db
      .select({
        id: payments.id,
        title: milestones.title,
        status: payments.status,
        amount: payments.totalPesewas,
        createdAt: payments.createdAt,
        receiptId: receipts.id,
      })
      .from(payments)
      .innerJoin(milestones, eq(milestones.id, payments.milestoneId))
      .leftJoin(
        receipts,
        and(
          eq(receipts.paymentId, payments.id),
          eq(receipts.kind, "payment"),
          eq(receipts.userId, userId),
        ),
      )
      .where(eq(payments.clientId, userId))
      .orderBy(desc(payments.createdAt), desc(payments.id))
      .limit(6),
  ]);
  return { contracts, jobs: myJobs, payments: recentPayments };
}
export async function freelancerDashboard(
  userId: string,
  db: DashboardConnection = getDatabase(),
) {
  await dashboardUser(userId, db, "freelancer");
  const period = clock.now().toISOString().slice(0, 7);
  const [contracts, profiles, allowances, configs, wallets] = await Promise.all(
    [
      activeContracts(userId, "freelancer", db),
      db
        .select({
          applicationStatus: freelancerProfiles.applicationStatus,
          kycStatus: freelancerProfiles.kycStatus,
        })
        .from(freelancerProfiles)
        .where(eq(freelancerProfiles.userId, userId)),
      db
        .select({
          used: proposalAllowances.used,
          limit: proposalAllowances.limit,
        })
        .from(proposalAllowances)
        .where(
          and(
            eq(proposalAllowances.userId, userId),
            eq(proposalAllowances.period, period),
          ),
        ),
      db
        .select({ limits: platformConfig.limits })
        .from(platformConfig)
        .where(eq(platformConfig.id, 1)),
      db.execute(
        sql`select in_securepay_pesewas as "inSecurePay",clearing_pesewas as clearing,available_pesewas as available from public.wallets where user_id=${userId}::uuid`,
      ),
    ],
  );
  const limit = z
    .object({ proposal_monthly_allowance: z.number().int().nonnegative() })
    .parse(configs[0]?.limits).proposal_monthly_allowance;
  return {
    contracts,
    profile: profiles[0] ?? {
      applicationStatus: "draft" as const,
      kycStatus: "none" as const,
    },
    allowance: allowances[0] ?? { used: 0, limit },
    wallet: z
      .object({
        inSecurePay: z.coerce.number().int().nonnegative().safe(),
        clearing: z.coerce.number().int().nonnegative().safe(),
        available: z.coerce.number().int().nonnegative().safe(),
      })
      .parse(wallets[0] ?? { inSecurePay: 0, clearing: 0, available: 0 }),
  };
}

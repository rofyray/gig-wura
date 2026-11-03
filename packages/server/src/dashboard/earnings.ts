import "server-only";
import { sql } from "drizzle-orm";
import { getDatabase } from "@gigwura/db";
import { z } from "zod";
import { DomainError } from "@gigwura/shared/errors";
import { clock } from "../clock";
import { dashboardUser, type DashboardConnection } from "./access";
const money = z.coerce.number().int().nonnegative().safe();
export const earningsPeriodSchema = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .refine((value) => value.from <= value.to);
export type EarningsPeriod = z.infer<typeof earningsPeriodSchema>;
export function currentEarningsPeriod(now = clock.now()): EarningsPeriod {
  return {
    from: `${now.toISOString().slice(0, 7)}-01`,
    to: now.toISOString().slice(0, 10),
  };
}
export function periodBounds(raw: unknown) {
  const parsed = earningsPeriodSchema.safeParse(raw);
  if (!parsed.success) throw new DomainError("VALIDATION");
  return {
    ...parsed.data,
    start: new Date(`${parsed.data.from}T00:00:00.000Z`),
    end: new Date(
      new Date(`${parsed.data.to}T00:00:00.000Z`).getTime() + 86400000,
    ),
  };
}
// Release postings are the earnings authority, including partial dispute releases.
// Categories come from the contract's originating service, job or concierge request.
function releaseRows(userId: string) {
  return sql`select t.id,t.created_at as "releasedAt",c.id as "contractId",c.title as "contractTitle",m.id as "milestoneId",m.title as "milestoneTitle",c.client_id as "clientId",u.display_name as "clientName",coalesce(s.category_id,j.category_id,cr.category_id) as "categoryId",a.gross,a.fee,a.net
   from public.ledger_transactions t
   join public.milestones m on m.id::text=t.refs->>'milestoneId'
   join public.contracts c on c.id=m.contract_id
   join public.users u on u.id=c.client_id
   left join public.services s on s.id=c.service_id
   left join public.jobs j on j.id=c.job_id
   left join public.offers o on o.id=c.offer_id
   left join public.concierge_requests cr on cr.id=o.concierge_request_id
   cross join lateral (select coalesce(sum(p.debit_pesewas-p.credit_pesewas) filter(where p.account_id='hold:'||m.id::text),0) as gross,coalesce(sum(p.credit_pesewas-p.debit_pesewas) filter(where p.account_id='revenue:platform_fee'),0) as fee,coalesce(sum(p.credit_pesewas-p.debit_pesewas) filter(where p.account_id='wallet:'||${userId}||':clearing'),0) as net from public.ledger_postings p where p.transaction_id=t.id) a
   where t.type='release' and c.freelancer_id=${userId}::uuid`;
}
const statementRow = z.object({
  id: z.uuid(),
  releasedAt: z.coerce.date(),
  contractId: z.uuid(),
  contractTitle: z.string(),
  milestoneId: z.uuid(),
  milestoneTitle: z.string(),
  clientId: z.uuid(),
  clientName: z.string(),
  categoryId: z.string().nullable(),
  gross: money,
  fee: money,
  net: money,
});
export type EarningsRow = z.infer<typeof statementRow>;
export async function earningsStatement(
  userId: string,
  raw: unknown,
  db: DashboardConnection = getDatabase(),
) {
  await dashboardUser(userId, db, "freelancer");
  const bounds = periodBounds(raw);
  const rows = await db.execute(
    sql`with earnings as (${releaseRows(userId)}) select * from earnings where "releasedAt">=${bounds.start.toISOString()}::timestamptz and "releasedAt"<${bounds.end.toISOString()}::timestamptz order by "releasedAt",id limit 10001`,
  );
  if (rows.length > 10000) throw new DomainError("VALIDATION");
  return z.array(statementRow).parse(rows);
}
export async function earningsSummary(
  userId: string,
  raw: unknown,
  db: DashboardConnection = getDatabase(),
) {
  await dashboardUser(userId, db, "freelancer");
  const bounds = periodBounds(raw),
    now = clock.now(),
    month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    previous = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
    ),
    next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const [totals, byClient, byCategory] = await Promise.all([
    db.execute(
      sql`with earnings as (${releaseRows(userId)}) select coalesce(sum(net),0) lifetime,coalesce(sum(net) filter(where "releasedAt">=${month.toISOString()}::timestamptz and "releasedAt"<${next.toISOString()}::timestamptz),0) as "thisMonth",coalesce(sum(net) filter(where "releasedAt">=${previous.toISOString()}::timestamptz and "releasedAt"<${month.toISOString()}::timestamptz),0) as "lastMonth",coalesce(sum(gross) filter(where "releasedAt">=${bounds.start.toISOString()}::timestamptz and "releasedAt"<${bounds.end.toISOString()}::timestamptz),0) gross,coalesce(sum(fee) filter(where "releasedAt">=${bounds.start.toISOString()}::timestamptz and "releasedAt"<${bounds.end.toISOString()}::timestamptz),0) fee,coalesce(sum(net) filter(where "releasedAt">=${bounds.start.toISOString()}::timestamptz and "releasedAt"<${bounds.end.toISOString()}::timestamptz),0) net from earnings`,
    ),
    db.execute(
      sql`with earnings as (${releaseRows(userId)}) select "clientId" id,"clientName" name,sum(gross) gross,sum(fee) fee,sum(net) net from earnings where "releasedAt">=${bounds.start.toISOString()}::timestamptz and "releasedAt"<${bounds.end.toISOString()}::timestamptz group by "clientId","clientName" order by net desc,"clientId"`,
    ),
    db.execute(
      sql`with earnings as (${releaseRows(userId)}) select "categoryId" id,sum(gross) gross,sum(fee) fee,sum(net) net from earnings where "releasedAt">=${bounds.start.toISOString()}::timestamptz and "releasedAt"<${bounds.end.toISOString()}::timestamptz group by "categoryId" order by net desc,"categoryId"`,
    ),
  ]);
  return {
    period: { from: bounds.from, to: bounds.to },
    totals: z
      .object({
        lifetime: money,
        thisMonth: money,
        lastMonth: money,
        gross: money,
        fee: money,
        net: money,
      })
      .parse(totals[0]),
    byClient: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string(),
          gross: money,
          fee: money,
          net: money,
        }),
      )
      .parse(byClient),
    byCategory: z
      .array(
        z.object({
          id: z.string().nullable(),
          gross: money,
          fee: money,
          net: money,
        }),
      )
      .parse(byCategory),
  };
}

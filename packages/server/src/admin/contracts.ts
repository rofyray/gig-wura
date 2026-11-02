import "server-only";
import { z } from "zod";
import { and, eq, sql, desc } from "drizzle-orm";
import {
  getDatabase,
  contracts,
  milestones,
  payments,
  contractActivity,
  conversations,
  messages,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { adminAction } from "./action";
import { requireAdmin } from "./context";
import { queryPage, optionalQuery } from "./query";
export const contractSearchSchema = z.object({
  query: z.string().trim().max(120).default(""),
  id: optionalQuery(z.uuid()),
  page: queryPage,
  messagePage: queryPage,
});
export function createAdminContracts(
  db: Database | Transaction = getDatabase(),
) {
  return {
    async search(adminId: string, raw: unknown) {
      await requireAdmin("support", adminId, db);
      const q = contractSearchSchema.parse(raw);
      if (!q.query) return [];
      const term = `%${q.query.replace(/[\\%_]/g, "\\$&")}%`;
      // Lookup uses immutable attempt references; accounting views intentionally exclude undone allocations.
      return db.execute<{
        id: string;
        title: string;
        state: string;
        createdAt: Date;
      }>(
        sql`select c.id,c.title,c.state,c.created_at as "createdAt" from public.contracts c where c.id::text=${q.query} or c.client_id::text=${q.query} or c.freelancer_id::text=${q.query} or exists(select 1 from public.users u where u.id in (c.client_id,c.freelancer_id) and (u.display_name ilike ${term} or u.email ilike ${term})) or exists(select 1 from public.payments p where p.contract_id=c.id and p.reference=${q.query}) or exists(select 1 from public.ledger_transactions t cross join lateral jsonb_array_elements(coalesce((t.refs->>'allocations')::jsonb,'[]'::jsonb)) a join public.clearing_items ci on ci.id::text=a->>'clearingItemId' where t.type='payout_init' and t.refs->>'reference'=${q.query} and ci.contract_id=c.id) order by c.created_at desc,c.id limit 26 offset ${(q.page - 1) * 25}`,
      );
    },
    detail: adminAction(
      "support",
      z.object({ id: z.uuid(), messagePage: queryPage }),
      async (input, { tx }) => {
        const [contract] = await tx
          .select({
            id: contracts.id,
            title: contracts.title,
            description: contracts.description,
            state: contracts.state,
            clientId: contracts.clientId,
            freelancerId: contracts.freelancerId,
            valuePesewas: contracts.valuePesewas,
            fundedPesewas: contracts.fundedPesewas,
            releasedPesewas: contracts.releasedPesewas,
            refundedPesewas: contracts.refundedPesewas,
          })
          .from(contracts)
          .where(eq(contracts.id, input.id));
        if (!contract) throw new DomainError("FORBIDDEN");
        const stages = await tx
          .select({
            id: milestones.id,
            title: milestones.title,
            state: milestones.state,
            amountPesewas: milestones.amountPesewas,
            fundedAt: milestones.fundedAt,
            releasedAt: milestones.releasedAt,
          })
          .from(milestones)
          .where(eq(milestones.contractId, input.id))
          .orderBy(milestones.seq);
        const funding = await tx
          .select({
            id: payments.id,
            reference: payments.reference,
            status: payments.status,
            amountPesewas: payments.amountPesewas,
          })
          .from(payments)
          .where(eq(payments.contractId, input.id))
          .orderBy(desc(payments.createdAt));
        const ledger = await tx.execute<{
          id: string;
          type: string;
          milestoneId: string | null;
          accountId: string;
          debit: number;
          credit: number;
        }>(
          sql`select p.id,t.type,t.refs->>'milestoneId' as "milestoneId",p.account_id as "accountId",p.debit_pesewas::float8 as debit,p.credit_pesewas::float8 as credit from public.ledger_transactions t join public.ledger_postings p on p.transaction_id=t.id where t.refs->>'contractId'=${input.id} or t.refs->>'milestoneId' in(select id::text from public.milestones where contract_id=${input.id}::uuid) order by t.created_at,p.id limit 500`,
        );
        const activity = await tx
          .select({
            id: contractActivity.id,
            type: contractActivity.type,
            createdAt: contractActivity.createdAt,
            actorName: users.displayName,
            payload: contractActivity.payload,
          })
          .from(contractActivity)
          .leftJoin(users, eq(users.id, contractActivity.actorId))
          .where(eq(contractActivity.contractId, input.id))
          .orderBy(desc(contractActivity.createdAt))
          .limit(100);
        const history = await tx
          .select({
            id: messages.id,
            body: messages.body,
            sender: users.displayName,
            createdAt: messages.createdAt,
          })
          .from(messages)
          .innerJoin(
            conversations,
            and(
              eq(conversations.id, messages.conversationId),
              eq(conversations.contractId, input.id),
            ),
          )
          .leftJoin(users, eq(users.id, messages.senderId))
          .orderBy(desc(messages.createdAt), desc(messages.id))
          .limit(101)
          .offset((input.messagePage - 1) * 100);
        return {
          result: {
            contract,
            milestones: stages,
            payments: funding,
            ledger,
            activity: activity.map(({ payload, ...row }) => {
              const value = z
                .object({
                  title: z.string().optional(),
                  amount: z.number().optional(),
                  name: z.string().optional(),
                })
                .safeParse(payload);
              return { ...row, ...(value.success ? value.data : {}) };
            }),
            messages: history.slice(0, 100).reverse(),
            hasMoreMessages: history.length > 100,
          },
          audit: {
            action: "viewed_conversation",
            target: { table: "contracts", id: input.id },
            after: { messagePage: input.messagePage, readOnly: true },
          },
        };
      },
      { db },
    ),
  };
}

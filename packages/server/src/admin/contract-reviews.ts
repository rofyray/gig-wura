import "server-only";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import {
  auditLogs,
  contracts,
  safetyEvents,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { adminAction } from "./action";
import { requireAdmin } from "./context";
import { queryPage } from "./query";
export const contractReviewQuery = z.object({ page: queryPage });
const completedAction = "admin.contract.suspension_review";
export function createAdminContractReviews(
  db: Database | Transaction = getDatabase(),
) {
  return {
    async list(adminId: string, raw: unknown) {
      await requireAdmin("support", adminId, db);
      const { page } = contractReviewQuery.parse(raw);
      return db.execute<{
        id: string;
        contractId: string;
        title: string;
        state: string;
        userId: string;
        displayName: string;
        userStatus: string;
        createdAt: Date;
      }>(sql`
        select e.id,c.id as "contractId",c.title,c.state,e.user_id as "userId",u.display_name as "displayName",u.status as "userStatus",e.created_at as "createdAt"
        from public.safety_events e join public.contracts c on c.id::text=e.refs->>'contractId' and e.user_id in(c.client_id,c.freelancer_id) join public.users u on u.id=e.user_id
        where e.detail->>'reason'='account_suspended_contract_review' and not exists(select 1 from public.audit_logs a where a.target_table='safety_events' and a.target_id=e.id::text and a.action=${completedAction})
        order by e.created_at,e.id limit 26 offset ${(page - 1) * 25}`);
    },
    complete: adminAction(
      "support",
      z.strictObject({
        id: z.uuid(),
        reason: z.string().trim().min(20).max(500),
        confirmed: z.literal(true),
      }),
      async (input, { tx }) => {
        // Lock the immutable source event so concurrent acknowledgements cannot both commit.
        const [event] = await tx
          .select({
            id: safetyEvents.id,
            userId: safetyEvents.userId,
            refs: safetyEvents.refs,
            detail: safetyEvents.detail,
          })
          .from(safetyEvents)
          .where(eq(safetyEvents.id, input.id))
          .for("update");
        const detail = z
          .object({ reason: z.literal("account_suspended_contract_review") })
          .safeParse(event?.detail);
        const refs = z.object({ contractId: z.uuid() }).safeParse(event?.refs);
        if (!event || !detail.success || !refs.success)
          throw new DomainError("FORBIDDEN");
        const [contract] = await tx
          .select({
            id: contracts.id,
            clientId: contracts.clientId,
            freelancerId: contracts.freelancerId,
            state: contracts.state,
          })
          .from(contracts)
          .where(eq(contracts.id, refs.data.contractId));
        if (
          !contract ||
          ![contract.clientId, contract.freelancerId].includes(
            event.userId ?? "",
          )
        )
          throw new DomainError("FORBIDDEN");
        const [prior] = await tx
          .select({ id: auditLogs.id })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.targetTable, "safety_events"),
              eq(auditLogs.targetId, input.id),
              eq(auditLogs.action, completedAction),
            ),
          )
          .limit(1);
        if (prior) throw new DomainError("ILLEGAL_TRANSITION");
        return {
          result: { id: input.id, contractId: contract.id },
          audit: {
            action: completedAction,
            target: { table: "safety_events", id: input.id },
            after: {
              contractId: contract.id,
              userId: event.userId,
              contractState: contract.state,
              reviewed: true,
            },
          },
        };
      },
      { db, requireReason: true },
    ),
  };
}

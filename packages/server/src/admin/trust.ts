import "server-only";
import { z } from "zod";
import { eq, and, sql, desc } from "drizzle-orm";
import {
  getDatabase,
  reports,
  users,
  freelancerProfiles,
  services,
  jobs,
  reviews,
  disputes,
  contracts,
  milestones,
  messages,
  conversations,
  deliveries,
  contractActivity,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { adminAction } from "./action";
import { requireAdmin } from "./context";
import { assertMoneyConfirmation } from "./payments";
import { queryPage } from "./query";
import { handleReportInTx } from "../trust/index";
import { decideDisputeInTx } from "../disputes/index";
export interface AdminTrustAdapter {
  handleReport(
    tx: Transaction,
    adminId: string,
    input: { id: string; action: string; reason: string },
  ): Promise<unknown>;
  decideDispute(
    tx: Transaction,
    adminId: string,
    input: {
      id: string;
      freelancerAmountPesewas: number;
      clientAmountPesewas: number;
      refundProcessingFee: boolean;
      rationale: string;
    },
  ): Promise<unknown>;
}
const reportInput = z.strictObject({
  id: z.uuid(),
  action: z.enum([
    "dismiss",
    "hide_review",
    "unpublish_service",
    "close_job",
    "restrict_messaging",
    "suspend_user",
    "note",
  ]),
  reason: z.string().trim().min(10).max(2000),
});
const disputeInput = z.strictObject({
  id: z.uuid(),
  freelancerAmountPesewas: z.number().int().nonnegative().safe(),
  clientAmountPesewas: z.number().int().nonnegative().safe(),
  refundProcessingFee: z.boolean(),
  rationale: z.string().trim().min(50).max(4000),
  reason: z.string().trim().min(10).max(2000),
  confirmation: z.string().max(40),
});
const trustAdapter: AdminTrustAdapter = {
  handleReport: handleReportInTx,
  decideDispute: decideDisputeInTx,
};
export function createAdminTrust(
  adapter: AdminTrustAdapter = trustAdapter,
  db: Database | Transaction = getDatabase(),
) {
  return {
    report: adminAction(
      ["support", "moderation"],
      z.object({ id: z.uuid() }),
      async ({ id }, { tx, scopes }) => {
        const [report] = await tx
          .select()
          .from(reports)
          .where(eq(reports.id, id));
        if (!report) throw new DomainError("FORBIDDEN");
        const grouped = await tx
          .select({
            id: reports.id,
            reasonCode: reports.reasonCode,
            details: reports.details,
            status: reports.status,
            createdAt: reports.createdAt,
          })
          .from(reports)
          .where(
            and(
              eq(reports.targetType, report.targetType),
              eq(reports.targetId, report.targetId),
            ),
          )
          .orderBy(reports.createdAt)
          .limit(100);
        let preview: { title: string; body: string | null } | null = null;
        if (report.targetType === "user") {
          const [target] = await tx
            .select({ title: users.displayName, body: freelancerProfiles.bio })
            .from(users)
            .leftJoin(
              freelancerProfiles,
              eq(freelancerProfiles.userId, users.id),
            )
            .where(eq(users.id, report.targetId));
          preview = target ?? null;
        } else if (report.targetType === "service") {
          const [target] = await tx
            .select({ title: services.title, body: services.description })
            .from(services)
            .where(eq(services.id, report.targetId));
          preview = target ?? null;
        } else if (report.targetType === "job") {
          const [target] = await tx
            .select({ title: jobs.title, body: jobs.description })
            .from(jobs)
            .where(eq(jobs.id, report.targetId));
          preview = target ?? null;
        } else if (report.targetType === "review") {
          const [target] = await tx
            .select({ title: users.displayName, body: reviews.text })
            .from(reviews)
            .innerJoin(users, eq(users.id, reviews.reviewerId))
            .where(eq(reviews.id, report.targetId));
          preview = target ?? null;
        }
        let context: { id: string; body: string | null; createdAt: Date }[] =
          [];
        if (report.targetType === "message") {
          const [target] = await tx
            .select()
            .from(messages)
            .where(eq(messages.id, report.targetId));
          if (target)
            context = await tx
              .select({
                id: messages.id,
                body: messages.body,
                createdAt: messages.createdAt,
              })
              .from(messages)
              .where(
                and(
                  eq(messages.conversationId, target.conversationId),
                  sql`(${messages.createdAt},${messages.id})<=(${target.createdAt},${target.id}::uuid)`,
                ),
              )
              .orderBy(desc(messages.createdAt), desc(messages.id))
              .limit(6);
        }
        return {
          result: {
            id: report.id,
            actorScopes: scopes,
            targetType: report.targetType,
            targetId: report.targetId,
            status: report.status,
            reports: grouped,
            preview,
            context: context.reverse(),
            actionsAvailable: !!adapter,
          },
          audit: {
            action:
              report.targetType === "message"
                ? "viewed_conversation_context"
                : "admin.report.view",
            target: { table: "reports", id },
            after: { contextCount: context.length },
          },
        };
      },
      { db },
    ),
    async dispute(adminId: string, id: string, rawMessagePage: unknown = 1) {
      await requireAdmin("support", adminId, db);
      z.uuid().parse(id);
      const messagePage = queryPage.parse(rawMessagePage);
      return db.transaction(async (tx) => {
        const actor = await requireAdmin("support", adminId, tx);
        const [row] = await tx
          .select({
            id: disputes.id,
            contractId: disputes.contractId,
            milestoneId: disputes.milestoneId,
            state: disputes.state,
            openedBy: disputes.openedBy,
            againstId: disputes.againstId,
            openedByName: sql<string>`(select display_name from public.users where id=${disputes.openedBy})`,
            againstName: sql<string>`(select display_name from public.users where id=${disputes.againstId})`,
            decision: disputes.decision,
            processingFeePesewas:
              sql<number>`coalesce((select p.processing_fee_pesewas from public.payments p where p.id=${milestones.paymentId} and p.status='success' and not exists (select 1 from public.ledger_transactions t where t.type='refund_init' and t.refs->>'paymentId'=p.id::text and (t.refs->>'processingFee')::bigint>0 and not exists (select 1 from public.ledger_transactions undo where undo.idempotency_key='refund_failed:'||(t.refs->>'refundId')))),0)`.mapWith(
                Number,
              ),
            statement: disputes.statement,
            response: disputes.response,
            evidence: disputes.evidence,
            amountPesewas: disputes.amountPesewas,
            targetDecisionAt: disputes.targetDecisionAt,
            title: contracts.title,
            platformFeeBps: contracts.platformFeeBps,
            milestoneTitle: milestones.title,
          })
          .from(disputes)
          .innerJoin(contracts, eq(contracts.id, disputes.contractId))
          .innerJoin(milestones, eq(milestones.id, disputes.milestoneId))
          .where(eq(disputes.id, id));
        if (!row) throw new DomainError("FORBIDDEN");
        const work = await tx
          .select({
            id: deliveries.id,
            message: deliveries.message,
            attachments: deliveries.files,
            createdAt: deliveries.createdAt,
          })
          .from(deliveries)
          .where(eq(deliveries.milestoneId, row.milestoneId))
          .orderBy(deliveries.createdAt);
        const history = await tx
          .select({
            id: messages.id,
            body: messages.body,
            createdAt: messages.createdAt,
          })
          .from(messages)
          .innerJoin(
            conversations,
            and(
              eq(conversations.id, messages.conversationId),
              eq(conversations.contractId, row.contractId),
            ),
          )
          .orderBy(desc(messages.createdAt), desc(messages.id))
          .limit(101)
          .offset((messagePage - 1) * 100);
        const activity = await tx
          .select({
            id: contractActivity.id,
            type: contractActivity.type,
            actorName: users.displayName,
            payload: contractActivity.payload,
            createdAt: contractActivity.createdAt,
          })
          .from(contractActivity)
          .leftJoin(users, eq(users.id, contractActivity.actorId))
          .where(eq(contractActivity.contractId, row.contractId))
          .orderBy(desc(contractActivity.createdAt))
          .limit(100);
        const { writeAudit } = await import("./action");
        await writeAudit(
          tx,
          actor,
          "viewed_conversation",
          { table: "disputes", id },
          null,
          { contractId: row.contractId, messagePage },
          "",
        );
        return {
          ...row,
          actorScopes: actor.scopes,
          deliveries: work,
          messages: history.slice(0, 100).reverse(),
          hasMoreMessages: history.length > 100,
          activity: activity.map(({ payload, ...event }) => {
            const safe = z
              .object({
                title: z.string().optional(),
                name: z.string().optional(),
                amount: z.number().optional(),
              })
              .safeParse(payload);
            return { ...event, ...(safe.success ? safe.data : {}) };
          }),
          actionsAvailable: !!adapter,
        };
      });
    },
    handleReport: adminAction(
      ["support", "moderation"],
      reportInput,
      async (input, { tx, adminId }) => {
        if (!adapter) throw new DomainError("VALIDATION");
        const result = await adapter.handleReport(tx, adminId, input);
        return {
          result,
          audit: {
            action: "admin.report.handle",
            target: { table: "reports", id: input.id },
            after: { action: input.action },
          },
        };
      },
      { db, requireReason: true },
    ),
    decideDispute: adminAction(
      "support",
      disputeInput,
      async (input, { tx, adminId }) => {
        if (!adapter) throw new DomainError("VALIDATION");
        const [row] = await tx
          .select({ amount: disputes.amountPesewas })
          .from(disputes)
          .where(eq(disputes.id, input.id));
        if (
          !row ||
          input.freelancerAmountPesewas + input.clientAmountPesewas !==
            row.amount
        )
          throw new DomainError("VALIDATION");
        assertMoneyConfirmation(row.amount, input.confirmation);
        const result = await adapter.decideDispute(tx, adminId, {
          id: input.id,
          freelancerAmountPesewas: input.freelancerAmountPesewas,
          clientAmountPesewas: input.clientAmountPesewas,
          refundProcessingFee: input.refundProcessingFee,
          rationale: input.rationale,
        });
        return {
          result,
          audit: {
            action: "admin.dispute.decide",
            target: { table: "disputes", id: input.id },
            after: {
              freelancerAmountPesewas: input.freelancerAmountPesewas,
              clientAmountPesewas: input.clientAmountPesewas,
              refundProcessingFee: input.refundProcessingFee,
            },
          },
        };
      },
      { db, requireReason: true },
    ),
  };
}

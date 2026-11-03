import "server-only";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import {
  getDatabase,
  payments,
  ledgerTransactions,
  auditLogs,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { configuredPaystack, type PaystackClient } from "../paystack/client";
import { applyVerifiedCharge } from "../securepay/funding";
import {
  verifiedUnmatchedRefunds,
  settleUnmatchedRefundInTx,
} from "../securepay/suspense";
import { lockContract } from "../contracts/common";
import { requireAdmin } from "./context";
import { writeAudit } from "./action";
import { assertMoneyConfirmation } from "./payments";
import { optionalQuery, queryPage } from "./query";
export const flaggedQuery = z.object({
  page: queryPage,
  id: optionalQuery(z.uuid()),
  kind: z.enum(["event", "orphan"]).default("event"),
});
const targetSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["event", "orphan"]),
});
const resolveSchema = targetSchema
  .extend({
    reason: z.string().trim().min(10).max(1000),
    confirmation: z.string().max(40).default(""),
  })
  .strict();
export type FlaggedPayment = {
  id: string;
  kind: "event" | "orphan";
  reason:
    | "charge_mismatch"
    | "unmatched_charge"
    | "unmatched_currency_or_fee"
    | "orphan_payment";
  reference: string;
  amount: number;
  createdAt: string;
};
const targets = sql`
  select e.id,'event'::text as kind,e.detail->>'reason' as reason,e.refs->>'reference' as reference,
    coalesce(p.total_pesewas,(select sum(lp.credit_pesewas-lp.debit_pesewas) from ledger_transactions lt join ledger_postings lp on lp.transaction_id=lt.id where lt.idempotency_key='fund:unmatched:'||(e.refs->>'reference') and lp.account_id='suspense:unmatched'),0)::bigint as amount,e.created_at
  from safety_events e left join payments p on p.reference=e.refs->>'reference'
  where e.type='payment_anomaly' and e.detail->>'reason' in ('charge_mismatch','unmatched_charge','unmatched_currency_or_fee')
  union all
  select p.id,'orphan'::text,'orphan_payment'::text,p.reference,p.total_pesewas,p.created_at
  from payments p where exists(select 1 from ledger_transactions lt where lt.idempotency_key='fund:'||p.id::text and lt.refs->>'orphan'='1')`;
async function readTarget(
  db: Database | Transaction,
  id: string,
  kind: string,
) {
  const [row] = await db.execute<
    Omit<FlaggedPayment, "createdAt" | "amount"> & {
      amount: string;
      created_at: Date;
    }
  >(
    sql`select * from (${targets}) q where q.id=${id}::uuid and q.kind=${kind}`,
  );
  if (!row) throw new DomainError("FORBIDDEN");
  return {
    ...row,
    amount: Number(row.amount),
    createdAt: new Date(row.created_at).toISOString(),
  };
}
async function alreadyResolved(
  tx: Database | Transaction,
  id: string,
  kind: string,
) {
  const [row] = await tx.select({ id: auditLogs.id }).from(auditLogs).where(sql`
    ${auditLogs.action}='admin.flagged.resolve' and ${auditLogs.targetId}=${id}
    and ${auditLogs.targetTable}=${kind === "event" ? "safety_events" : "payments"}`);
  return !!row;
}
async function settledPayment(tx: Transaction, paymentId: string) {
  const [journal] = await tx
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, `fund:${paymentId}`));
  if (!journal) return false;
  if ((journal.refs as Record<string, unknown>).orphan !== 1) return true;
  // Terminal status alone is insufficient: every processed refund must have its journal.
  const [row] = await tx.execute<{ total: string; refunded: string }>(sql`
    select p.total_pesewas::text as total,coalesce(sum(r.amount_pesewas) filter(where r.status='processed' and exists(
      select 1 from ledger_transactions lt where lt.idempotency_key='refund_processed:'||r.id::text)),0)::text as refunded
    from payments p left join refunds r on r.payment_id=p.id where p.id=${paymentId}::uuid group by p.id`);
  return !!row && Number(row.refunded) === Number(row.total);
}
export function createAdminFlaggedPayments(
  db: Database | Transaction = getDatabase(),
  provider: PaystackClient = configuredPaystack(),
) {
  return {
    async list(adminId: string, raw: unknown) {
      await requireAdmin("finance", adminId, db);
      const q = flaggedQuery.parse(raw);
      const rows = await db.execute<
        Omit<FlaggedPayment, "createdAt" | "amount"> & {
          amount: string;
          created_at: Date;
        }
      >(sql`
        select * from (${targets}) q where not exists(select 1 from audit_logs a
          where a.action='admin.flagged.resolve' and a.target_id=q.id::text and a.target_table=case when q.kind='event' then 'safety_events' else 'payments' end)
        order by q.created_at,q.id limit 26 offset ${(q.page - 1) * 25}`);
      return rows.map((r) => ({
        ...r,
        amount: Number(r.amount),
        createdAt: new Date(r.created_at).toISOString(),
      }));
    },
    async details(adminId: string, raw: unknown) {
      await requireAdmin("finance", adminId, db);
      const input = targetSchema.parse(raw),
        row = await readTarget(db, input.id, input.kind);
      let amount = row.amount;
      if (amount === 0) {
        try {
          const charge = await provider.verify(row.reference);
          if (
            charge.reference === row.reference &&
            charge.status === "success" &&
            charge.currency === "GHS"
          )
            amount = charge.amount;
        } catch {
          /* Keep provider outages visible without hiding the flagged charge. */
        }
      }
      return {
        ...row,
        amount,
        resolved: await alreadyResolved(db, row.id, row.kind),
      };
    },
    async resolve(adminId: string, raw: unknown) {
      await requireAdmin("finance", adminId, db);
      const parsed = resolveSchema.safeParse(raw);
      if (!parsed.success) throw new DomainError("VALIDATION");
      const input = parsed.data,
        target = await readTarget(db, input.id, input.kind);
      if (await alreadyResolved(db, input.id, input.kind))
        return { resolved: true };
      const charge = await provider.verify(target.reference);
      if (
        charge.reference !== target.reference ||
        charge.status !== "success" ||
        charge.currency !== "GHS" ||
        charge.fees > charge.amount
      )
        throw new DomainError("PAYMENT_MISMATCH");
      const evidence = [
        "unmatched_charge",
        "unmatched_currency_or_fee",
      ].includes(target.reason)
        ? await verifiedUnmatchedRefunds(provider, charge)
        : null;
      return db.transaction(async (tx) => {
        const actor = await requireAdmin("finance", adminId, tx);
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`flagged:${input.kind}:${input.id}`},0))`,
        );
        if (await alreadyResolved(tx, input.id, input.kind))
          return { resolved: true };
        const row = await readTarget(tx, input.id, input.kind);
        assertMoneyConfirmation(
          Math.max(row.amount, charge.amount),
          input.confirmation,
        );
        let resolved = false;
        if (evidence) {
          await settleUnmatchedRefundInTx(
            tx,
            charge,
            evidence,
            row.reason === "unmatched_currency_or_fee",
          );
          resolved = true;
        } else {
          const [payment] = await tx
            .select()
            .from(payments)
            .where(eq(payments.reference, row.reference));
          if (
            !payment ||
            charge.amount !== payment.totalPesewas ||
            (payment.paystackTransactionId &&
              payment.paystackTransactionId !== charge.id)
          )
            throw new DomainError("PAYMENT_MISMATCH");
          // Do not create a second funding journal for a charge already held in suspense.
          const [unmatched] = await tx
            .select({ id: ledgerTransactions.id })
            .from(ledgerTransactions)
            .where(
              eq(
                ledgerTransactions.idempotencyKey,
                `fund:unmatched:${row.reference}`,
              ),
            );
          if (unmatched) throw new DomainError("ILLEGAL_TRANSITION");
          await lockContract(tx, payment.contractId);
          await applyVerifiedCharge(tx, row.reference, charge);
          resolved = await settledPayment(tx, payment.id);
        }
        await writeAudit(
          tx,
          actor,
          resolved ? "admin.flagged.resolve" : "admin.flagged.verify",
          {
            table: input.kind === "event" ? "safety_events" : "payments",
            id: input.id,
          },
          { reason: row.reason, amountPesewas: row.amount },
          { resolved, providerTransactionId: charge.id },
          input.reason,
        );
        return { resolved };
      });
    },
  };
}

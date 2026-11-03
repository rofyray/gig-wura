import "server-only";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import {
  getDatabase,
  payments,
  payouts,
  refunds,
  ledgerAccounts,
  ledgerTransactions,
  safetyEvents,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { configuredPaystack, type PaystackClient } from "../paystack/client";
import { applyChargeSuccess } from "./funding";
import { applyTransferResult } from "../payouts/service";
import { paymentAlert } from "./records";
import { clock } from "../clock";
type Mismatch = { kind: string; reference?: string; id?: string };
export async function inspectLedger(
  db: Database | Transaction = getDatabase(),
) {
  const unbalanced = await db.execute<{ id: string }>(
    sql`select t.id from ledger_transactions t left join ledger_postings p on p.transaction_id=t.id group by t.id having count(p.id)=0 or coalesce(sum(p.debit_pesewas),0)<>coalesce(sum(p.credit_pesewas),0)`,
  );
  const negatives = await db.execute<{ id: string }>(
    sql`select id from ledger_accounts where (id like 'hold:%' or id like 'wallet:%' or id='refunds:payable' or id like 'suspense:%') and balance_pesewas<0`,
  );
  const holds = await db.execute<{ id: string }>(
    sql`select m.id from milestones m left join ledger_accounts a on a.id='hold:'||m.id::text where (m.state='released' and coalesce(a.balance_pesewas,0)<>0) or (m.state in('funded','submitted','revision_requested','approved','in_dispute','partially_refunded') and m.released_at is null and coalesce(a.balance_pesewas,0)<>m.amount_pesewas-m.refunded_pesewas)`,
  );
  const balances = await db.execute<{ id: string }>(
    sql`select a.id from ledger_accounts a left join ledger_postings p on p.account_id=a.id group by a.id having a.balance_pesewas<>coalesce(sum(case when a.kind in('asset','expense') then p.debit_pesewas-p.credit_pesewas else p.credit_pesewas-p.debit_pesewas end),0)`,
  );
  return [
    ...unbalanced.map((r) => ({ kind: "unbalanced_journal", id: r.id })),
    ...negatives.map((r) => ({ kind: "negative_liability", id: r.id })),
    ...holds.map((r) => ({ kind: "milestone_hold_mismatch", id: r.id })),
    ...balances.map((r) => ({ kind: "account_posting_mismatch", id: r.id })),
  ];
}
export async function reconcilePayments(
  options: {
    dryRun?: boolean;
    provider?: PaystackClient;
    db?: Database | Transaction;
  } = {},
) {
  const db = options.db ?? getDatabase(),
    provider = options.provider ?? configuredPaystack(),
    since = new Date(clock.now().getTime() - 48 * 3600000).toISOString();
  const mismatches: Mismatch[] = [];
  let transactions = 0,
    transfers = 0;
  for (let page = 1; page <= 500; page++) {
    const items = await provider.listTransactions(since, page);
    transactions += items.length;
    for (const c of items) {
      if (c.status !== "success") continue;
      const [payment] = await db
        .select({ id: payments.id })
        .from(payments)
        .where(eq(payments.reference, c.reference));
      const key = payment
        ? `fund:${payment.id}`
        : `fund:unmatched:${c.reference}`;
      const [journal] = await db
        .select({ id: ledgerTransactions.id })
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.idempotencyKey, key));
      if (!journal) {
        mismatches.push({ kind: "missing_fund", reference: c.reference });
        if (!options.dryRun)
          await applyChargeSuccess(c.reference, provider, db);
      }
    }
    if (items.length < 100) break;
    if (page === 500)
      throw new Error("Reconcile transaction page bound exceeded");
  }
  for (let page = 1; page <= 500; page++) {
    const items = await provider.listTransfers(since, page);
    transfers += items.length;
    for (const t of items) {
      if (t.status !== "success") continue;
      const [journal] = await db
        .select({ id: ledgerTransactions.id })
        .from(ledgerTransactions)
        .where(
          and(
            eq(ledgerTransactions.type, "payout_success"),
            sql`${ledgerTransactions.refs}->>'reference'=${t.reference}`,
          ),
        );
      if (!journal) {
        mismatches.push({
          kind: "missing_payout_success",
          reference: t.reference,
        });
        if (!options.dryRun)
          await applyTransferResult(t.reference, "success", provider, db);
      }
    }
    if (items.length < 100) break;
    if (page === 500) throw new Error("Reconcile transfer page bound exceeded");
  }
  mismatches.push(...(await inspectLedger(db)));
  const [cash] = await db
    .select()
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.id, "cash:paystack"));
  const balance =
    (await provider.balance()).find((b) => b.currency === "GHS")?.balance ??
    null;
  const balanceDelta =
    balance === null ? null : balance - (cash?.balancePesewas ?? 0);
  const result = {
    checkedAt: clock.now().toISOString(),
    transactions,
    transfers,
    mismatches,
    balanceDelta,
    cashBalancePesewas: cash?.balancePesewas ?? 0,
    paystackBalancePesewas: balance,
    testMode: true,
  };
  if (!options.dryRun)
    await db.transaction(async (tx) => {
      for (const mismatch of mismatches)
        await paymentAlert(tx, mismatch.kind, {
          ...(mismatch.reference ? { reference: mismatch.reference } : {}),
          ...(mismatch.id ? { id: mismatch.id } : {}),
        });
      await tx.insert(safetyEvents).values({
        type: "payment_anomaly",
        detail: {
          reason: "reconcile_completed",
          severity: "info",
          checkedAt: result.checkedAt,
          transactions,
          transfers,
          mismatchCount: mismatches.length,
          mismatches: mismatches.slice(0, 100),
          balanceDelta,
          cashBalancePesewas: result.cashBalancePesewas,
          paystackBalancePesewas: result.paystackBalancePesewas,
        },
      });
    });
  return result;
}
export async function getPaymentsHealth(
  db: Database | Transaction = getDatabase(),
) {
  const now = clock.now();
  const count = async (
    table: typeof payments | typeof payouts | typeof refunds,
    predicate: ReturnType<typeof eq> | ReturnType<typeof and>,
  ) => {
    const [r] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(table)
      .where(predicate);
    return r?.n ?? 0;
  };
  const pending = await count(
    payments,
    and(
      sql`${payments.status} in ('initialized','pending')`,
      lt(payments.createdAt, new Date(now.getTime() - 3600000)),
    ),
  );
  const processing = await count(
    payouts,
    and(
      eq(payouts.status, "processing"),
      lt(payouts.updatedAt, new Date(now.getTime() - 3600000)),
    ),
  );
  const held = await count(payouts, eq(payouts.status, "on_hold"));
  const failedRefunds = await count(refunds, eq(refunds.status, "failed"));
  const [suspense] = await db
    .select()
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.id, "suspense:unmatched"));
  const [latest] = await db
    .select({ result: safetyEvents.detail })
    .from(safetyEvents)
    .where(sql`${safetyEvents.detail}->>'reason'='reconcile_completed'`)
    .orderBy(desc(safetyEvents.createdAt))
    .limit(1);
  return {
    pendingPayments: pending,
    processingPayoutsOverHour: processing,
    onHoldPayouts: held,
    failedRefunds,
    suspenseBalancePesewas: suspense?.balancePesewas ?? 0,
    lastReconcile: latest?.result ?? null,
  };
}

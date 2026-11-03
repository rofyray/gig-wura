import { randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  payments,
  refunds,
  ledgerAccounts,
  auditLogs,
  scheduledTasks,
  type Transaction,
} from "@gigwura/db";
import { withAuthContext } from "../auth/context";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "../securepay/fixtures";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
import {
  refundMilestone,
  applyRefundResultInTx,
  submitRefund,
  autoRefundOrphan,
} from "../securepay/refunds";
import { createAdminRefunds } from "./refunds";
const url = process.env.DATABASE_URL!;
if (
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
const details = { accountNumber: "0123456789", bankId: "9" };
const provider = () =>
  providerFixture({
    listBanks: () =>
      Promise.resolve([
        {
          id: "9",
          name: "Fixture bank",
          code: "001",
          type: "ghipss",
          active: true,
        },
      ]),
  });
function admin<T>(id: string, run: () => Promise<T>, scopes = ["finance"]) {
  return withAuthContext(
    {
      userId: id,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: true,
      appMetadata: { role: "admin", admin_scopes: scopes },
    },
    run,
  );
}
const input = (id: string) => ({
  id,
  reason: "The customer supplied corrected bank details for the refund.",
  confirmation: "1500.00",
  details,
});
async function fixture(
  tx: Transaction,
  status: "failed" | "needs-attention",
  refundProcessingFee = false,
) {
  const f = await paymentFixture(tx),
    init = await startFundingInTx(
      tx,
      f.clientId,
      f.milestone.id,
      providerFixture(),
    );
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.reference, init.reference));
  await applyVerifiedCharge(tx, p!.reference, chargeFor(p!));
  const result = await refundMilestone(tx, f.milestone.id, "remaining", {
    code: "mutual",
    refundProcessingFee,
    requestedBy: f.clientId,
    requestId: randomUUID(),
  });
  await applyRefundResultInTx(tx, result.refundId, status, "9001");
  return { ...f, id: result.refundId };
}
it("requires finance, typed amount and a valid bank before claiming a retry", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "needs-attention"),
      api = createAdminRefunds(tx, provider());
    await expect(
      admin(f.otherId, () => api.retry(f.otherId, input(f.id)), ["support"]),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      admin(f.otherId, () =>
        api.retry(f.otherId, { ...input(f.id), confirmation: "1499.99" }),
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(
      admin(f.otherId, () =>
        api.retry(f.otherId, {
          ...input(f.id),
          details: { ...details, bankId: "999" },
        }),
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, f.id)))[0]!.status,
    ).toBe("needs_attention");
    expect(
      await tx.select().from(auditLogs).where(eq(auditLogs.targetId, f.id)),
    ).toHaveLength(0);
  }));
it("retries the same provider intent without new reservation and excludes account details from audit", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "needs-attention"),
      p = provider();
    p.retryRefundWithCustomerDetails = vi.fn(() =>
      Promise.resolve({ id: "9001", status: "processed" as const }),
    );
    const result = await admin(f.otherId, () =>
      createAdminRefunds(tx, p).retry(f.otherId, input(f.id)),
    );
    expect(result).toEqual({ id: f.id, status: "processed" });
    expect(p.retryRefundWithCustomerDetails).toHaveBeenCalledExactlyOnceWith(
      "9001",
      details,
    );
    expect(
      await tx
        .select()
        .from(refunds)
        .where(eq(refunds.milestoneId, f.milestone.id)),
    ).toHaveLength(1);
    const audit = await tx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetId, f.id));
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain(details.accountNumber);
    await expect(
      admin(f.otherId, () =>
        createAdminRefunds(tx, p).retry(f.otherId, input(f.id)),
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  }));
it("keeps ambiguous retries reserved and recovers by lookup without another POST", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "needs-attention"),
      p = provider();
    p.retryRefundWithCustomerDetails = vi.fn(() =>
      Promise.reject(new Error("timeout")),
    );
    p.listRefunds = () =>
      Promise.resolve([{ id: "9001", status: "processed" }]);
    expect(
      (
        await admin(f.otherId, () =>
          createAdminRefunds(tx, p).retry(f.otherId, input(f.id)),
        )
      ).status,
    ).toBe("processing");
    await expect(
      admin(f.otherId, () =>
        createAdminRefunds(tx, p).retry(f.otherId, input(f.id)),
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]!.balancePesewas,
    ).toBe(0);
    expect(
      (
        await tx
          .select()
          .from(scheduledTasks)
          .where(eq(scheduledTasks.refId, f.id))
      ).length,
    ).toBeGreaterThan(1);
    await submitRefund(f.id, false, p, tx);
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, f.id)))[0]!.status,
    ).toBe("processed");
    expect(p.retryRefundWithCustomerDetails).toHaveBeenCalledOnce();
  }));
it("creates one fresh failed-refund replacement and reserves exactly the restored principal", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "failed"),
      api = createAdminRefunds(tx, provider());
    const request = {
      id: f.id,
      reason: "Retry the failed refund after confirming the original failure.",
      confirmation: "1500.00",
    };
    const first = await admin(f.otherId, () => api.retry(f.otherId, request));
    expect(first.id).not.toBe(f.id);
    expect(first.status).toBe("queued");
    expect(await admin(f.otherId, () => api.retry(f.otherId, request))).toEqual(
      first,
    );
    expect(
      await tx
        .select()
        .from(refunds)
        .where(eq(refunds.milestoneId, f.milestone.id)),
    ).toHaveLength(2);
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, f.id)))[0]!.status,
    ).toBe("failed");
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]!.balancePesewas,
    ).toBe(0);
    expect(
      (await admin(f.otherId, () => api.details(f.otherId, f.id)))
        .replacementId,
    ).toBe(first.id);
  }));
it("refuses a failed replacement when another refund has consumed the restored hold", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "failed");
    await refundMilestone(tx, f.milestone.id, 100000, {
      code: "other",
      requestedBy: f.clientId,
      requestId: randomUUID(),
    });
    await expect(
      admin(f.otherId, () =>
        createAdminRefunds(tx, provider()).retry(f.otherId, {
          id: f.id,
          reason:
            "Retry after a conflicting refund must preserve the remaining hold.",
          confirmation: "1500.00",
        }),
      ),
    ).rejects.toMatchObject({ code: "AMOUNT_OUT_OF_RANGE" });
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]!.balancePesewas,
    ).toBe(50000);
    expect(
      await tx.select().from(auditLogs).where(eq(auditLogs.targetId, f.id)),
    ).toHaveLength(0);
  }));
it("looks up a missing provider ID without posting another refund or collecting bank details", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "needs-attention"),
      p = provider();
    await tx
      .update(refunds)
      .set({ paystackRefundId: null })
      .where(eq(refunds.id, f.id));
    p.listRefunds = () =>
      Promise.resolve([
        { id: "9001", status: "processed", merchant_note: `gw-refund:${f.id}` },
      ]);
    p.retryRefundWithCustomerDetails = vi.fn(p.retryRefundWithCustomerDetails);
    const result = await admin(f.otherId, () =>
      createAdminRefunds(tx, p).retry(f.otherId, {
        id: f.id,
        reason:
          "Recover the original provider refund before accepting bank details.",
        confirmation: "1500.00",
      }),
    );
    expect(result.status).toBe("processed");
    expect(p.retryRefundWithCustomerDetails).not.toHaveBeenCalled();
  }));
it("retries failed orphan refunds from suspense without attributing principal to the contract", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      init = await startFundingInTx(
        tx,
        f.clientId,
        f.milestone.id,
        providerFixture(),
      );
    const [payment] = await tx
      .update(payments)
      .set({ status: "success", paystackTransactionId: "12345" })
      .where(eq(payments.reference, init.reference))
      .returning();
    await autoRefundOrphan(tx, payment!, 2500);
    const [r] = await tx
      .select()
      .from(refunds)
      .where(eq(refunds.paymentId, payment!.id));
    await applyRefundResultInTx(tx, r!.id, "failed", "9001");
    const result = await admin(f.otherId, () =>
      createAdminRefunds(tx, provider()).retry(f.otherId, {
        id: r!.id,
        reason: "The failed orphan refund can now be safely queued again.",
        confirmation: "1529.25",
      }),
    );
    expect(result.status).toBe("queued");
    expect(result.id).not.toBe(r!.id);
    const [meta] = await tx.execute<{ principal: string; source: string }>(
      sql`select refs->>'principal' principal,refs->>'source' source from ledger_transactions where idempotency_key=${`refund_init:${result.id}`}`,
    );
    expect(meta).toEqual({ principal: "0", source: "suspense:unmatched" });
  }));

it("re-reserves a failed refund's processing fee only once with the original principal", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "failed", true);
    const result = await admin(f.otherId, () =>
      createAdminRefunds(tx, provider()).retry(f.otherId, {
        id: f.id,
        reason:
          "Retry the original approved principal and processing fee refund.",
        confirmation: "1529.25",
      }),
    );
    const [replacement] = await tx
      .select()
      .from(refunds)
      .where(eq(refunds.id, result.id));
    expect(replacement!.amountPesewas).toBe(152925);
    const [meta] = await tx.execute<{ principal: string; fee: string }>(
      sql`select refs->>'principal' principal, refs->>'processingFee' fee from ledger_transactions where idempotency_key=${`refund_init:${result.id}`}`,
    );
    expect(meta).toEqual({ principal: "150000", fee: "2925" });
  }));
it("rolls the retry claim and task back when its audit fails, before contacting Paystack", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "needs-attention"),
      p = provider();
    p.retryRefundWithCustomerDetails = vi.fn(p.retryRefundWithCustomerDetails);
    const auditFailure = new Error("Injected audit failure");
    function failingAudit(target: Transaction): Transaction {
      return new Proxy(target, {
        get(target, key) {
          if (key === "transaction")
            return (run: (nested: Transaction) => Promise<unknown>) =>
              target.transaction((nested) => run(failingAudit(nested)));
          if (key === "insert")
            return (table: typeof auditLogs) => {
              if (table === auditLogs) throw auditFailure;
              return target.insert(table);
            };
          return Reflect.get(target, key, target) as unknown;
        },
      });
    }
    const tasks = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, f.id));
    await expect(
      admin(f.otherId, () =>
        createAdminRefunds(failingAudit(tx), p).retry(f.otherId, input(f.id)),
      ),
    ).rejects.toBe(auditFailure);
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, f.id)))[0]!.status,
    ).toBe("needs_attention");
    expect(
      await tx
        .select()
        .from(scheduledTasks)
        .where(eq(scheduledTasks.refId, f.id)),
    ).toHaveLength(tasks.length);
    expect(p.retryRefundWithCustomerDetails).not.toHaveBeenCalled();
  }));
it("does not settle a retry response for another provider refund", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx, "needs-attention"),
      p = provider();
    p.retryRefundWithCustomerDetails = () =>
      Promise.resolve({ id: "9999", status: "processed" });
    const result = await admin(f.otherId, () =>
      createAdminRefunds(tx, p).retry(f.otherId, input(f.id)),
    );
    expect(result.status).toBe("processing");
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, f.id)))[0]!
        .paystackRefundId,
    ).toBe("9001");
    const [processed] = await tx.execute<{ count: number }>(
      sql`select count(*)::integer count from ledger_transactions where idempotency_key=${`refund_processed:${f.id}`}`,
    );
    expect(processed!.count).toBe(0);
  }));

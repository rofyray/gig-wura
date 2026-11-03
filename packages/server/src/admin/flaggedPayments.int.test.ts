import { randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  payments,
  ledgerAccounts,
  auditLogs,
  safetyEvents,
  refunds,
} from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "../securepay/fixtures";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
import { applyRefundResultInTx } from "../securepay/refunds";
import { withAuthContext } from "../auth/context";
import { createAdminFlaggedPayments } from "./flagged-payments";
import type { Charge, Refund } from "../paystack/client";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local tests only");
const { db, close } = createDatabase(url);
afterAll(close);
function asAdmin<T>(id: string, run: () => Promise<T>, scope = "finance") {
  return withAuthContext(
    {
      userId: id,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: false,
      appMetadata: { role: "admin", admin_scopes: [scope] },
    },
    run,
  );
}
function unknownCharge(): Charge {
  return {
    id: String(Date.now()),
    reference: `flagged-${randomUUID()}`,
    status: "success",
    amount: 150000,
    currency: "GHS",
    channel: "mobile_money",
    fees: 100,
    paid_at: new Date().toISOString(),
  };
}
const proof = (c: Charge): Refund => ({
  id: "9001",
  status: "processed",
  amount: c.amount,
  currency: "GHS",
  transactionId: c.id,
});
it("unmatched settlement requires complete provider proof, amount confirmation, and an audit; repeats cannot double debit", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      c = unknownCharge();
    await applyVerifiedCharge(tx, c.reference, c);
    const [event] = await tx
      .select()
      .from(safetyEvents)
      .where(sql`${safetyEvents.refs}->>'reference'=${c.reference}`);
    const listRefunds = vi.fn(() => Promise.resolve([proof(c)])),
      provider = providerFixture({
        verify: () => Promise.resolve(c),
        listRefunds,
      });
    const ops = createAdminFlaggedPayments(tx, provider),
      input = {
        id: event!.id,
        kind: "event",
        reason: "Provider confirms the completed full refund",
        confirmation: "1500",
      };
    await asAdmin(f.otherId, async () => {
      expect(
        (await ops.list(f.otherId, {})).some((r) => r.id === event!.id),
      ).toBe(true);
      await expect(
        ops.resolve(f.otherId, { ...input, confirmation: "1" }),
      ).rejects.toMatchObject({ code: "VALIDATION" });
      for (const invalid of [
        [{ id: "9001", status: "processed" }],
        [{ ...proof(c), transactionId: "wrong" }],
        [{ ...proof(c), amount: c.amount - 1 }],
        [{ ...proof(c), currency: "NGN" }],
        [proof(c), proof(c)],
      ]) {
        listRefunds.mockResolvedValueOnce(invalid as Refund[]);
        await expect(ops.resolve(f.otherId, input)).rejects.toMatchObject({
          code: "PAYMENT_MISMATCH",
        });
      }
      const [before] = await tx
        .select()
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.id, "suspense:unmatched"));
      expect(await ops.resolve(f.otherId, input)).toEqual({ resolved: true });
      expect(await ops.resolve(f.otherId, input)).toEqual({ resolved: true });
      const [after] = await tx
        .select()
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.id, "suspense:unmatched"));
      expect(after!.balancePesewas).toBe(before!.balancePesewas - c.amount);
      expect(
        await tx
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.targetId, event!.id)),
      ).toHaveLength(1);
      expect(
        (await ops.list(f.otherId, {})).some((r) => r.id === event!.id),
      ).toBe(false);
    });
  }));
it("support cannot read flags or verify provider evidence", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      verify = vi.fn(),
      ops = createAdminFlaggedPayments(tx, providerFixture({ verify }));
    await asAdmin(
      f.otherId,
      async () => {
        await expect(ops.list(f.otherId, {})).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
        await expect(
          ops.resolve(f.otherId, {
            id: randomUUID(),
            kind: "event",
            reason: "Unauthorized resolution attempt",
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
      },
      "support",
    );
    expect(verify).not.toHaveBeenCalled();
  }));
it("amount mismatch stays open until canonical charge matches and funding journal exists", () =>
  rolledBack(db, async (tx) => {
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
    const valid = chargeFor(p!),
      wrong = { ...valid, amount: valid.amount - 1 };
    await applyVerifiedCharge(tx, p!.reference, wrong);
    const [event] = await tx
      .select()
      .from(safetyEvents)
      .where(sql`${safetyEvents.refs}->>'reference'=${p!.reference}`);
    const verify = vi.fn(() => Promise.resolve(wrong)),
      ops = createAdminFlaggedPayments(tx, providerFixture({ verify }));
    await asAdmin(f.otherId, async () => {
      const input = {
        id: event!.id,
        kind: "event",
        reason: "Rechecked the canonical provider charge",
        confirmation: (p!.totalPesewas / 100).toFixed(2),
      };
      await expect(ops.resolve(f.otherId, input)).rejects.toMatchObject({
        code: "PAYMENT_MISMATCH",
      });
      verify.mockResolvedValue(valid);
      expect(await ops.resolve(f.otherId, input)).toEqual({ resolved: true });
      const [updated] = await tx
        .select()
        .from(payments)
        .where(eq(payments.id, p!.id));
      expect(updated!.status).toBe("success");
    });
  }));
it("orphan flags remain open through pending refund and close only after processed refund journal", () =>
  rolledBack(db, async (tx) => {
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
    await tx.execute(
      sql`update milestones set state='awaiting_funding',payment_id=null where id=${f.milestone.id}::uuid`,
    );
    const c = chargeFor(p!);
    await applyVerifiedCharge(tx, p!.reference, c);
    const ops = createAdminFlaggedPayments(
      tx,
      providerFixture({ verify: () => Promise.resolve(c) }),
    );
    await asAdmin(f.otherId, async () => {
      const input = {
        id: p!.id,
        kind: "orphan",
        reason: "Review orphan refund disposition",
        confirmation: (p!.totalPesewas / 100).toFixed(2),
      };
      expect(await ops.resolve(f.otherId, input)).toEqual({ resolved: false });
      const [r] = await tx
        .select()
        .from(refunds)
        .where(eq(refunds.paymentId, p!.id));
      await applyRefundResultInTx(tx, r!.id, "processed", "9002");
      expect(await ops.resolve(f.otherId, input)).toEqual({ resolved: true });
    });
  }));
it("unmatched invalid-currency correction previews and confirms the canonical amount before creating journals", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      c = unknownCharge();
    await applyVerifiedCharge(tx, c.reference, { ...c, currency: "NGN" });
    const [event] = await tx
      .select()
      .from(safetyEvents)
      .where(sql`${safetyEvents.refs}->>'reference'=${c.reference}`);
    const ops = createAdminFlaggedPayments(
      tx,
      providerFixture({
        verify: () => Promise.resolve(c),
        listRefunds: () => Promise.resolve([proof(c)]),
      }),
    );
    await asAdmin(f.otherId, async () => {
      expect(
        (await ops.details(f.otherId, { id: event!.id, kind: "event" })).amount,
      ).toBe(c.amount);
      const input = {
        id: event!.id,
        kind: "event",
        reason: "Corrected currency and completed refund verified",
      };
      await expect(ops.resolve(f.otherId, input)).rejects.toMatchObject({
        code: "VALIDATION",
      });
      const before = await tx.execute(
        sql`select id from ledger_transactions where idempotency_key=${`fund:unmatched:${c.reference}`}`,
      );
      expect(before).toHaveLength(0);
      expect(
        await ops.resolve(f.otherId, { ...input, confirmation: "1500" }),
      ).toEqual({ resolved: true });
    });
  }));

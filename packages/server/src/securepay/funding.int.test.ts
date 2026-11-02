import { afterAll, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  payments,
  milestones,
  ledgerTransactions,
  ledgerAccounts,
  refunds,
  receipts,
  safetyEvents,
} from "@gigwura/db";
import { startFundingInTx, applyVerifiedCharge } from "./funding";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "./fixtures";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
it("funds a payer's milestone exactly once and issues one receipt", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      provider = providerFixture();
    const init = await startFundingInTx(
      tx,
      f.clientId,
      f.milestone.id,
      provider,
    );
    expect(init.breakdown.totalCharged).toBe(152925);
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, init.reference));
    await applyVerifiedCharge(tx, p!.reference, chargeFor(p!));
    await applyVerifiedCharge(tx, p!.reference, chargeFor(p!));
    expect(
      await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.idempotencyKey, `fund:${p!.id}`)),
    ).toHaveLength(1);
    expect(
      await tx.select().from(receipts).where(eq(receipts.paymentId, p!.id)),
    ).toHaveLength(1);
    expect(
      (
        await tx
          .select()
          .from(milestones)
          .where(eq(milestones.id, f.milestone.id))
      )[0]?.state,
    ).toBe("funded");
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]?.balancePesewas,
    ).toBe(150000);
  }));
it("rejects outsiders and rolls back payment initialization when the provider is down", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    await expect(
      startFundingInTx(tx, f.otherId, f.milestone.id, providerFixture()),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      tx.transaction((inner) =>
        startFundingInTx(
          inner,
          f.clientId,
          f.milestone.id,
          providerFixture({
            initialize: () => Promise.reject(new Error("private")),
          }),
        ),
      ),
    ).rejects.toMatchObject({ code: "PAYMENT_PROVIDER_DOWN" });
    expect(
      await tx
        .select()
        .from(payments)
        .where(eq(payments.milestoneId, f.milestone.id)),
    ).toHaveLength(0);
    expect(
      (
        await tx
          .select()
          .from(milestones)
          .where(eq(milestones.id, f.milestone.id))
      )[0]?.state,
    ).toBe("awaiting_funding");
  }));
it("flags amount and currency mismatches without funding or trusting webhook amounts", async () =>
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
    await applyVerifiedCharge(
      tx,
      p!.reference,
      chargeFor(p!, { amount: 152924 }),
    );
    await applyVerifiedCharge(
      tx,
      p!.reference,
      chargeFor(p!, { currency: "NGN" }),
    );
    expect(
      await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.idempotencyKey, `fund:${p!.id}`)),
    ).toHaveLength(0);
    expect(
      await tx
        .select()
        .from(safetyEvents)
        .where(sql`${safetyEvents.refs}->>'paymentId'=${p!.id}`),
    ).toHaveLength(1);
  }));
it("abandoned attempts become fundable; late old success is auto-refunded while the new attempt funds", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      a = await startFundingInTx(
        tx,
        f.clientId,
        f.milestone.id,
        providerFixture(),
      );
    const [first] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, a.reference));
    await applyVerifiedCharge(
      tx,
      first!.reference,
      chargeFor(first!, { status: "abandoned" }),
    );
    const b = await startFundingInTx(
      tx,
      f.clientId,
      f.milestone.id,
      providerFixture(),
    );
    expect(b.reference).toMatch(/-2$/);
    const [second] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, b.reference));
    await applyVerifiedCharge(tx, first!.reference, chargeFor(first!));
    await applyVerifiedCharge(tx, second!.reference, chargeFor(second!));
    expect(
      (
        await tx.select().from(refunds).where(eq(refunds.paymentId, first!.id))
      )[0]?.amountPesewas,
    ).toBe(152925);
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]?.balancePesewas,
    ).toBe(150000);
  }));
it("a cancelled milestone's successful charge creates an orphan refund, never a funded milestone", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      a = await startFundingInTx(
        tx,
        f.clientId,
        f.milestone.id,
        providerFixture(),
      );
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, a.reference));
    await tx
      .update(milestones)
      .set({ state: "cancelled" })
      .where(eq(milestones.id, f.milestone.id));
    await applyVerifiedCharge(tx, p!.reference, chargeFor(p!));
    expect(
      await tx.select().from(refunds).where(eq(refunds.paymentId, p!.id)),
    ).toHaveLength(1);
    expect(
      (
        await tx
          .select()
          .from(milestones)
          .where(eq(milestones.id, f.milestone.id))
      )[0]?.state,
    ).toBe("cancelled");
  }));

it("a popup cancellation permits a new attempt but cannot erase a completed payment", async () =>
  rolledBack(db, async (tx) => {
    const { cancelFundingAttemptInTx } = await import("./funding");
    const f = await paymentFixture(tx),
      first = await startFundingInTx(
        tx,
        f.clientId,
        f.milestone.id,
        providerFixture(),
      );
    await expect(
      cancelFundingAttemptInTx(tx, f.otherId, first.reference),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await cancelFundingAttemptInTx(tx, f.clientId, first.reference);
    const second = await startFundingInTx(
      tx,
      f.clientId,
      f.milestone.id,
      providerFixture(),
    );
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, second.reference));
    await applyVerifiedCharge(tx, p!.reference, chargeFor(p!));
    await cancelFundingAttemptInTx(tx, f.clientId, second.reference);
    expect(
      (
        await tx
          .select()
          .from(milestones)
          .where(eq(milestones.id, f.milestone.id))
      )[0]?.state,
    ).toBe("funded");
  }));

it("advances a provider-reserved reference left by an earlier rolled-back initialize", async () =>
  rolledBack(db, async (tx) => {
    const { PaystackError } = await import("../paystack/client");
    const f = await paymentFixture(tx);
    let calls = 0;
    const provider = providerFixture({
      initialize: (params) => {
        calls++;
        return calls === 1
          ? Promise.reject(new PaystackError(400, false, "duplicate_reference"))
          : Promise.resolve({
              access_code: "access",
              reference: params.reference,
              authorization_url: "https://checkout.paystack.com/mock",
            });
      },
    });
    const result = await startFundingInTx(
      tx,
      f.clientId,
      f.milestone.id,
      provider,
    );
    expect(result.reference).toMatch(/-2$/);
    expect(calls).toBe(2);
    expect(
      (
        await tx
          .select()
          .from(payments)
          .where(eq(payments.reference, result.reference))
      )[0]?.attempt,
    ).toBe(2);
  }));

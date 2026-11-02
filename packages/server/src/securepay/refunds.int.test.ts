import { createHmac } from "node:crypto";
import { processPaystackWebhook } from "../paystack/webhook";
import { afterAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createDatabase, payments, refunds, scheduledTasks } from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "./fixtures";
import { startFundingInTx, applyVerifiedCharge } from "./funding";
import { refundMilestone, prepareRefund, submitRefund } from "./refunds";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
it("records a system expiry refund with no user actor and deduplicates its retry", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    const init = await startFundingInTx(
      tx,
      f.clientId,
      f.milestone.id,
      providerFixture(),
    );
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, init.reference));
    await applyVerifiedCharge(tx, init.reference, chargeFor(payment!));
    const reason = {
      code: "requirements_expired",
      requestedBy: null,
      requestId: `requirements:${f.contract.id}`,
    };
    const result = await refundMilestone(
      tx,
      f.milestone.id,
      "remaining",
      reason,
    );
    expect(
      await refundMilestone(tx, f.milestone.id, "remaining", reason),
    ).toEqual(result);
    const rows = await tx
      .select()
      .from(refunds)
      .where(eq(refunds.milestoneId, f.milestone.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      requestedBy: null,
      reason: "requirements_expired",
    });
  }));
async function prepared(tx: Parameters<Parameters<typeof rolledBack>[1]>[0]) {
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
  const result = await refundMilestone(tx, f.milestone.id, 1000, {
    code: "accepted",
    requestedBy: f.clientId,
    requestId: crypto.randomUUID(),
  });
  expect((await prepareRefund(tx, result.refundId))?.afterCommit).toBeTypeOf(
    "function",
  );
  expect(
    await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, result.refundId)),
  ).toHaveLength(2);
  return result.refundId;
}
it("a successful refund submission associates the provider result and ledger exactly once", async () =>
  rolledBack(db, async (tx) => {
    const id = await prepared(tx),
      provider = providerFixture({
        refund: () =>
          Promise.resolve({ id: "refund-provider", status: "processed" }),
      });
    provider.refund = vi.fn(provider.refund);
    await submitRefund(id, true, provider, tx);
    await submitRefund(id, true, provider, tx);
    expect(provider.refund).toHaveBeenCalledOnce();
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, id)))[0]?.status,
    ).toBe("processed");
  }));
it("an ambiguous POST is held and recovered by its merchant marker without a second POST", async () =>
  rolledBack(db, async (tx) => {
    const id = await prepared(tx),
      provider = providerFixture({
        refund: () => Promise.reject(new Error("timeout")),
        listRefunds: () =>
          Promise.resolve([
            {
              id: "refund-provider",
              status: "processed",
              merchant_note: `gw-refund:${id}`,
            },
          ]),
      });
    provider.refund = vi.fn(provider.refund);
    await submitRefund(id, true, provider, tx);
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, id)))[0]?.status,
    ).toBe("needs_attention");
    await submitRefund(id, false, provider, tx);
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, id)))[0]?.status,
    ).toBe("processed");
    expect(provider.refund).toHaveBeenCalledOnce();
  }));
it("a missing ambiguous provider record remains held instead of blindly refunding twice", async () =>
  rolledBack(db, async (tx) => {
    const id = await prepared(tx),
      provider = providerFixture({ listRefunds: () => Promise.resolve([]) });
    provider.refund = vi.fn(provider.refund);
    await submitRefund(id, false, provider, tx);
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, id)))[0]?.status,
    ).toBe("needs_attention");
    expect(provider.refund).not.toHaveBeenCalled();
  }));

it("pending refunds schedule another lookup and converge without another POST", async () =>
  rolledBack(db, async (tx) => {
    const id = await prepared(tx);
    const provider = providerFixture({
      refund: () => Promise.resolve({ id: "56789", status: "pending" }),
      listRefunds: () =>
        Promise.resolve([
          {
            id: "56789",
            status: "processed",
            merchant_note: `gw-refund:${id}`,
          },
        ]),
    });
    provider.refund = vi.fn(provider.refund);
    provider.listRefunds = vi.fn(provider.listRefunds);
    await submitRefund(id, true, provider, tx);
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, id)))[0]?.status,
    ).toBe("pending");
    expect((await prepareRefund(tx, id, 1))?.afterCommit).toBeTypeOf(
      "function",
    );
    expect(
      (
        await tx
          .select()
          .from(scheduledTasks)
          .where(eq(scheduledTasks.dedupeKey, `run_refund:${id}:2`))
      )[0]?.status,
    ).toBe("pending");
    await submitRefund(id, false, provider, tx);
    expect(provider.listRefunds).toHaveBeenCalledWith("123456", 1);
    expect(provider.refund).toHaveBeenCalledOnce();
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, id)))[0]?.status,
    ).toBe("processed");
  }));
it("documented refund callbacks without data.id use authoritative numeric-ID lookup and ignore processor reference/status as authority", async () =>
  rolledBack(db, async (tx) => {
    const id = await prepared(tx);
    const [r] = await tx.select().from(refunds).where(eq(refunds.id, id));
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, r!.paymentId));
    const provider = providerFixture({
      listRefunds: () =>
        Promise.resolve([
          {
            id: "55555",
            status: "processed",
            merchant_note: `gw-refund:${id}`,
          },
        ]),
    });
    provider.listRefunds = vi.fn(provider.listRefunds);
    const secret = "sk_test_refund_callback";
    const raw = JSON.stringify({
      event: "refund.pending",
      data: {
        status: "pending",
        transaction_reference: p!.reference,
        refund_reference: "processor-reference-not-api-id",
        amount: "1000",
        currency: "GHS",
      },
    });
    const request = () =>
      new Request("http://localhost/api/webhooks/paystack", {
        method: "POST",
        headers: {
          "x-paystack-signature": createHmac("sha512", secret)
            .update(raw)
            .digest("hex"),
        },
        body: raw,
      });
    expect(
      (await processPaystackWebhook(request(), { db: tx, provider, secret }))
        .status,
    ).toBe(200);
    expect(
      (await processPaystackWebhook(request(), { db: tx, provider, secret }))
        .status,
    ).toBe(200);
    expect(provider.listRefunds).toHaveBeenCalledExactlyOnceWith("123456", 1);
    expect(
      (await tx.select().from(refunds).where(eq(refunds.id, id)))[0],
    ).toMatchObject({ status: "processed", paystackRefundId: "55555" });
  }));

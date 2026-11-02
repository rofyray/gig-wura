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

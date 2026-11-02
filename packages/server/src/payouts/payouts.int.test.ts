import { afterAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  payments,
  milestones,
  clearingItems,
  payouts,
  ledgerAccounts,
  ledgerTransactions,
  receipts,
  users,
} from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "../securepay/fixtures";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
import { releaseMilestone, clearFunds } from "../securepay/release";
import {
  createPayoutsInTx,
  preparePayout,
  applyTransferResultInTx,
  retryPayoutInTx,
  splitPayouts,
  submitTransfer,
  payoutAttemptExpired,
  approveTransfer,
} from "./service";
import { clock } from "../clock";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
async function available(tx: Parameters<Parameters<typeof rolledBack>[1]>[0]) {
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
  await tx
    .update(milestones)
    .set({ state: "submitted" })
    .where(eq(milestones.id, f.milestone.id));
  const r = await releaseMilestone(tx, f.milestone.id, "client");
  const [item] = await tx
    .select()
    .from(clearingItems)
    .where(eq(clearingItems.id, r.clearingItemId));
  const spy = vi
    .spyOn(clock, "now")
    .mockReturnValue(new Date(item!.availableAt.getTime() + 1000));
  try {
    await clearFunds(tx, item!.id);
  } finally {
    spy.mockRestore();
  }
  return f;
}
it("splits MoMo caps and leaves subminimum remainders", () => {
  expect(splitPayouts(750000, 300000, 1000)).toEqual({
    amounts: [300000, 300000, 150000],
    remainder: 0,
  });
  expect(splitPayouts(300500, 300000, 1000)).toEqual({
    amounts: [300000],
    remainder: 500,
  });
});
it("reserves queued balance once and requires step-up for manual withdrawal", async () =>
  rolledBack(db, async (tx) => {
    const f = await available(tx);
    await expect(
      createPayoutsInTx(tx, f.freelancerId, "manual"),
    ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
    expect(await createPayoutsInTx(tx, f.freelancerId, "auto")).toHaveLength(1);
    expect(await createPayoutsInTx(tx, f.freelancerId, "auto")).toHaveLength(0);
  }));
it("success→reversal→new-reference retry→success balances transit and preserves the receipt snapshot", async () =>
  rolledBack(db, async (tx) => {
    const f = await available(tx),
      [id] = await createPayoutsInTx(tx, f.freelancerId, "auto");
    await preparePayout(tx, id!, providerFixture());
    const [first] = await tx.select().from(payouts).where(eq(payouts.id, id!));
    await applyTransferResultInTx(tx, first!.reference, "success");
    await applyTransferResultInTx(tx, first!.reference, "success");
    await applyTransferResultInTx(tx, first!.reference, "reversed");
    await retryPayoutInTx(tx, id!);
    await preparePayout(tx, id!, providerFixture());
    const [retry] = await tx.select().from(payouts).where(eq(payouts.id, id!));
    expect(retry!.reference).not.toBe(first!.reference);
    await applyTransferResultInTx(tx, retry!.reference, "success");
    await applyTransferResultInTx(tx, first!.reference, "failed");
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `wallet:${f.freelancerId}:in_transit`))
      )[0]?.balancePesewas,
    ).toBe(0);
    expect(
      await tx.select().from(receipts).where(eq(receipts.payoutId, id!)),
    ).toHaveLength(1);
    const entries = await tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.type, "payout_success"));
    expect(
      entries.filter((e) => (e.refs as { payoutId?: string }).payoutId === id),
    ).toHaveLength(2);
  }));
it("suspension holds before provider transfer and insufficient settled balance leaves funds available", async () =>
  rolledBack(db, async (tx) => {
    const f = await available(tx),
      [id] = await createPayoutsInTx(tx, f.freelancerId, "auto");
    await preparePayout(
      tx,
      id!,
      providerFixture({
        balance: () => Promise.resolve([{ currency: "GHS", balance: 0 }]),
      }),
    );
    expect(
      (await tx.select().from(payouts).where(eq(payouts.id, id!)))[0]?.status,
    ).toBe("queued");
    await tx
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, f.freelancerId));
    await preparePayout(tx, id!, providerFixture());
    expect(
      (await tx.select().from(payouts).where(eq(payouts.id, id!)))[0]?.status,
    ).toBe("on_hold");
  }));

it("expires inconclusive attempts from their immutable journal and preserves reserved funds", async () =>
  rolledBack(db, async (tx) => {
    const f = await available(tx);
    const [id] = await createPayoutsInTx(tx, f.freelancerId, "auto");
    await preparePayout(tx, id!, providerFixture());
    const [p] = await tx.select().from(payouts).where(eq(payouts.id, id!));
    const [entry] = await tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.idempotencyKey, `payout_init:${id}:1`));
    const provider = providerFixture();
    provider.transfer = vi.fn(provider.transfer);
    expect(await payoutAttemptExpired(tx, p!)).toBe(false);
    expect(
      await approveTransfer(
        p!.reference,
        p!.amountPesewas,
        p!.recipientCode,
        tx,
      ),
    ).toBe(true);
    expect(
      await approveTransfer(
        p!.reference,
        p!.amountPesewas + 1,
        p!.recipientCode,
        tx,
      ),
    ).toBe(false);
    const spy = vi
      .spyOn(clock, "now")
      .mockReturnValue(new Date(entry!.createdAt.getTime() + 86400000));
    try {
      expect(
        await approveTransfer(
          p!.reference,
          p!.amountPesewas,
          p!.recipientCode,
          tx,
        ),
      ).toBe(false);
      await submitTransfer(id!, provider, tx);
      expect(provider.transfer).not.toHaveBeenCalled();
      expect(
        (await tx.select().from(payouts).where(eq(payouts.id, id!)))[0],
      ).toMatchObject({ status: "processing", holdReason: "inconclusive_24h" });
      expect(
        (
          await tx
            .select()
            .from(ledgerAccounts)
            .where(eq(ledgerAccounts.id, `wallet:${f.freelancerId}:in_transit`))
        )[0]?.balancePesewas,
      ).toBe(p!.amountPesewas);
    } finally {
      spy.mockRestore();
    }
  }));

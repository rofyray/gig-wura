import { afterAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  payments,
  milestones,
  clearingItems,
  ledgerAccounts,
  refunds,
  receipts,
  contracts,
  ledgerTransactions,
} from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "./fixtures";
import { startFundingInTx, applyVerifiedCharge } from "./funding";
import { releaseMilestone, clearFunds, applyDisputeSplit } from "./release";
import { refundMilestone, applyRefundResultInTx } from "./refunds";
import { createPayoutsInTx, preparePayout } from "../payouts/service";
import { allocationSchema } from "../payouts/allocation";
import { clock } from "../clock";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
async function funded(tx: Parameters<Parameters<typeof rolledBack>[1]>[0]) {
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
  return f;
}
it("releases once, snapshots fees, clears once and rejects repeated automatic approval", async () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    await tx
      .update(milestones)
      .set({ state: "submitted" })
      .where(eq(milestones.id, f.milestone.id));
    const r = await releaseMilestone(tx, f.milestone.id, "auto");
    expect(r).toMatchObject({
      toFreelancerPesewas: 135000,
      platformFeePesewas: 15000,
    });
    await expect(
      releaseMilestone(tx, f.milestone.id, "auto"),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    expect(await releaseMilestone(tx, f.milestone.id, "client")).toEqual(r);
    const [item] = await tx
      .select()
      .from(clearingItems)
      .where(eq(clearingItems.id, r.clearingItemId));
    const mock = vi
      .spyOn(clock, "now")
      .mockReturnValue(new Date(item!.availableAt.getTime() + 1000));
    try {
      await clearFunds(tx, item!.id);
      await clearFunds(tx, item!.id);
    } finally {
      mock.mockRestore();
    }
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `wallet:${f.freelancerId}:available`))
      )[0]?.balancePesewas,
    ).toBe(135000);
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]?.balancePesewas,
    ).toBe(0);
  }));
it("split applies fees only to released principal and pays the refund exactly once", async () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    await tx
      .update(milestones)
      .set({ state: "in_dispute" })
      .where(eq(milestones.id, f.milestone.id));
    const result = await applyDisputeSplit(tx, f.milestone.id, {
      toFreelancerPesewas: 90000,
      toClientPesewas: 60000,
      decidedBy: f.clientId,
      disputeId: crypto.randomUUID(),
    });
    expect(result.release).toMatchObject({
      toFreelancerPesewas: 81000,
      platformFeePesewas: 9000,
    });
    await applyRefundResultInTx(
      tx,
      result.refund!.refundId,
      "processed",
      "provider-refund-1",
    );
    await applyRefundResultInTx(
      tx,
      result.refund!.refundId,
      "processed",
      "provider-refund-1",
    );
    expect(
      await tx
        .select()
        .from(receipts)
        .where(eq(receipts.refundId, result.refund!.refundId)),
    ).toHaveLength(1);
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]?.balancePesewas,
    ).toBe(0);
  }));
it("dispute fee refunds preserve the exact decision on replay and balance the split", async () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    await tx
      .update(milestones)
      .set({ state: "in_dispute" })
      .where(eq(milestones.id, f.milestone.id));
    const split = {
      toFreelancerPesewas: 90000,
      toClientPesewas: 60000,
      decidedBy: f.clientId,
      disputeId: crypto.randomUUID(),
      refundProcessingFee: true,
    };
    const result = await applyDisputeSplit(tx, f.milestone.id, split);
    expect(result.refund?.amountPesewas).toBe(62925);
    expect(result.release).toMatchObject({
      toFreelancerPesewas: 81000,
      platformFeePesewas: 9000,
    });
    expect(await applyDisputeSplit(tx, f.milestone.id, split)).toEqual(result);
    await expect(
      applyDisputeSplit(tx, f.milestone.id, {
        ...split,
        refundProcessingFee: false,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const journals = (await tx.select().from(ledgerTransactions)).filter(
      (entry) =>
        (entry.refs as { milestoneId?: string }).milestoneId === f.milestone.id,
    );
    expect(journals.filter((entry) => entry.type === "release")).toHaveLength(
      1,
    );
    expect(
      journals.filter((entry) => entry.type === "refund_init"),
    ).toHaveLength(1);
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]?.balancePesewas,
    ).toBe(0);
  }));
it("rejects a processing-fee refund without a client principal allocation", async () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    await tx
      .update(milestones)
      .set({ state: "in_dispute" })
      .where(eq(milestones.id, f.milestone.id));
    await expect(
      applyDisputeSplit(tx, f.milestone.id, {
        toFreelancerPesewas: 150000,
        toClientPesewas: 0,
        decidedBy: f.clientId,
        disputeId: crypto.randomUUID(),
        refundProcessingFee: true,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]?.balancePesewas,
    ).toBe(150000);
  }));
it("partial intents deduplicate independently and failed refund restores the exact principal", async () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      reason = {
        code: "accepted",
        requestedBy: f.clientId,
        requestId: crypto.randomUUID(),
      };
    const first = await refundMilestone(tx, f.milestone.id, 1000, reason);
    expect(await refundMilestone(tx, f.milestone.id, 1000, reason)).toEqual(
      first,
    );
    const second = await refundMilestone(tx, f.milestone.id, 1000, {
      ...reason,
      requestId: crypto.randomUUID(),
    });
    expect(second.refundId).not.toBe(first.refundId);
    await applyRefundResultInTx(
      tx,
      first.refundId,
      "failed",
      "provider-failed",
    );
    await applyRefundResultInTx(
      tx,
      first.refundId,
      "failed",
      "provider-failed",
    );
    expect(
      (
        await tx
          .select()
          .from(milestones)
          .where(eq(milestones.id, f.milestone.id))
      )[0]?.refundedPesewas,
    ).toBe(1000);
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]?.balancePesewas,
    ).toBe(149000);
    expect(
      await tx
        .select()
        .from(refunds)
        .where(eq(refunds.milestoneId, f.milestone.id)),
    ).toHaveLength(2);
  }));
it("rejects subminimum partial refunds, over-refunds and non-submitted automatic releases", async () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      reason = {
        code: "accepted",
        requestedBy: f.clientId,
        requestId: crypto.randomUUID(),
      };
    await expect(
      refundMilestone(tx, f.milestone.id, 999, reason),
    ).rejects.toMatchObject({ code: "AMOUNT_OUT_OF_RANGE" });
    await expect(
      refundMilestone(tx, f.milestone.id, 150001, reason),
    ).rejects.toMatchObject({ code: "AMOUNT_OUT_OF_RANGE" });
    await expect(
      releaseMilestone(tx, f.milestone.id, "auto"),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  }));

it("releases restored split principal as a funded second lot with cumulative totals", async () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    await tx
      .update(milestones)
      .set({ state: "in_dispute" })
      .where(eq(milestones.id, f.milestone.id));
    const split = {
      toFreelancerPesewas: 90000,
      toClientPesewas: 60000,
      decidedBy: f.clientId,
      disputeId: crypto.randomUUID(),
    };
    const first = await applyDisputeSplit(tx, f.milestone.id, split);
    expect(await applyDisputeSplit(tx, f.milestone.id, split)).toEqual(first);
    await applyRefundResultInTx(
      tx,
      first.refund!.refundId,
      "failed",
      "failed-split",
    );
    const second = await releaseMilestone(tx, f.milestone.id, "admin");
    expect(second).toMatchObject({
      toFreelancerPesewas: 54000,
      platformFeePesewas: 6000,
    });
    expect(second.clearingItemId).not.toBe(first.release!.clearingItemId);
    expect(await releaseMilestone(tx, f.milestone.id, "admin")).toEqual(second);
    expect(await applyDisputeSplit(tx, f.milestone.id, split)).toEqual(first);
    const [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.id, f.milestone.id));
    expect(m).toMatchObject({
      releasedToFreelancerPesewas: 135000,
      platformFeePesewas: 15000,
      refundedPesewas: 0,
    });
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]?.releasedPesewas,
    ).toBe(150000);
    const items = await tx
      .select()
      .from(clearingItems)
      .where(eq(clearingItems.milestoneId, f.milestone.id));
    expect(items).toHaveLength(2);
    const journals = (
      await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.type, "release"))
    ).filter(
      (entry) => (entry.refs as { milestoneId?: string }).milestoneId === m!.id,
    );
    expect(journals).toHaveLength(2);
    expect(
      journals
        .map((entry) => (entry.refs as { platformFee: number }).platformFee)
        .sort((a, b) => a - b),
    ).toEqual([6000, 9000]);
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${m!.id}`))
      )[0]?.balancePesewas,
    ).toBe(0);
    const spy = vi
      .spyOn(clock, "now")
      .mockReturnValue(
        new Date(
          Math.max(...items.map((item) => item.availableAt.getTime())) + 1000,
        ),
      );
    try {
      for (const item of items) await clearFunds(tx, item.id);
    } finally {
      spy.mockRestore();
    }
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `wallet:${f.freelancerId}:available`))
      )[0]?.balancePesewas,
    ).toBe(135000);
    const [payoutId] = await createPayoutsInTx(tx, f.freelancerId, "auto");
    await preparePayout(tx, payoutId!, providerFixture());
    const [allocationEntry] = await tx
      .select()
      .from(ledgerTransactions)
      .where(
        eq(ledgerTransactions.idempotencyKey, `payout_init:${payoutId}:1`),
      );
    const lots = allocationSchema.parse(
      JSON.parse(
        (allocationEntry!.refs as { allocations: string }).allocations,
      ),
    );
    expect(lots.map((lot) => lot.feePesewas).sort((a, b) => a - b)).toEqual([
      6000, 9000,
    ]);
    expect(lots.reduce((sum, lot) => sum + lot.grossPesewas, 0)).toBe(150000);
  }));
it("failed processing-fee allocation permits a distinct replacement intent but never a duplicate fee refund", async () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    const reason = {
      code: "approved_fee_refund",
      requestedBy: f.clientId,
      requestId: crypto.randomUUID(),
      refundProcessingFee: true,
    };
    const first = await refundMilestone(tx, f.milestone.id, 1000, reason);
    expect(first.amountPesewas).toBe(3925);
    await applyRefundResultInTx(tx, first.refundId, "failed", "fee-first");
    expect(await refundMilestone(tx, f.milestone.id, 1000, reason)).toEqual(
      first,
    );
    const replacement = await refundMilestone(tx, f.milestone.id, 1000, {
      ...reason,
      requestId: crypto.randomUUID(),
    });
    expect(replacement.amountPesewas).toBe(3925);
    await expect(
      refundMilestone(tx, f.milestone.id, 1000, {
        ...reason,
        requestId: crypto.randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await applyRefundResultInTx(
      tx,
      replacement.refundId,
      "processed",
      "fee-second",
    );
    await expect(
      refundMilestone(tx, f.milestone.id, 1000, {
        ...reason,
        requestId: crypto.randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  }));

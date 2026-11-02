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
  scheduledTasks,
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
  retryPayoutForAdmin,
  releaseHeldPayoutInTx,
  splitPayouts,
  submitTransfer,
  payoutAttemptExpired,
  approveTransfer,
  applyTransferResult,
  holdUserPayouts,
  releaseUserPayouts,
} from "./service";
import { requireStepUp } from "../auth/stepUp";
import { requireAdminScope } from "../auth/admin";
import { withAuthContext } from "../auth/context";
import { verifyPayoutTask } from "../scheduler/payments";
import {
  configurePaymentDependencies,
  paymentDependencies,
} from "./dependencies";
import { DomainError } from "@gigwura/shared/errors";
import { allocationSchema } from "./allocation";
import { clock } from "../clock";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
async function available(
  tx: Parameters<Parameters<typeof rolledBack>[1]>[0],
  amount = 150000,
) {
  const f = await paymentFixture(tx);
  await tx
    .update(milestones)
    .set({ amountPesewas: amount })
    .where(eq(milestones.id, f.milestone.id));
  const init = await startFundingInTx(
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

it("finance review permits only earned withdrawals while suspended and a new hold revokes permission", async () =>
  rolledBack(db, async (tx) => {
    const f = await available(tx);
    const previous = paymentDependencies();
    configurePaymentDependencies({
      ...previous,
      requireStepUp,
      requireAdminScope: (id, _scope, db) =>
        requireAdminScope(id, "finance", db),
    });
    const asUser = <T>(id: string, scopes: string[], run: () => Promise<T>) =>
      withAuthContext(
        {
          userId: id,
          sessionId: crypto.randomUUID(),
          amr: [{ method: "otp", timestamp: Date.now() / 1000 }],
          emailVerified: true,
          phoneVerified: true,
          appMetadata: {
            role: scopes.length ? "admin" : "user",
            admin_scopes: scopes,
          },
        },
        run,
      );
    try {
      await tx
        .update(users)
        .set({
          status: "suspended",
          suspension: { reason_code: "off_platform_payment" },
        })
        .where(eq(users.id, f.freelancerId));
      await holdUserPayouts(tx, f.freelancerId, "suspended");
      await expect(
        asUser(f.freelancerId, [], () =>
          createPayoutsInTx(tx, f.freelancerId, "manual"),
        ),
      ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
      await expect(
        asUser(f.otherId, ["support"], () =>
          releaseUserPayouts(tx, f.freelancerId, f.otherId),
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await asUser(f.otherId, ["finance"], () =>
        releaseUserPayouts(tx, f.freelancerId, f.otherId),
      );
      await expect(
        asUser(f.freelancerId, [], () =>
          requireStepUp(f.freelancerId, "payout_method", tx),
        ),
      ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
      const [id] = await asUser(f.freelancerId, [], () =>
        createPayoutsInTx(tx, f.freelancerId, "manual"),
      );
      await preparePayout(tx, id!, providerFixture());
      const [payout] = await tx
        .select()
        .from(payouts)
        .where(eq(payouts.id, id!));
      expect(
        await approveTransfer(
          payout!.reference,
          payout!.amountPesewas,
          payout!.recipientCode,
          tx,
        ),
      ).toBe(true);
      await holdUserPayouts(tx, f.freelancerId, "review_reopened");
      expect(
        await approveTransfer(
          payout!.reference,
          payout!.amountPesewas,
          payout!.recipientCode,
          tx,
        ),
      ).toBe(false);
      const provider = providerFixture();
      provider.transfer = vi.fn(provider.transfer);
      await submitTransfer(id!, provider, tx);
      expect(provider.transfer).not.toHaveBeenCalled();
      await asUser(f.otherId, ["finance"], () =>
        releaseUserPayouts(tx, f.freelancerId, f.otherId),
      );
      await submitTransfer(id!, provider, tx);
      expect(provider.transfer).toHaveBeenCalledOnce();
      await applyTransferResultInTx(tx, payout!.reference, "success");
      expect(
        (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]
          ?.status,
      ).toBe("suspended");
      expect(
        (
          await tx
            .select()
            .from(ledgerAccounts)
            .where(eq(ledgerAccounts.id, `wallet:${f.freelancerId}:in_transit`))
        )[0]?.balancePesewas,
      ).toBe(0);
    } finally {
      configurePaymentDependencies(previous);
    }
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

it("reallocates a reversed middle payout slice with the exact original fee rounding", async () =>
  rolledBack(db, async (tx) => {
    const f = await available(tx, 750001);
    const ids = await createPayoutsInTx(tx, f.freelancerId, "auto");
    expect(ids).toHaveLength(3);
    for (const id of ids) {
      await preparePayout(tx, id, providerFixture());
      const [p] = await tx.select().from(payouts).where(eq(payouts.id, id));
      await applyTransferResultInTx(tx, p!.reference, "success");
    }
    const [middle] = await tx
      .select()
      .from(payouts)
      .where(eq(payouts.id, ids[1]!));
    await applyTransferResultInTx(tx, middle!.reference, "reversed");
    const [replacement] = await createPayoutsInTx(tx, f.freelancerId, "auto");
    await preparePayout(tx, replacement!, providerFixture());
    const [p] = await tx
      .select()
      .from(payouts)
      .where(eq(payouts.id, replacement!));
    await applyTransferResultInTx(tx, p!.reference, "success");
    const successful = (
      await tx.select().from(payouts).where(eq(payouts.userId, f.freelancerId))
    ).filter((item) => item.status === "success");
    let net = 0,
      fee = 0,
      gross = 0;
    for (const payout of successful) {
      const [journal] = await tx
        .select()
        .from(ledgerTransactions)
        .where(
          eq(
            ledgerTransactions.idempotencyKey,
            `payout_init:${payout.id}:${payout.attempt}`,
          ),
        );
      for (const slice of allocationSchema.parse(
        JSON.parse((journal!.refs as { allocations: string }).allocations),
      )) {
        net += slice.netPesewas;
        fee += slice.feePesewas;
        gross += slice.grossPesewas;
      }
    }
    expect({ net, fee, gross }).toEqual({
      net: 675001,
      fee: 75000,
      gross: 750001,
    });
  }));
it.each(["blocked", "rejected", "abandoned"] as const)(
  "verified %s releases transit once and holds automatic retry in both result paths",
  async (status) => {
    for (const path of ["verify-task", "direct-result"] as const)
      await rolledBack(db, async (tx) => {
        const f = await available(tx);
        const [id] = await createPayoutsInTx(tx, f.freelancerId, "auto");
        await preparePayout(tx, id!, providerFixture());
        const [p] = await tx.select().from(payouts).where(eq(payouts.id, id!));
        const provider = providerFixture({
          verifyTransfer: () =>
            Promise.resolve({
              reference: p!.reference,
              amount: p!.amountPesewas,
              currency: "GHS",
              status,
            }),
        });
        if (path === "verify-task")
          await verifyPayoutTask(tx, id!, 1000, provider);
        else await applyTransferResult(p!.reference, status, provider, tx);
        await applyTransferResult(p!.reference, status, provider, tx);
        const [updated] = await tx
          .select()
          .from(payouts)
          .where(eq(payouts.id, id!));
        expect(updated).toMatchObject({
          status: "failed",
          failureReason: `provider_${status}`,
          holdReason: `provider_${status}`,
        });
        expect(
          (
            await tx
              .select()
              .from(ledgerAccounts)
              .where(
                eq(ledgerAccounts.id, `wallet:${f.freelancerId}:in_transit`),
              )
          )[0]?.balancePesewas,
        ).toBe(0);
        expect(
          (
            await tx
              .select()
              .from(ledgerAccounts)
              .where(
                eq(ledgerAccounts.id, `wallet:${f.freelancerId}:available`),
              )
          )[0]?.balancePesewas,
        ).toBe(p!.amountPesewas);
        await expect(
          createPayoutsInTx(tx, f.freelancerId, "auto"),
        ).rejects.toMatchObject({ code: "PAYOUT_ON_HOLD" });
        await retryPayoutInTx(tx, id!);
        expect(
          (await tx.select().from(payouts).where(eq(payouts.id, id!)))[0]
            ?.reference,
        ).toBe(p!.reference);
        await retryPayoutInTx(tx, id!, true);
        expect(
          (await tx.select().from(payouts).where(eq(payouts.id, id!)))[0],
        ).toMatchObject({ status: "queued", attempt: 2, holdReason: null });
      });
  },
);

it.each(["retry", "release"] as const)(
  "admin payout %s shares caller authorization and rollback",
  async (operation) =>
    rolledBack(db, async (tx) => {
      const f = await available(tx);
      const [id] = await createPayoutsInTx(tx, f.freelancerId, "auto");
      if (operation === "retry") {
        await preparePayout(tx, id!, providerFixture());
        const [p] = await tx.select().from(payouts).where(eq(payouts.id, id!));
        await applyTransferResultInTx(tx, p!.reference, "failed");
      } else {
        await tx
          .update(payouts)
          .set({ status: "on_hold", holdReason: "Manual review" })
          .where(eq(payouts.id, id!));
      }
      const [before] = await tx
        .select()
        .from(payouts)
        .where(eq(payouts.id, id!));
      const tasksBefore = await tx
        .select()
        .from(scheduledTasks)
        .where(eq(scheduledTasks.refId, id!));
      const original = paymentDependencies();
      const action =
        operation === "retry" ? retryPayoutForAdmin : releaseHeldPayoutInTx;
      try {
        configurePaymentDependencies({
          ...original,
          requireAdminScope: (adminId, scope, actionTx) => {
            expect(scope).toBe("payments");
            expect(actionTx).toBeDefined();
            if (adminId !== f.otherId)
              return Promise.reject(new DomainError("FORBIDDEN"));
            return Promise.resolve();
          },
        });
        await expect(action(tx, id!, f.clientId)).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
        const auditFailure = new Error("Audit insert failed");
        await expect(
          tx.transaction(async (actionTx) => {
            await action(actionTx, id!, f.otherId);
            expect(
              (
                await actionTx.select().from(payouts).where(eq(payouts.id, id!))
              )[0]?.status,
            ).toBe("queued");
            throw auditFailure;
          }),
        ).rejects.toBe(auditFailure);
        expect(
          (await tx.select().from(payouts).where(eq(payouts.id, id!)))[0],
        ).toEqual(before);
        expect(
          await tx
            .select()
            .from(scheduledTasks)
            .where(eq(scheduledTasks.refId, id!)),
        ).toEqual(tasksBefore);
        await action(tx, id!, f.otherId);
        expect(
          (await tx.select().from(payouts).where(eq(payouts.id, id!)))[0]
            ?.status,
        ).toBe("queued");
        expect(
          await tx
            .select()
            .from(scheduledTasks)
            .where(eq(scheduledTasks.refId, id!)),
        ).toHaveLength(tasksBefore.length + 1);
      } finally {
        configurePaymentDependencies(original);
      }
    }),
);

import { afterAll, afterEach, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  contracts,
  payments,
  refunds,
  contractActivity,
  ledgerTransactions,
} from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "./fixtures";
import { startFundingInTx, applyVerifiedCharge } from "./funding";
import { refundMilestone, applyRefundResultInTx } from "./refunds";
import { configureRefundLifecycle } from "./refundLifecycle";
import { advanceContract, submitDelivery, approveDelivery } from "../contracts";

const url = process.env.DATABASE_URL!;
if (
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
afterEach(() => configureRefundLifecycle(null));

it.each(["refund-first", "release-first"])(
  "completes once after both refund and release settle: %s",
  async (order) =>
    rolledBack(db, async (tx) => {
      const f = await paymentFixture(tx);
      await tx
        .update(contracts)
        .set({ state: "active", currentMilestoneId: f.milestone.id })
        .where(eq(contracts.id, f.contract.id));
      const started = await startFundingInTx(
        tx,
        f.clientId,
        f.milestone.id,
        providerFixture(),
      );
      const [p] = await tx
        .select()
        .from(payments)
        .where(eq(payments.reference, started.reference));
      await applyVerifiedCharge(tx, p!.reference, chargeFor(p!));
      await submitDelivery(
        f.freelancerId,
        f.milestone.id,
        { message: "Completed the requested bookkeeping and reconciliation." },
        tx,
      );
      const refund = await refundMilestone(tx, f.milestone.id, 60000, {
        code: "accepted",
        requestedBy: f.clientId,
        requestId: crypto.randomUUID(),
      });
      const [wallet] = await tx.execute<{ held: string }>(
        sql`select in_securepay_pesewas as held from public.wallets where user_id=${f.freelancerId}::uuid`,
      );
      expect(Number(wallet!.held)).toBe(90000);
      let callbacks = 0;
      configureRefundLifecycle(async (sameTx, event) => {
        callbacks++;
        expect(event.contractId).toBe(f.contract.id);
        await advanceContract(sameTx, event.contractId);
      });
      if (order === "refund-first")
        await applyRefundResultInTx(
          tx,
          refund.refundId,
          "processed",
          "provider-fixture",
        );
      await approveDelivery(f.clientId, f.milestone.id, tx);
      if (order === "release-first") {
        expect(
          (
            await tx
              .select()
              .from(contracts)
              .where(eq(contracts.id, f.contract.id))
          )[0]?.state,
        ).toBe("active");
        await applyRefundResultInTx(
          tx,
          refund.refundId,
          "processed",
          "provider-fixture",
        );
      }
      await applyRefundResultInTx(
        tx,
        refund.refundId,
        "processed",
        "provider-fixture",
      );
      expect(callbacks).toBe(1);
      const [settledWallet] = await tx.execute<{ held: string }>(
        sql`select in_securepay_pesewas as held from public.wallets where user_id=${f.freelancerId}::uuid`,
      );
      expect(Number(settledWallet!.held)).toBe(0);
      expect(
        (
          await tx
            .select()
            .from(contracts)
            .where(eq(contracts.id, f.contract.id))
        )[0],
      ).toMatchObject({
        state: "completed",
        refundedPesewas: 60000,
        releasedPesewas: 90000,
      });
      expect(
        (
          await tx
            .select()
            .from(contractActivity)
            .where(eq(contractActivity.contractId, f.contract.id))
        ).filter((row) => row.type === "contract_completed"),
      ).toHaveLength(1);
    }),
);

it("rolls settlement back when contract orchestration fails and retries atomically", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    const started = await startFundingInTx(
      tx,
      f.clientId,
      f.milestone.id,
      providerFixture(),
    );
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, started.reference));
    await applyVerifiedCharge(tx, p!.reference, chargeFor(p!));
    const refund = await refundMilestone(tx, f.milestone.id, "remaining", {
      code: "accepted",
      requestedBy: f.clientId,
      requestId: crypto.randomUUID(),
    });
    const failure = new Error("Contract orchestration unavailable");
    configureRefundLifecycle(() => Promise.reject(failure));
    await expect(
      tx.transaction((nested) =>
        applyRefundResultInTx(
          nested,
          refund.refundId,
          "processed",
          "provider-fixture",
        ),
      ),
    ).rejects.toBe(failure);
    expect(
      (
        await tx.select().from(refunds).where(eq(refunds.id, refund.refundId))
      )[0]?.status,
    ).toBe("queued");
    expect(
      await tx
        .select()
        .from(ledgerTransactions)
        .where(
          eq(
            ledgerTransactions.idempotencyKey,
            `refund_processed:${refund.refundId}`,
          ),
        ),
    ).toHaveLength(0);
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]?.refundedPesewas,
    ).toBe(0);
    configureRefundLifecycle((sameTx, event) =>
      advanceContract(sameTx, event.contractId),
    );
    await applyRefundResultInTx(
      tx,
      refund.refundId,
      "processed",
      "provider-fixture",
    );
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]?.state,
    ).toBe("completed");
  }));

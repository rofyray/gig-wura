import { afterAll, afterEach, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  contracts,
  milestones,
  payments,
  ledgerTransactions,
} from "@gigwura/db";
import { configureFundingLifecycle } from "./fundingLifecycle";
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
afterEach(() => configureFundingLifecycle(null));

it("funds the first service milestone while requirements are pending and activates exactly once", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    await tx
      .update(contracts)
      .set({
        source: "service",
        state: "awaiting_requirements",
        currentMilestoneId: f.milestone.id,
      })
      .where(eq(contracts.id, f.contract.id));
    let activations = 0;
    configureFundingLifecycle(async (sameTx, event) => {
      activations++;
      expect(event).toEqual({
        contractId: f.contract.id,
        milestoneId: f.milestone.id,
        source: "service",
      });
      const [milestone] = await sameTx
        .select()
        .from(milestones)
        .where(eq(milestones.id, event.milestoneId));
      expect(milestone?.state).toBe("funded");
      await sameTx
        .update(milestones)
        .set({ dueDate: "2026-11-09" })
        .where(eq(milestones.id, event.milestoneId));
    });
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
    await applyVerifiedCharge(tx, init.reference, chargeFor(payment!));
    expect(activations).toBe(1);
    const [milestone] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.id, f.milestone.id));
    expect(milestone).toMatchObject({ state: "funded", dueDate: "2026-11-09" });
    expect(
      await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.idempotencyKey, `fund:${payment!.id}`)),
    ).toHaveLength(1);
  }));

it("rolls back service funding when orchestration is missing so a webhook retry can complete it", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    await tx
      .update(contracts)
      .set({
        source: "service",
        state: "awaiting_requirements",
        currentMilestoneId: f.milestone.id,
      })
      .where(eq(contracts.id, f.contract.id));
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
    await expect(
      tx.transaction((inner) =>
        applyVerifiedCharge(inner, init.reference, chargeFor(payment!)),
      ),
    ).rejects.toThrow("lifecycle is not configured");
    const [unchanged] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, payment!.id));
    expect(unchanged?.status).toBe("initialized");
    expect(
      await tx
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.idempotencyKey, `fund:${payment!.id}`)),
    ).toHaveLength(0);
    configureFundingLifecycle(() => Promise.resolve());
    await applyVerifiedCharge(tx, init.reference, chargeFor(payment!));
    const [completed] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, payment!.id));
    expect(completed?.status).toBe("success");
  }));

it("does not extend funding permission to paused contracts, later milestones, or custom offers awaiting requirements", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    for (const change of [
      { source: "service" as const, state: "paused" as const, seq: 1 },
      {
        source: "service" as const,
        state: "awaiting_requirements" as const,
        seq: 2,
      },
      {
        source: "custom_offer" as const,
        state: "awaiting_requirements" as const,
        seq: 1,
      },
    ]) {
      await tx
        .update(contracts)
        .set({
          source: change.source,
          state: change.state,
          currentMilestoneId: f.milestone.id,
        })
        .where(eq(contracts.id, f.contract.id));
      await tx
        .update(milestones)
        .set({ seq: change.seq })
        .where(eq(milestones.id, f.milestone.id));
      await expect(
        startFundingInTx(tx, f.clientId, f.milestone.id, providerFixture()),
      ).rejects.toMatchObject({ code: "MILESTONE_NOT_FUNDABLE" });
    }
  }));

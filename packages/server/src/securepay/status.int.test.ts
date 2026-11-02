import { afterAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createDatabase, payments, milestones, refunds } from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "./fixtures";
import {
  startFundingInTx,
  applyVerifiedCharge,
  getFundingStatus,
} from "./funding";
import { readFundingStatus } from "./status";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
it("only the payer sees status; duplicate success and refund rows never claim applied funding", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      initialized = await startFundingInTx(
        tx,
        f.clientId,
        f.milestone.id,
        providerFixture(),
      );
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, initialized.reference));
    await applyVerifiedCharge(tx, p!.reference, chargeFor(p!));
    expect(await readFundingStatus(f.otherId, p!.reference, tx)).toBeNull();
    expect(await readFundingStatus(f.clientId, p!.reference, tx)).toMatchObject(
      { paymentStatus: "success", fundingApplied: true, refundStatus: null },
    );
    const [duplicate] = await tx
      .insert(payments)
      .values({
        contractId: f.contract.id,
        milestoneId: f.milestone.id,
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        amountPesewas: 150000,
        processingFeePesewas: 2925,
        totalPesewas: 152925,
        reference: `gw-duplicate-${f.milestone.id}`,
        attempt: 2,
        status: "success",
      })
      .returning();
    expect(
      await readFundingStatus(f.clientId, duplicate!.reference, tx),
    ).toMatchObject({
      paymentStatus: "success",
      milestoneState: "funded",
      fundingApplied: false,
    });
    await tx
      .insert(refunds)
      .values({
        paymentId: p!.id,
        milestoneId: f.milestone.id,
        amountPesewas: 1000,
        reason: "partial",
        status: "queued",
      });
    expect(await readFundingStatus(f.clientId, p!.reference, tx)).toMatchObject(
      { fundingApplied: false, refundStatus: "queued" },
    );
  }));
it("status polling verifies an old pending attempt at most once per thirty seconds", async () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      initialized = await startFundingInTx(
        tx,
        f.clientId,
        f.milestone.id,
        providerFixture(),
      );
    const [p] = await tx
      .update(payments)
      .set({ createdAt: new Date(Date.now() - 65000) })
      .where(eq(payments.reference, initialized.reference))
      .returning();
    const verify = vi.fn(() =>
        Promise.resolve(chargeFor(p!, { status: "pending" })),
      ),
      provider = providerFixture({ verify });
    expect(
      await getFundingStatus(f.otherId, p!.reference, provider, tx),
    ).toBeNull();
    expect(verify).not.toHaveBeenCalled();
    await getFundingStatus(f.clientId, p!.reference, provider, tx);
    await getFundingStatus(f.clientId, p!.reference, provider, tx);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(
      (
        await tx
          .select()
          .from(milestones)
          .where(eq(milestones.id, f.milestone.id))
      )[0]?.state,
    ).toBe("funding_pending");
  }));

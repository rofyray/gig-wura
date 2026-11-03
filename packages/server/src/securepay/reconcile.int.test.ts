import { afterAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  payments,
  milestones,
  safetyEvents,
} from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "./fixtures";
import { startFundingInTx } from "./funding";
import { reconcilePayments, getPaymentsHealth } from "./reconcile";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
it("dry-run detects missed funding without writes, then reconciliation repairs the verified charge", async () =>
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
    const charge = chargeFor(p!);
    const provider = providerFixture({
      listTransactions: () => Promise.resolve([charge]),
      verify: () => Promise.resolve(charge),
      listTransfers: () => Promise.resolve([]),
    });
    const before = (await tx.select().from(safetyEvents)).length;
    const dry = await reconcilePayments({ db: tx, provider, dryRun: true });
    expect(dry.mismatches).toContainEqual({
      kind: "missing_fund",
      reference: p!.reference,
    });
    expect(dry.balanceDelta).toBe(
      dry.paystackBalancePesewas! - dry.cashBalancePesewas,
    );
    expect(
      (
        await tx
          .select()
          .from(milestones)
          .where(eq(milestones.id, f.milestone.id))
      )[0]?.state,
    ).toBe("funding_pending");
    expect((await tx.select().from(safetyEvents)).length).toBe(before);
    await reconcilePayments({ db: tx, provider });
    expect(
      (
        await tx
          .select()
          .from(milestones)
          .where(eq(milestones.id, f.milestone.id))
      )[0]?.state,
    ).toBe("funded");
    expect(
      (await reconcilePayments({ db: tx, provider, dryRun: true })).mismatches,
    ).not.toContainEqual({ kind: "missing_fund", reference: p!.reference });
    const latest = (await getPaymentsHealth(tx)).lastReconcile as Record<
      string,
      unknown
    >;
    expect(latest).toMatchObject({
      reason: "reconcile_completed",
      mismatches: [{ kind: "missing_fund", reference: p!.reference }],
    });
    expect(latest.cashBalancePesewas).toBeTypeOf("number");
    expect(latest.paystackBalancePesewas).toBeTypeOf("number");
  }));

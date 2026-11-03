import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  contracts,
  milestones,
  payments,
  users,
  offers,
  jobs,
  subcategories,
  type Transaction,
} from "@gigwura/db";
import { withAuthContext } from "../auth/context";
import { listNeedsYou } from "../contracts/queries";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "../securepay/fixtures";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
import { releaseMilestone, applyDisputeSplit } from "../securepay/release";
import {
  clientDashboard,
  freelancerDashboard,
  dashboardNeedsYou,
  earningsStatement,
  earningsSummary,
  currentEarningsPeriod,
} from "./index";
const url = process.env.DATABASE_URL!;
if (
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Dashboard tests require the local database");
const { db, close } = createDatabase(url);
afterAll(close);
function asUser<T>(userId: string, run: () => T) {
  return withAuthContext(
    {
      userId,
      sessionId: randomUUID(),
      amr: [],
      appMetadata: {},
      emailVerified: true,
      phoneVerified: false,
    },
    run,
  );
}
async function fixture(tx: Transaction) {
  const f = await paymentFixture(tx);
  await tx
    .update(users)
    .set({ isClient: true })
    .where(eq(users.id, f.clientId));
  await tx
    .update(users)
    .set({ isFreelancer: true, activeMode: "freelancer" })
    .where(eq(users.id, f.freelancerId));
  await tx
    .update(contracts)
    .set({ state: "active" })
    .where(eq(contracts.id, f.contract.id));
  const [subcategory] = await tx.select().from(subcategories).limit(1);
  const [job] = await tx
    .insert(jobs)
    .values({
      clientId: f.clientId,
      title: "Dashboard owned job",
      categoryId: subcategory!.categoryId,
      subcategoryId: subcategory!.id,
    })
    .returning();
  await tx
    .update(contracts)
    .set({ jobId: job!.id })
    .where(eq(contracts.id, f.contract.id));
  return { ...f, job: job! };
}
async function fund(tx: Transaction, f: Awaited<ReturnType<typeof fixture>>) {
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
  await applyVerifiedCharge(tx, payment!.reference, chargeFor(payment!));
}
it("reads only owned contracts, jobs and receipt-backed payments and reconciles release earnings to the wallet", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const foreign = await fixture(tx);
    await fund(tx, f);
    await fund(tx, foreign);
    const client = await asUser(f.clientId, () =>
      clientDashboard(f.clientId, tx),
    );
    expect(client.contracts.map((row) => row.id)).toEqual([f.contract.id]);
    expect(client.contracts[0]!.inSecurePay).toBe(150000);
    expect(client.jobs.map((row) => row.id)).toEqual([f.job.id]);
    expect(client.payments).toHaveLength(1);
    expect(client.payments[0]!.receiptId).toBeTruthy();
    await tx
      .update(milestones)
      .set({ state: "submitted" })
      .where(eq(milestones.id, f.milestone.id));
    await releaseMilestone(tx, f.milestone.id, "client");
    const period = currentEarningsPeriod();
    const summary = await asUser(f.freelancerId, () =>
      earningsSummary(f.freelancerId, period, tx),
    );
    const rows = await asUser(f.freelancerId, () =>
      earningsStatement(f.freelancerId, period, tx),
    );
    const dashboard = await asUser(f.freelancerId, () =>
      freelancerDashboard(f.freelancerId, tx),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      gross: 150000,
      fee: 15000,
      net: 135000,
      clientId: f.clientId,
      categoryId: f.job.categoryId,
    });
    expect(summary.totals).toEqual({
      gross: 150000,
      fee: 15000,
      net: 135000,
      lifetime: 135000,
      thisMonth: 135000,
      lastMonth: 0,
    });
    expect(summary.byClient).toMatchObject([{ id: f.clientId, net: 135000 }]);
    expect(summary.byCategory).toMatchObject([
      { id: f.job.categoryId, net: 135000 },
    ]);
    expect(dashboard.wallet.clearing).toBe(summary.totals.net);
    expect(dashboard.contracts[0]!.inSecurePay).toBe(0);
    expect(
      await asUser(f.freelancerId, () =>
        earningsStatement(
          f.freelancerId,
          { from: "2000-01-01", to: "2000-01-31" },
          tx,
        ),
      ),
    ).toEqual([]);
    await expect(
      asUser(f.clientId, () => earningsStatement(f.freelancerId, period, tx)),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(
      asUser(f.clientId, () => earningsSummary(f.clientId, period, tx)),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      asUser(f.freelancerId, () => clientDashboard(f.clientId, tx)),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(
      asUser(f.freelancerId, () =>
        earningsStatement(f.freelancerId, { from: "bad", to: "bad" }, tx),
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  }));
it("reports only the released principal and fee for a partial dispute award", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await fund(tx, f);
    await tx
      .update(milestones)
      .set({ state: "in_dispute" })
      .where(eq(milestones.id, f.milestone.id));
    await applyDisputeSplit(tx, f.milestone.id, {
      toFreelancerPesewas: 90000,
      toClientPesewas: 60000,
      decidedBy: f.clientId,
      disputeId: randomUUID(),
    });
    const rows = await asUser(f.freelancerId, () =>
      earningsStatement(f.freelancerId, currentEarningsPeriod(), tx),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ gross: 90000, fee: 9000, net: 81000 });
  }));
it("filters NeedsYou mode before the mixed 25-item window and rejects foreign or disabled accounts", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx
      .update(users)
      .set({ isFreelancer: true })
      .where(eq(users.id, f.clientId));
    // No work item obscures the deliberately saturated incoming-offer window.
    await tx
      .update(contracts)
      .set({ state: "completed" })
      .where(eq(contracts.id, f.contract.id));
    const expiresAt = new Date(Date.now() + 86400000);
    const opposite = await tx
      .insert(offers)
      .values(
        Array.from({ length: 26 }, () => ({
          clientId: f.otherId,
          freelancerId: f.clientId,
          createdBy: "client" as const,
          source: "custom_offer" as const,
          terms: {},
          expiresAt,
        })),
      )
      .returning();
    const [clientOffer] = await tx
      .insert(offers)
      .values({
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        createdBy: "freelancer",
        source: "custom_offer",
        terms: {},
        expiresAt,
      })
      .returning();
    expect(await listNeedsYou(f.clientId, tx)).toHaveLength(25);
    expect(
      await asUser(f.clientId, () =>
        dashboardNeedsYou(f.clientId, "client", tx),
      ),
    ).toMatchObject([{ id: clientOffer!.id, kind: "offer" }]);
    const freelance = await asUser(f.clientId, () =>
      dashboardNeedsYou(f.clientId, "freelancer", tx),
    );
    expect(freelance).toHaveLength(25);
    expect(
      freelance.every((item) => opposite.some((row) => row.id === item.id)),
    ).toBe(true);
    await expect(
      asUser(f.otherId, () => dashboardNeedsYou(f.clientId, "client", tx)),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await tx
      .update(users)
      .set({ status: "deleted" })
      .where(eq(users.id, f.clientId));
    await expect(
      asUser(f.clientId, () => dashboardNeedsYou(f.clientId, "client", tx)),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));

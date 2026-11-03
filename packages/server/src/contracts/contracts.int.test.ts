import { randomUUID } from "node:crypto";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  clientProfiles,
  freelancerProfiles,
  contracts,
  milestones,
  payments,
  scheduledTasks,
  contractActivity,
  contractRequests,
  notifications,
  deliveries,
  offers,
  jobs,
  proposals,
  conciergeRequests,
  blocks,
  type Transaction,
} from "@gigwura/db";
import {
  sendOffer,
  acceptOffer,
  endContract,
  getContractFiles,
  getContractView,
  advanceContract,
  effectiveWorkState,
  submitDelivery,
  requestRevision,
  approveDelivery,
  approveDeliveryTx,
  openCycle,
  pauseRetainer,
  resumeRetainer,
  cancelRetainer,
} from "./index";
import {
  submitRequirements,
  serviceRequirementsDeadline,
} from "../services/requirements";
import { refundMilestone, applyRefundResultInTx } from "../securepay/refunds";
import {
  enqueueTask,
  runDueTasks,
  retryDelaysMs,
  type TaskHandler,
} from "../scheduler/queue";
import { contractTaskHandlers } from "./tasks";
import { clock } from "../clock";
import { rolledBack, providerFixture, chargeFor } from "../securepay/fixtures";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  new URL(url).port !== "56322" ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
)
  throw new Error("Local DB only");
const { db, close } = createDatabase(url);
afterAll(close);
afterEach(() => vi.restoreAllMocks());
const terms = {
  type: "milestones" as const,
  title: "Monthly bookkeeping setup",
  description: "Set up bookkeeping and reconcile the full month's accounts.",
  revisionsPerDelivery: 1,
  milestones: [
    { title: "Set up books", amountPesewas: 100000 },
    { title: "Final reconciliation", amountPesewas: 100000 },
  ],
};
async function fixture(tx: Transaction) {
  const clientId = randomUUID(),
    freelancerId = randomUUID(),
    otherId = randomUUID();
  for (const id of [clientId, freelancerId, otherId])
    await tx.execute(
      sql`insert into auth.users(id,email) values(${id},${`${id}@example.test`})`,
    );
  await tx
    .update(users)
    .set({ isClient: true, displayName: "Client" })
    .where(eq(users.id, clientId));
  await tx
    .update(users)
    .set({ isFreelancer: true, displayName: "Freelancer" })
    .where(eq(users.id, freelancerId));
  await tx
    .insert(clientProfiles)
    .values({ userId: clientId, entityType: "individual" });
  await tx.insert(freelancerProfiles).values({
    userId: freelancerId,
    handle: `con-${freelancerId.slice(0, 20)}`,
    kycStatus: "verified",
    applicationStatus: "approved",
    published: true,
  });
  return { clientId, freelancerId, otherId };
}
async function fund(tx: Transaction, clientId: string, milestoneId: string) {
  await startFundingInTx(tx, clientId, milestoneId, providerFixture());
  const [payment] = await tx
    .select()
    .from(payments)
    .where(eq(payments.milestoneId, milestoneId));
  await applyVerifiedCharge(tx, payment!.reference, chargeFor(payment!));
}
it("acceptance snapshots fees, denies wrong recipient/block/expiry, and returns existing contract on retry", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      offer = await sendOffer(
        f.freelancerId,
        { source: "custom_offer", clientId: f.clientId, terms },
        tx,
      );
    await expect(
      acceptOffer(f.freelancerId, offer.id, tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await tx
      .insert(blocks)
      .values({ blockerId: f.clientId, blockedId: f.freelancerId });
    await expect(acceptOffer(f.clientId, offer.id, tx)).rejects.toMatchObject({
      code: "BLOCKED",
    });
    await tx.delete(blocks).where(eq(blocks.blockerId, f.clientId));
    const result = await acceptOffer(f.clientId, offer.id, tx);
    expect(await acceptOffer(f.clientId, offer.id, tx)).toEqual(result);
    const [c] = await tx
      .select()
      .from(contracts)
      .where(eq(contracts.id, result.contractId));
    expect(c).toMatchObject({
      state: "active",
      platformFeeBps: 1000,
      processingFeeBps: 195,
      valuePesewas: 200000,
    });
    const ms = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, c!.id))
      .orderBy(milestones.seq);
    expect(ms.map((m) => m.state)).toEqual(["awaiting_funding", "scheduled"]);
    const expired = await sendOffer(
      f.freelancerId,
      { source: "custom_offer", clientId: f.clientId, terms },
      tx,
    );
    await tx
      .update(offers)
      .set({ expiresAt: new Date("2020-01-01") })
      .where(eq(offers.id, expired.id));
    await expect(acceptOffer(f.clientId, expired.id, tx)).rejects.toMatchObject(
      { code: "OFFER_EXPIRED" },
    );
  }));
it("fund → deliver → revise → resubmit → approve → second milestone auto approve records balanced journals and completes", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      offer = await sendOffer(
        f.freelancerId,
        { source: "custom_offer", clientId: f.clientId, terms },
        tx,
      ),
      { contractId } = await acceptOffer(f.clientId, offer.id, tx);
    const ms = await tx
        .select()
        .from(milestones)
        .where(eq(milestones.contractId, contractId))
        .orderBy(milestones.seq),
      first = ms[0]!,
      second = ms[1]!;
    await expect(
      submitDelivery(
        f.freelancerId,
        first.id,
        { message: "The work is ready for review" },
        tx,
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await fund(tx, f.clientId, first.id);
    await expect(
      endContract(f.clientId, contractId, "other", undefined, tx),
    ).rejects.toMatchObject({ code: "FUNDED_WORK_OUTSTANDING" });
    await submitDelivery(
      f.freelancerId,
      first.id,
      { message: "The work is ready for review" },
      tx,
    );
    await requestRevision(
      f.clientId,
      first.id,
      "Please correct the opening balance",
      tx,
    );
    await submitDelivery(
      f.freelancerId,
      first.id,
      { message: "The opening balance is now corrected" },
      tx,
    );
    await expect(
      requestRevision(
        f.clientId,
        first.id,
        "Please change the balance again",
        tx,
      ),
    ).rejects.toMatchObject({ code: "REVISIONS_EXHAUSTED" });
    const tasks = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, first.id));
    expect(
      tasks
        .filter((t) => t.type === "auto_approve")
        .map((t) => t.status)
        .sort(),
    ).toEqual(["cancelled", "pending"]);
    await approveDelivery(f.clientId, first.id, tx);
    await approveDelivery(f.clientId, first.id, tx);
    expect(
      (
        await tx.select().from(milestones).where(eq(milestones.id, second.id))
      )[0]!.state,
    ).toBe("awaiting_funding");
    await fund(tx, f.clientId, second.id);
    await submitDelivery(
      f.freelancerId,
      second.id,
      { message: "Final reconciled accounts are ready" },
      tx,
    );
    vi.spyOn(clock, "now").mockReturnValue(
      new Date(Date.now() + 10 * 86400000),
    );
    await approveDeliveryTx(tx, second.id, "auto");
    await approveDeliveryTx(tx, second.id, "auto");
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, contractId))
      )[0]!,
    ).toMatchObject({ state: "completed", releasedPesewas: 200000 });
    const activity = await tx
      .select()
      .from(contractActivity)
      .where(eq(contractActivity.contractId, contractId));
    expect(
      activity.filter((a) => a.type === "milestone_released"),
    ).toHaveLength(2);
    const balance = await tx.execute<{ mismatch: number }>(
      sql`select count(*)::int mismatch from (select transaction_id from ledger_postings group by transaction_id having sum(debit_pesewas)<>sum(credit_pesewas)) x`,
    );
    expect(balance[0]!.mismatch).toBe(0);
  }));
it("monthly cycles, pause/resume and notice stop renewal exactly at final cycle", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    vi.spyOn(clock, "now").mockReturnValue(new Date("2026-11-02T12:00:00Z"));
    const monthly = {
      type: "monthly",
      title: terms.title,
      description: terms.description,
      revisionsPerDelivery: 1,
      monthly: {
        amountPesewas: 100000,
        deliverables: ["Reconcile accounts"],
        firstCycleStartDate: "2026-11-02",
        noticeDays: 7,
      },
    };
    const offer = await sendOffer(
        f.freelancerId,
        { source: "custom_offer", clientId: f.clientId, terms: monthly },
        tx,
      ),
      { contractId } = await acceptOffer(f.clientId, offer.id, tx);
    let [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId));
    await fund(tx, f.clientId, m!.id);
    await submitDelivery(
      f.freelancerId,
      m!.id,
      { message: "The monthly accounts are reconciled", checklist: [true] },
      tx,
    );
    await approveDelivery(f.clientId, m!.id, tx);
    await pauseRetainer(f.clientId, contractId, tx);
    vi.spyOn(clock, "now").mockReturnValue(new Date("2026-11-29T12:00:00Z"));
    await openCycle(tx, contractId);
    expect(
      await tx
        .select()
        .from(milestones)
        .where(eq(milestones.contractId, contractId)),
    ).toHaveLength(1);
    await resumeRetainer(f.clientId, contractId, tx);
    const rows = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId))
      .orderBy(milestones.seq);
    m = rows[1];
    expect(m).toMatchObject({
      cycleStart: "2026-12-02",
      cycleEnd: "2027-01-01",
    });
    await fund(tx, f.clientId, m!.id);
    await submitDelivery(
      f.freelancerId,
      m!.id,
      { message: "Second month reconciled accounts are ready" },
      tx,
    );
    await approveDelivery(f.clientId, m!.id, tx);
    vi.spyOn(clock, "now").mockReturnValue(new Date("2026-12-30T12:00:00Z"));
    await openCycle(tx, contractId);
    const third = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId))
      .orderBy(milestones.seq);
    m = third[2];
    expect(m).toMatchObject({
      cycleStart: "2027-01-02",
      cycleEnd: "2027-02-01",
    });
    expect(await cancelRetainer(f.freelancerId, contractId, tx)).toEqual({
      endsAfterCycle: 3,
    });
    await fund(tx, f.clientId, m!.id);
    await submitDelivery(
      f.freelancerId,
      m!.id,
      { message: "The final monthly accounts are ready" },
      tx,
    );
    await approveDelivery(f.clientId, m!.id, tx);
    await openCycle(tx, contractId);
    expect(
      await tx
        .select()
        .from(milestones)
        .where(eq(milestones.contractId, contractId)),
    ).toHaveLength(3);
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, contractId))
      )[0]!.state,
    ).toBe("completed");
  }));
it("two connections accepting simultaneously create one contract and one milestone set", async () => {
  const f = await db.transaction(fixture);
  const offer = await sendOffer(
    f.freelancerId,
    { source: "custom_offer", clientId: f.clientId, terms },
    db,
  );
  try {
    const [a, b] = await Promise.all([
      acceptOffer(f.clientId, offer.id, db),
      acceptOffer(f.clientId, offer.id, db),
    ]);
    expect(a).toEqual(b);
    expect(
      await db.select().from(contracts).where(eq(contracts.offerId, offer.id)),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(milestones)
        .where(eq(milestones.contractId, a.contractId)),
    ).toHaveLength(2);
  } finally {
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local session_replication_role=replica`);
      const [c] = await tx
        .select()
        .from(contracts)
        .where(eq(contracts.offerId, offer.id));
      await tx.execute(
        sql`delete from notification_outbox where user_id in (${f.clientId},${f.freelancerId})`,
      );
      await tx.execute(
        sql`delete from notifications where user_id in (${f.clientId},${f.freelancerId})`,
      );
      await tx.execute(
        sql`delete from message_reads where conversation_id in (select id from conversations where user_a in (${f.clientId},${f.freelancerId}) or user_b in (${f.clientId},${f.freelancerId}))`,
      );
      await tx.execute(
        sql`delete from messages where conversation_id in (select id from conversations where user_a in (${f.clientId},${f.freelancerId}) or user_b in (${f.clientId},${f.freelancerId}))`,
      );
      await tx.execute(
        sql`delete from conversations where user_a in (${f.clientId},${f.freelancerId}) or user_b in (${f.clientId},${f.freelancerId})`,
      );
      await tx
        .update(offers)
        .set({ contractId: null })
        .where(eq(offers.id, offer.id));
      if (c) {
        await tx.execute(
          sql`delete from contract_activity where contract_id=${c.id}`,
        );
        await tx
          .update(contracts)
          .set({ currentMilestoneId: null })
          .where(eq(contracts.id, c.id));
        await tx.delete(milestones).where(eq(milestones.contractId, c.id));
        await tx.delete(contracts).where(eq(contracts.id, c.id));
      }
      await tx.delete(scheduledTasks).where(eq(scheduledTasks.refId, offer.id));
      await tx.delete(offers).where(eq(offers.id, offer.id));
      for (const uid of [f.clientId, f.freelancerId, f.otherId]) {
        await tx.execute(
          sql`delete from freelancer_profiles where user_id=${uid}`,
        );
        await tx.execute(sql`delete from client_profiles where user_id=${uid}`);
        await tx.execute(sql`delete from users where id=${uid}`);
        await tx.execute(sql`delete from auth.users where id=${uid}`);
      }
    });
  }
});

it("proposal acceptance alone hires and fills; stale scope and concierge shortlist are rechecked", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const [job] = await tx
      .insert(jobs)
      .values({
        clientId: f.clientId,
        title: terms.title,
        description: terms.description,
        categoryId: "accounting-finance",
        subcategoryId: "bookkeeping",
        status: "open",
      })
      .returning();
    const [proposal] = await tx
      .insert(proposals)
      .values({
        jobId: job!.id,
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        coverLetter:
          "I will set up clear bookkeeping records and reconcile the full month's accounts.",
        pricing: { kind: "milestones", milestones: terms.milestones },
        feePreview: {},
      })
      .returning();
    const offer = await sendOffer(
      f.clientId,
      { source: "proposal", proposalId: proposal!.id, terms },
      tx,
    );
    expect(
      (await tx.select().from(jobs).where(eq(jobs.id, job!.id)))[0]!.status,
    ).toBe("open");
    expect(
      (
        await tx.select().from(proposals).where(eq(proposals.id, proposal!.id))
      )[0]!.status,
    ).toBe("submitted");
    await acceptOffer(f.freelancerId, offer.id, tx);
    expect(
      (await tx.select().from(jobs).where(eq(jobs.id, job!.id)))[0]!.status,
    ).toBe("filled");
    expect(
      (
        await tx.select().from(proposals).where(eq(proposals.id, proposal!.id))
      )[0]!.status,
    ).toBe("hired");
    const [request] = await tx
      .insert(conciergeRequests)
      .values({
        clientId: f.clientId,
        contact: {},
        need: terms.description,
        status: "sent",
        shortlist: [{ freelancerId: f.freelancerId }],
      })
      .returning();
    await expect(
      sendOffer(
        f.freelancerId,
        {
          source: "concierge",
          clientId: f.otherId,
          freelancerId: f.freelancerId,
          conciergeRequestId: request!.id,
          terms,
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const concierge = await sendOffer(
      f.freelancerId,
      {
        source: "concierge",
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        conciergeRequestId: request!.id,
        terms,
      },
      tx,
    );
    await tx
      .update(conciergeRequests)
      .set({ shortlist: [] })
      .where(eq(conciergeRequests.id, request!.id));
    await expect(
      acceptOffer(f.clientId, concierge.id, tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));

it("open requests pause approval and reminder workers; a restarted deadline rejects the old task", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const offer = await sendOffer(
      f.freelancerId,
      { source: "custom_offer", clientId: f.clientId, terms },
      tx,
    );
    const { contractId } = await acceptOffer(f.clientId, offer.id, tx);
    const [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId))
      .orderBy(milestones.seq);
    await fund(tx, f.clientId, m!.id);
    await submitDelivery(
      f.freelancerId,
      m!.id,
      { message: "Reconciled accounts are ready" },
      tx,
    );
    const tasks = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, m!.id));
    const auto = tasks.find((t) => t.type === "auto_approve")!;
    const reminder = tasks.find((t) => t.type === "remind_approval")!;
    const [request] = await tx
      .insert(contractRequests)
      .values({
        contractId,
        type: "cancel_contract",
        requestedBy: f.clientId,
        reasonCode: "other",
        respondBy: auto.runAt,
      })
      .returning();
    vi.spyOn(clock, "now").mockReturnValue(reminder.runAt);
    await contractTaskHandlers.remind_approval(reminder, tx);
    expect(
      (
        await tx
          .select()
          .from(notifications)
          .where(eq(notifications.userId, f.clientId))
      ).filter((n) => n.type === "auto_approve_reminder"),
    ).toHaveLength(0);
    vi.spyOn(clock, "now").mockReturnValue(auto.runAt);
    await contractTaskHandlers.auto_approve(auto, tx);
    await expect(approveDelivery(f.clientId, m!.id, tx)).rejects.toMatchObject({
      code: "ILLEGAL_TRANSITION",
    });
    await tx
      .update(contractRequests)
      .set({ status: "withdrawn" })
      .where(eq(contractRequests.id, request!.id));
    const fresh = new Date(auto.runAt.getTime() + 5 * 86400000);
    await tx
      .update(milestones)
      .set({ autoApproveAt: fresh })
      .where(eq(milestones.id, m!.id));
    const reminderRetryAt = new Date(fresh.getTime() - 2 * 86400000 + 60000);
    vi.spyOn(clock, "now").mockReturnValue(reminderRetryAt);
    await contractTaskHandlers.remind_approval(
      { ...reminder, runAt: reminderRetryAt },
      tx,
    );
    expect(
      (
        await tx
          .select()
          .from(notifications)
          .where(eq(notifications.userId, f.clientId))
      ).filter((n) => n.type === "auto_approve_reminder"),
    ).toHaveLength(0);
    await contractTaskHandlers.remind_approval(
      {
        ...reminder,
        runAt: reminderRetryAt,
        dedupeKey: `remind_approval:${m!.id}:${fresh.getTime() * 10 + 3}`,
      },
      tx,
    );
    expect(
      (
        await tx
          .select()
          .from(notifications)
          .where(eq(notifications.userId, f.clientId))
      ).filter((n) => n.type === "auto_approve_reminder"),
    ).toHaveLength(1);
    vi.spyOn(clock, "now").mockReturnValue(fresh);
    await contractTaskHandlers.auto_approve(auto, tx);
    expect(
      (await tx.select().from(milestones).where(eq(milestones.id, m!.id)))[0]!
        .state,
    ).toBe("submitted");
    await contractTaskHandlers.auto_approve(
      {
        ...auto,
        runAt: fresh,
        dedupeKey: `auto_approve:${m!.id}:${fresh.getTime()}`,
      },
      tx,
    );
    expect(
      (await tx.select().from(milestones).where(eq(milestones.id, m!.id)))[0]!
        .state,
    ).toBe("released");
  }));

it("file pagination preserves tied microsecond timestamps without dropping attachment groups", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const offer = await sendOffer(
      f.freelancerId,
      { source: "custom_offer", clientId: f.clientId, terms },
      tx,
    );
    const { contractId } = await acceptOffer(f.clientId, offer.id, tx);
    const [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId))
      .orderBy(milestones.seq);
    for (let i = 0; i < 27; i++)
      await tx.insert(deliveries).values({
        contractId,
        milestoneId: m!.id,
        message: "File pagination fixture",
        files: [
          {
            path: `contracts/${contractId}/${randomUUID()}.pdf`,
            name: `File ${i}.pdf`,
            mime: "application/pdf",
            size: 100,
          },
        ],
        createdAt: sql`'2026-11-02T12:00:00.123456Z'::timestamptz`,
      });
    const first = await getContractFiles(f.clientId, contractId, undefined, tx);
    expect(first.files).toHaveLength(25);
    expect(first.nextCursor).toBeTruthy();
    const second = await getContractFiles(
      f.clientId,
      contractId,
      first.nextCursor!,
      tx,
    );
    expect(second.files).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    expect(
      new Set([...first.files, ...second.files].map((f) => f.path)).size,
    ).toBe(27);
  }));

it.each(["funded", "submitted", "revision_requested"] as const)(
  "accepted partial refund at %s preserves work and holds the next milestone until residual approval",
  (stage) =>
    rolledBack(db, async (tx) => {
      const f = await fixture(tx),
        offer = await sendOffer(
          f.freelancerId,
          { source: "custom_offer", clientId: f.clientId, terms },
          tx,
        ),
        { contractId } = await acceptOffer(f.clientId, offer.id, tx);
      const ms = await tx
          .select()
          .from(milestones)
          .where(eq(milestones.contractId, contractId))
          .orderBy(milestones.seq),
        m = ms[0]!,
        next = ms[1]!;
      await fund(tx, f.clientId, m.id);
      if (stage !== "funded")
        await submitDelivery(
          f.freelancerId,
          m.id,
          { message: "The full reconciled accounts are ready" },
          tx,
        );
      if (stage === "revision_requested")
        await requestRevision(
          f.clientId,
          m.id,
          "Please correct the closing balance",
          tx,
        );
      const [request] = await tx
        .insert(contractRequests)
        .values({
          contractId,
          milestoneId: m.id,
          type: "refund_milestone",
          amountPesewas: 35000,
          requestedBy: f.clientId,
          reasonCode: "other",
          status: "accepted",
          respondBy: new Date(),
        })
        .returning();
      const refund = await refundMilestone(tx, m.id, 35000, {
        code: "other",
        requestedBy: f.clientId,
        requestId: request!.id,
      });
      await applyRefundResultInTx(
        tx,
        refund.refundId,
        "processed",
        `local-${refund.refundId}`,
      );
      const [partial] = await tx
        .select()
        .from(milestones)
        .where(eq(milestones.id, m.id));
      expect(partial!.state).toBe("partially_refunded");
      expect(await effectiveWorkState(tx, partial!)).toBe(stage);
      await advanceContract(tx, contractId);
      expect(
        (
          await tx.select().from(milestones).where(eq(milestones.id, next.id))
        )[0]!.state,
      ).toBe("scheduled");
      if (stage === "submitted") {
        await expect(
          submitDelivery(
            f.freelancerId,
            m.id,
            { message: "Do not overwrite submitted work" },
            tx,
          ),
        ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
        const tasks = await tx
            .select()
            .from(scheduledTasks)
            .where(eq(scheduledTasks.refId, m.id)),
          old = tasks.find((t) => t.type === "auto_approve")!;
        const fresh = new Date(old.runAt.getTime() + 5 * 86400000);
        await tx
          .update(milestones)
          .set({ autoApproveAt: fresh })
          .where(eq(milestones.id, m.id));
        vi.spyOn(clock, "now").mockReturnValue(fresh);
        await contractTaskHandlers.auto_approve(old, tx);
        expect(
          (
            await tx.select().from(milestones).where(eq(milestones.id, m.id))
          )[0]!.state,
        ).toBe("partially_refunded");
        expect(
          (await getContractView(f.clientId, contractId, tx)).milestones[0]!
            .approvalToFreelancerPesewas,
        ).toBe(58500);
        await contractTaskHandlers.auto_approve(
          {
            ...old,
            runAt: fresh,
            dedupeKey: `auto_approve:${m.id}:${fresh.getTime()}`,
          },
          tx,
        );
      } else {
        await submitDelivery(
          f.freelancerId,
          m.id,
          { message: "The remaining work is ready for review" },
          tx,
        );
        const view = await getContractView(f.clientId, contractId, tx);
        expect(view.milestones[0]!.approvalToFreelancerPesewas).toBe(58500);
        await approveDelivery(f.clientId, m.id, tx);
      }
      const [released] = await tx
        .select()
        .from(milestones)
        .where(eq(milestones.id, m.id));
      expect(released).toMatchObject({
        state: "released",
        refundedPesewas: 35000,
        releasedToFreelancerPesewas: 58500,
        platformFeePesewas: 6500,
      });
      expect(
        (
          await tx.select().from(milestones).where(eq(milestones.id, next.id))
        )[0]!.state,
      ).toBe("awaiting_funding");
    }),
);

it("scheduler retry after a rolled-back approval releases once despite moving runAt", () =>
  rolledBack(db, async (tx) => {
    vi.spyOn(clock, "now").mockReturnValue(new Date("2001-01-01T00:00:00Z"));
    const f = await fixture(tx),
      offer = await sendOffer(
        f.freelancerId,
        { source: "custom_offer", clientId: f.clientId, terms },
        tx,
      ),
      { contractId } = await acceptOffer(f.clientId, offer.id, tx);
    const [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId))
      .orderBy(milestones.seq);
    await fund(tx, f.clientId, m!.id);
    await submitDelivery(
      f.freelancerId,
      m!.id,
      { message: "The reconciled accounts are ready" },
      tx,
    );
    const tasks = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, m!.id));
    const original = tasks.find((t) => t.type === "auto_approve")!;
    for (const task of tasks)
      if (task.id !== original.id)
        await tx
          .update(scheduledTasks)
          .set({ status: "cancelled" })
          .where(eq(scheduledTasks.id, task.id));
    vi.spyOn(clock, "now").mockReturnValue(original.runAt);
    // Keep the real worker and its savepoints inside this rollback-only fixture.
    vi.spyOn(db, "transaction").mockImplementation((fn) => tx.transaction(fn));
    let fail = true;
    const handler: TaskHandler = async (task, attempt) => {
      await contractTaskHandlers.auto_approve(task, attempt);
      if (fail) {
        fail = false;
        throw new Error(
          "Transient failure after release, before worker commit",
        );
      }
    };
    const options = {
      db,
      limit: 1,
      handlers: new Map([["auto_approve" as const, handler]]),
    };
    expect(await runDueTasks(options)).toEqual({
      done: 0,
      retried: 1,
      failed: 0,
    });
    expect(
      (await tx.select().from(milestones).where(eq(milestones.id, m!.id)))[0]!
        .state,
    ).toBe("submitted");
    const [retry] = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.id, original.id));
    expect(retry!.runAt.getTime()).toBe(
      original.runAt.getTime() + retryDelaysMs[0],
    );
    expect(retry!.dedupeKey).toBe(original.dedupeKey);
    vi.spyOn(clock, "now").mockReturnValue(retry!.runAt);
    expect(await runDueTasks(options)).toEqual({
      done: 1,
      retried: 0,
      failed: 0,
    });
    const [released] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.id, m!.id));
    expect(released).toMatchObject({
      state: "released",
      releasedToFreelancerPesewas: 90000,
    });
    expect(
      (
        await tx
          .select()
          .from(contractActivity)
          .where(eq(contractActivity.contractId, contractId))
      ).filter((a) => a.type === "milestone_released"),
    ).toHaveLength(1);
  }));

it("end requires accepted cancellation plus zero holds and journal-backed queued refund principal", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      offer = await sendOffer(
        f.freelancerId,
        { source: "custom_offer", clientId: f.clientId, terms },
        tx,
      ),
      { contractId } = await acceptOffer(f.clientId, offer.id, tx);
    const [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId))
      .orderBy(milestones.seq);
    await fund(tx, f.clientId, m!.id);
    const [request] = await tx
      .insert(contractRequests)
      .values({
        contractId,
        type: "cancel_contract",
        requestedBy: f.clientId,
        reasonCode: "other",
        status: "open",
        respondBy: new Date(),
      })
      .returning();
    await refundMilestone(tx, m!.id, "remaining", {
      code: "other",
      requestedBy: f.clientId,
      requestId: request!.id,
      refundProcessingFee: true,
    });
    await expect(
      endContract(f.freelancerId, contractId, "other", undefined, tx),
    ).rejects.toMatchObject({ code: "FUNDED_WORK_OUTSTANDING" });
    await tx
      .update(contractRequests)
      .set({ status: "accepted" })
      .where(eq(contractRequests.id, request!.id));
    await endContract(f.freelancerId, contractId, "other", undefined, tx);
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, contractId))
      )[0],
    ).toMatchObject({
      state: "ended",
      fundedPesewas: 100000,
      refundedPesewas: 0,
    });
  }));
it("a fully processed service refund before requirements cancels without starting work or creating completed stats", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      offer = await sendOffer(
        f.freelancerId,
        {
          source: "custom_offer",
          clientId: f.clientId,
          terms: { ...terms, milestones: [terms.milestones[0]] },
        },
        tx,
      ),
      { contractId } = await acceptOffer(f.clientId, offer.id, tx);
    const [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId));
    await fund(tx, f.clientId, m!.id);
    await tx
      .update(contracts)
      .set({ source: "service", state: "awaiting_requirements" })
      .where(eq(contracts.id, contractId));
    const taskId = await enqueueTask(
      tx,
      "requirements_deadline",
      contractId,
      new Date(Date.now() + 86400000),
    );
    const refund = await refundMilestone(tx, m!.id, "remaining", {
      code: "other",
      requestedBy: f.clientId,
      requestId: randomUUID(),
    });
    const [claimed] = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.id, taskId));
    await serviceRequirementsDeadline(claimed!, tx);
    await expect(
      submitRequirements(f.clientId, contractId, [], tx),
    ).rejects.toMatchObject({ code: "MILESTONE_NOT_FUNDABLE" });
    await advanceContract(tx, contractId);
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, contractId))
      )[0]!.state,
    ).toBe("awaiting_requirements");
    await applyRefundResultInTx(tx, refund.refundId, "processed");
    await advanceContract(tx, contractId);
    await advanceContract(tx, contractId);
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, contractId))
      )[0],
    ).toMatchObject({
      state: "cancelled",
      endedBy: "system",
      endReason: "refunded_before_requirements",
      reviewWindowClosesAt: null,
    });
    expect(
      (
        await tx
          .select()
          .from(scheduledTasks)
          .where(eq(scheduledTasks.id, taskId))
      )[0]!.status,
    ).toBe("cancelled");
    const activity = await tx
      .select()
      .from(contractActivity)
      .where(eq(contractActivity.contractId, contractId));
    expect(activity.filter((a) => a.type === "contract_ended")).toHaveLength(1);
    expect(
      activity.filter((a) => a.type === "contract_completed"),
    ).toHaveLength(0);
  }));

it("a partial service refund permits requirements while withholding delivery until they are submitted", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      offer = await sendOffer(
        f.freelancerId,
        {
          source: "custom_offer",
          clientId: f.clientId,
          terms: { ...terms, milestones: [terms.milestones[0]] },
        },
        tx,
      ),
      { contractId } = await acceptOffer(f.clientId, offer.id, tx);
    const [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.contractId, contractId));
    await fund(tx, f.clientId, m!.id);
    await tx
      .update(contracts)
      .set({
        source: "service",
        state: "awaiting_requirements",
        requirements: {
          questions: [
            {
              id: "business",
              prompt: "Business name",
              type: "text",
              required: true,
            },
          ],
          answers: [],
          delivery_days: 3,
          due_at: new Date(Date.now() + 86400000).toISOString(),
        },
      })
      .where(eq(contracts.id, contractId));
    const refund = await refundMilestone(tx, m!.id, 40000, {
      code: "other",
      requestedBy: f.clientId,
      requestId: randomUUID(),
    });
    await applyRefundResultInTx(tx, refund.refundId, "processed");
    await expect(
      submitDelivery(
        f.freelancerId,
        m!.id,
        { message: "This delivery is too early" },
        tx,
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await submitRequirements(
      f.clientId,
      contractId,
      [{ id: "business", value: "Akosua Shop" }],
      tx,
    );
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, contractId))
      )[0]!.state,
    ).toBe("active");
    await submitDelivery(
      f.freelancerId,
      m!.id,
      { message: "The remaining work is ready" },
      tx,
    );
    await approveDelivery(f.clientId, m!.id, tx);
    expect(
      (await tx.select().from(milestones).where(eq(milestones.id, m!.id)))[0],
    ).toMatchObject({
      state: "released",
      refundedPesewas: 40000,
      releasedToFreelancerPesewas: 54000,
    });
  }));

import { randomUUID } from "node:crypto";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  createDatabase,
  contracts,
  milestones,
  payments,
  scheduledTasks,
  freelancerProfiles,
  contractRequests,
  disputes,
  ledgerAccounts,
  reports,
  reviews,
  users,
  blocks,
  safetyEvents,
  auditLogs,
  notifications,
  refunds,
  type Transaction,
} from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "../securepay/fixtures";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
import { advanceContract, openCycle } from "../contracts";
import { serviceRequirementsDeadline } from "../services/requirements";
import { configureRefundLifecycle } from "../securepay/refundLifecycle";
import { applyRefundResultInTx } from "../securepay/refunds";
import { releaseMilestone } from "../securepay/release";
import {
  openReviewWindow,
  submitReview,
  contractReviews,
  replyToReview,
  hideReviewInTx,
  publishReviewsTask,
} from "../reviews";
import {
  createContractRequest,
  respondToRequest,
  escalateRequestTask,
  escalateRequest,
} from "../requests";
import {
  openDispute,
  respondDispute,
  decideDisputeInTx,
  disputeResponseDeadline,
  addDisputeEvidence,
  disputeMetadata,
} from "../disputes";
import {
  createReport,
  blockUser,
  unblockUser,
  onMasked,
  messagingRestriction,
  suspendUserInTx,
  unsuspendUserInTx,
  handleReportInTx,
} from "./index";
import { withAuthContext } from "../auth/context";
import { clock } from "../clock";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local test database required");
const { db, close } = createDatabase(url);
afterAll(close);
afterEach(() => {
  vi.restoreAllMocks();
  configureRefundLifecycle(null);
});
async function funded(tx: Transaction) {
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
async function completed(tx: Transaction) {
  const f = await funded(tx);
  await tx
    .update(milestones)
    .set({ state: "submitted" })
    .where(eq(milestones.id, f.milestone.id));
  await releaseMilestone(tx, f.milestone.id, "client");
  await tx
    .update(contracts)
    .set({ state: "completed" })
    .where(eq(contracts.id, f.contract.id));
  await openReviewWindow(tx, f.contract.id);
  return f;
}
function admin<T>(id: string, run: () => Promise<T>, scopes = ["support"]) {
  return withAuthContext(
    {
      userId: id,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: true,
      appMetadata: { role: "admin", admin_scopes: scopes },
    },
    run,
  );
}
const clientReview = (contractId: string) => ({
  contractId,
  direction: "client_to_freelancer",
  ratings: { quality: 5, communication: 4, timeliness: 5, value: 4 },
  text: "The work was clear and delivered on time. Call 0241234567",
});
const freelancerReview = (contractId: string) => ({
  contractId,
  direction: "freelancer_to_client",
  ratings: { communication: 4, clarity: 5, paymentPromptness: 5 },
  text: "Clear instructions and useful feedback throughout.",
});
it("opens a paid review window once and keeps the first review sealed through every server read", () =>
  rolledBack(db, async (tx) => {
    const f = await completed(tx);
    await openReviewWindow(tx, f.contract.id);
    expect(
      await tx
        .select()
        .from(scheduledTasks)
        .where(
          and(
            eq(scheduledTasks.refId, f.contract.id),
            eq(scheduledTasks.type, "publish_reviews"),
          ),
        ),
    ).toHaveLength(1);
    await submitReview(f.clientId, clientReview(f.contract.id), tx);
    expect(
      await contractReviews(f.freelancerId, f.contract.id, tx),
    ).toHaveLength(0);
    const own = await contractReviews(f.clientId, f.contract.id, tx);
    expect(own[0]).toMatchObject({ status: "sealed", overall: "4.5" });
    expect(own[0]!.text).not.toContain("0241234567");
    expect(
      await tx
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.type, "review_received"),
            eq(notifications.userId, f.freelancerId),
          ),
        ),
    ).toHaveLength(0);
    await expect(
      submitReview(f.clientId, clientReview(f.contract.id), tx),
    ).rejects.toMatchObject({ code: "REVIEW_EXISTS" });
    await expect(
      submitReview(f.otherId, clientReview(f.contract.id), tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await submitReview(f.freelancerId, freelancerReview(f.contract.id), tx);
    expect(
      (await contractReviews(f.freelancerId, f.contract.id, tx)).map(
        (r) => r.status,
      ),
    ).toEqual(["published", "published"]);
    const [profile] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    expect(profile!.stats).toMatchObject({ rating_avg: 4.5, rating_count: 1 });
    await replyToReview(
      f.freelancerId,
      own[0]!.id,
      "Thank you for working with me.",
      tx,
    );
    await expect(
      replyToReview(
        f.freelancerId,
        own[0]!.id,
        "A second public reply is not allowed.",
        tx,
      ),
    ).rejects.toMatchObject({ code: "REPLY_EXISTS" });
    await admin(f.otherId, () =>
      hideReviewInTx(
        tx,
        f.otherId,
        own[0]!.id,
        "Reported public contact information.",
      ),
    );
    expect(
      await contractReviews(f.freelancerId, f.contract.id, tx),
    ).toHaveLength(1);
    expect(
      (await contractReviews(f.clientId, f.contract.id, tx)).find(
        (r) => r.id === own[0]!.id,
      )?.status,
    ).toBe("hidden");
    const [after] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    expect(after!.stats).toMatchObject({ rating_avg: 0, rating_count: 0 });
  }));
it("does not open unpaid review windows; publishes a sole review once at the deadline", () =>
  rolledBack(db, async (tx) => {
    const unpaid = await paymentFixture(tx);
    await tx
      .update(contracts)
      .set({ state: "completed" })
      .where(eq(contracts.id, unpaid.contract.id));
    await openReviewWindow(tx, unpaid.contract.id);
    expect(
      (
        await tx
          .select()
          .from(contracts)
          .where(eq(contracts.id, unpaid.contract.id))
      )[0]!.reviewWindowClosesAt,
    ).toBeNull();
    const f = await completed(tx);
    await submitReview(f.freelancerId, freelancerReview(f.contract.id), tx);
    const [task] = await tx
      .select()
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.refId, f.contract.id),
          eq(scheduledTasks.type, "publish_reviews"),
        ),
      );
    await publishReviewsTask(task!, tx);
    expect(await contractReviews(f.clientId, f.contract.id, tx)).toHaveLength(
      0,
    );
    vi.spyOn(clock, "now").mockReturnValue(new Date(task!.runAt.getTime() + 1));
    await publishReviewsTask(task!, tx);
    await publishReviewsTask(task!, tx);
    expect(await contractReviews(f.clientId, f.contract.id, tx)).toHaveLength(
      1,
    );
    expect(
      await tx
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.type, "review_received"),
            eq(notifications.userId, f.clientId),
          ),
        ),
    ).toHaveLength(1);
  }));
it("requires the counterpart to accept and withdraws into a fresh approval timer", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    await tx
      .update(milestones)
      .set({
        state: "submitted",
        autoApproveAt: new Date(clock.now().getTime() + 1000),
      })
      .where(eq(milestones.id, f.milestone.id));
    const request = await createContractRequest(
      f.clientId,
      {
        contractId: f.contract.id,
        milestoneId: f.milestone.id,
        type: "refund_milestone",
        reasonCode: "not_as_agreed",
        note: "The delivered files do not match our agreed brief.",
      },
      tx,
    );
    await expect(
      respondToRequest(f.clientId, request.id, { action: "accept" }, tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createContractRequest(
        f.clientId,
        {
          contractId: f.contract.id,
          milestoneId: f.milestone.id,
          type: "refund_milestone",
          reasonCode: "other",
          note: "A duplicate refund request must not be accepted.",
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await respondToRequest(f.clientId, request.id, { action: "withdraw" }, tx);
    const [m] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.id, f.milestone.id));
    expect(m!.autoApproveAt!.getTime()).toBeGreaterThan(
      clock.now().getTime() + 86400000,
    );
    const resumed = await tx
      .select()
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.refId, m!.id),
          eq(scheduledTasks.status, "pending"),
        ),
      );
    expect(
      resumed.find((task) => task.type === "auto_approve")!.dedupeKey,
    ).toBe(`auto_approve:${m!.id}:${m!.autoApproveAt!.getTime()}`);
    for (const reminder of resumed.filter(
      (task) => task.type === "remind_approval",
    ))
      expect(
        [3, 4].some(
          (day) =>
            reminder.dedupeKey ===
            `remind_approval:${m!.id}:${m!.autoApproveAt!.getTime() * 10 + day}`,
        ),
      ).toBe(true);
    expect(
      (
        await tx
          .select()
          .from(contractRequests)
          .where(eq(contractRequests.id, request.id))
      )[0]!.status,
    ).toBe("withdrawn");
  }));
it("deadline escalation is idempotent and never accepts a refund automatically", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      r = await createContractRequest(
        f.clientId,
        {
          contractId: f.contract.id,
          milestoneId: f.milestone.id,
          type: "refund_milestone",
          reasonCode: "no_response",
          note: "I have not received the agreed work or a reply.",
        },
        tx,
      );
    const [task] = await tx
      .select()
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.refId, r.id),
          eq(scheduledTasks.type, "escalate_request"),
        ),
      );
    vi.spyOn(clock, "now").mockReturnValue(new Date(r.respondBy.getTime() + 1));
    await escalateRequestTask(task!, tx);
    await escalateRequestTask(task!, tx);
    const [d] = await tx
      .select()
      .from(disputes)
      .where(eq(disputes.requestId, r.id));
    expect(d).toMatchObject({ state: "under_review", amountPesewas: 150000 });
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]!.balancePesewas,
    ).toBe(150000);
    await expect(
      respondToRequest(f.freelancerId, r.id, { action: "accept" }, tx),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  }));
for (const split of [
  [150000, 0],
  [0, 150000],
  [90000, 60000],
])
  it(`decides ${split[0]}/${split[1]} atomically and makes the decision immutable`, () =>
    rolledBack(db, async (tx) => {
      const f = await funded(tx);
      const d = await openDispute(
        f.clientId,
        {
          contractId: f.contract.id,
          milestoneId: f.milestone.id,
          reasonCode: "not_as_agreed",
          statement:
            "The agreed reconciliation is incomplete and the delivered work cannot be used.",
        },
        tx,
      );
      await expect(
        respondDispute(
          f.otherId,
          d.id,
          {
            statement:
              "I should not be allowed to write a response to this dispute.",
          },
          tx,
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await respondDispute(
        f.freelancerId,
        d.id,
        {
          statement:
            "The delivered files cover the scope and I have included the requested reconciliation.",
        },
        tx,
      );
      const decision = {
        id: d.id,
        freelancerAmountPesewas: split[0]!,
        clientAmountPesewas: split[1]!,
        refundProcessingFee: false,
        rationale:
          "The evidence in the Workroom supports this allocation of the remaining held funds.",
      };
      await admin(f.otherId, () => decideDisputeInTx(tx, f.otherId, decision));
      expect(
        (
          await tx
            .select()
            .from(ledgerAccounts)
            .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
        )[0]!.balancePesewas,
      ).toBe(0);
      expect(
        (await tx.select().from(disputes).where(eq(disputes.id, d.id)))[0]!
          .state,
      ).toBe("closed");
      await expect(
        admin(f.otherId, () => decideDisputeInTx(tx, f.otherId, decision)),
      ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
      expect(
        await tx.select().from(auditLogs).where(eq(auditLogs.targetId, d.id)),
      ).toHaveLength(1);
    }));
it("declined requests can escalate, and a dispute deadline moves to human review", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      r = await createContractRequest(
        f.clientId,
        {
          contractId: f.contract.id,
          milestoneId: f.milestone.id,
          type: "refund_milestone",
          reasonCode: "other",
          note: "The result does not meet the brief and needs a decision.",
        },
        tx,
      );
    await respondToRequest(
      f.freelancerId,
      r.id,
      {
        action: "decline",
        note: "The deliverables match the scope agreed in the contract.",
      },
      tx,
    );
    await escalateRequest(f.clientId, r.id, tx);
    expect(
      await tx.select().from(disputes).where(eq(disputes.requestId, r.id)),
    ).toHaveLength(1);
    const g = await funded(tx),
      d = await openDispute(
        g.clientId,
        {
          contractId: g.contract.id,
          milestoneId: g.milestone.id,
          reasonCode: "other",
          statement:
            "The work is not complete and the missing files are necessary for our agreed delivery.",
        },
        tx,
      );
    const [task] = await tx
      .select()
      .from(scheduledTasks)
      .where(
        and(
          eq(scheduledTasks.refId, d.id),
          eq(scheduledTasks.type, "dispute_response_deadline"),
        ),
      );
    vi.spyOn(clock, "now").mockReturnValue(new Date(task!.runAt.getTime() + 1));
    await disputeResponseDeadline(task!, tx);
    expect(
      (await tx.select().from(disputes).where(eq(disputes.id, d.id)))[0],
    ).toMatchObject({
      state: "under_review",
      response: { note: "no_response" },
    });
    await expect(
      addDisputeEvidence(
        g.otherId,
        d.id,
        { statement: "This is unauthorized evidence." },
        tx,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));
it("dedupes reports, rejects private message probes, and keeps blocks directional", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      input = {
        targetType: "user",
        targetId: f.freelancerId,
        reasonCode: "scam",
        details: "Suspicious claims.",
      };
    const first = await createReport(f.clientId, input, tx);
    expect(await createReport(f.clientId, input, tx)).toEqual(first);
    await expect(
      createReport(
        f.clientId,
        { ...input, targetType: "message", targetId: randomUUID() },
        tx,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await blockUser(f.clientId, f.freelancerId, tx);
    await blockUser(f.freelancerId, f.clientId, tx);
    await unblockUser(f.clientId, f.freelancerId, tx);
    expect(
      await tx
        .select()
        .from(blocks)
        .where(eq(blocks.blockerId, f.freelancerId)),
    ).toHaveLength(1);
    await admin(f.otherId, () =>
      handleReportInTx(tx, f.otherId, {
        id: first.id,
        action: "dismiss",
        reason: "The reported claims were checked against the contract.",
      }),
    );
    expect(
      (await tx.select().from(reports).where(eq(reports.id, first.id)))[0]!
        .status,
    ).toBe("dismissed");
  }));
it("counts strikes without contact text and suspends atomically without cancelling contracts", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    for (let n = 0; n < 6; n++)
      await onMasked(tx, f.freelancerId, randomUUID(), ["phone"]);
    expect(await messagingRestriction(f.freelancerId, tx)).toEqual({
      flagged: true,
      contractOnly: true,
    });
    const events = await tx
      .select()
      .from(safetyEvents)
      .where(eq(safetyEvents.userId, f.freelancerId));
    expect(
      events.every((e) => JSON.stringify(e.detail) === '{"kinds":["phone"]}'),
    ).toBe(true);
    await admin(
      f.otherId,
      () =>
        suspendUserInTx(tx, f.otherId, f.freelancerId, {
          reasonCode: "scam",
          message:
            "Our team is reviewing reports about activity on your account.",
        }),
      ["super"],
    );
    expect(
      (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]!
        .status,
    ).toBe("suspended");
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]!.state,
    ).toBe("active");
    await expect(
      createReport(
        f.freelancerId,
        {
          targetType: "user",
          targetId: f.clientId,
          reasonCode: "other",
          details: "",
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "SUSPENDED" });
    await admin(
      f.otherId,
      () => unsuspendUserInTx(tx, f.otherId, f.freelancerId),
      ["super"],
    );
    expect(
      (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]!
        .status,
    ).toBe("active");
  }));
it("restoring account access preserves a moderation publication hold", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    await tx
      .update(freelancerProfiles)
      .set({ published: true, applicationStatus: "approved" })
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    await admin(
      f.otherId,
      () =>
        suspendUserInTx(tx, f.otherId, f.freelancerId, {
          reasonCode: "scam",
          message: "Your account activity is being reviewed by our team.",
        }),
      ["super"],
    );
    await tx
      .update(freelancerProfiles)
      .set({ application: { publication_hold: true } })
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    await admin(
      f.otherId,
      () => unsuspendUserInTx(tx, f.otherId, f.freelancerId),
      ["super"],
    );
    const [profile] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    expect(profile?.published).toBe(false);
    expect(
      (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]
        ?.status,
    ).toBe("active");
  }));
it("RLS seals reviews from the other participant and reports from other reporters", () =>
  rolledBack(db, async (tx) => {
    const f = await completed(tx);
    await submitReview(f.clientId, clientReview(f.contract.id), tx);
    const report = await createReport(
      f.clientId,
      {
        targetType: "user",
        targetId: f.freelancerId,
        reasonCode: "scam",
        details: "Suspicious request.",
      },
      tx,
    );
    await tx.execute(
      sql`select set_config('request.jwt.claims',${JSON.stringify({ sub: f.freelancerId, role: "authenticated" })},true)`,
    );
    await tx.execute(sql`set local role authenticated`);
    expect(
      await tx
        .select()
        .from(reviews)
        .where(eq(reviews.contractId, f.contract.id)),
    ).toHaveLength(0);
    await expect(
      tx.transaction((t) =>
        t.select().from(reports).where(eq(reports.id, report.id)),
      ),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
    await tx.execute(sql`reset role`);
    await tx.execute(
      sql`select set_config('request.jwt.claims',${JSON.stringify({ sub: f.clientId, role: "authenticated" })},true)`,
    );
    await tx.execute(sql`set local role authenticated`);
    expect(
      await tx
        .select()
        .from(reviews)
        .where(eq(reviews.contractId, f.contract.id)),
    ).toHaveLength(1);
    await expect(
      tx.transaction((t) =>
        t.select().from(reports).where(eq(reports.id, report.id)),
      ),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
    await tx.execute(sql`reset role`);
  }));
it("review/report quotas deny the next mutation and evidence references cannot point at someone else's path", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    await tx.insert(reports).values(
      Array.from({ length: 10 }, () => ({
        reporterId: f.clientId,
        targetType: "user" as const,
        targetId: f.freelancerId,
        reasonCode: "other",
        status: "dismissed" as const,
      })),
    );
    await expect(
      createReport(
        f.clientId,
        {
          targetType: "user",
          targetId: f.freelancerId,
          reasonCode: "other",
          details: "",
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
    const d = await openDispute(
      f.clientId,
      {
        contractId: f.contract.id,
        milestoneId: f.milestone.id,
        reasonCode: "other",
        statement:
          "The agreed work is incomplete and this decision needs review by the support team.",
      },
      tx,
    );
    await expect(
      addDisputeEvidence(
        f.clientId,
        d.id,
        {
          statement: "Here is a reference to an unrelated private object.",
          evidence: [
            {
              path: `${d.id}/${f.freelancerId}/${randomUUID()}`,
              name: "private.pdf",
              mime: "application/pdf",
              size: 123,
            },
          ],
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await addDisputeEvidence(
      f.clientId,
      d.id,
      { statement: "My single extra note is part of this dispute." },
      tx,
    );
    await expect(
      addDisputeEvidence(
        f.clientId,
        d.id,
        { statement: "A second extra note must be rejected." },
        tx,
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  }));
it("rejects self-serving or unscoped decisions without moving the hold", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      d = await openDispute(
        f.clientId,
        {
          contractId: f.contract.id,
          milestoneId: f.milestone.id,
          reasonCode: "other",
          statement:
            "A human decision is needed because the brief and the actual work do not match.",
        },
        tx,
      );
    await respondDispute(
      f.freelancerId,
      d.id,
      {
        statement:
          "The files meet the brief as agreed and I have explained the delivered work.",
      },
      tx,
    );
    await expect(
      admin(
        f.otherId,
        () =>
          decideDisputeInTx(tx, f.otherId, {
            id: d.id,
            freelancerAmountPesewas: 90000,
            clientAmountPesewas: 60000,
            rationale:
              "This should be rejected because a moderation-only account cannot decide money.",
          }),
        ["moderation"],
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      admin(f.otherId, () =>
        decideDisputeInTx(tx, f.otherId, {
          id: d.id,
          freelancerAmountPesewas: 90000,
          clientAmountPesewas: 50000,
          rationale:
            "This decision allocates less than the held amount and cannot be accepted.",
        }),
      ),
    ).rejects.toMatchObject({ code: "AMOUNT_OUT_OF_RANGE" });
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]!.balancePesewas,
    ).toBe(150000);
  }));

const disputeInput = (f: Awaited<ReturnType<typeof funded>>) => ({
  contractId: f.contract.id,
  milestoneId: f.milestone.id,
  reasonCode: "other",
  statement:
    "The missing source records prevent completion of our agreed reconciliation work.",
});
const cancelInput = (contractId: string) => ({
  contractId,
  type: "cancel_contract",
  reasonCode: "mutual",
  note: "We agreed to cancel this work and return the held payment.",
});
async function decideFullRelease(
  tx: Transaction,
  f: Awaited<ReturnType<typeof funded>>,
  id: string,
) {
  await respondDispute(
    f.freelancerId,
    id,
    {
      statement:
        "The supplied deliverables satisfy the agreed scope and are ready for the client's use.",
    },
    tx,
  );
  await admin(f.otherId, () =>
    decideDisputeInTx(tx, f.otherId, {
      id,
      freelancerAmountPesewas: 150000,
      clientAmountPesewas: 0,
      rationale:
        "The evidence demonstrates delivery of the full agreed scope and supports full release.",
    }),
  );
}
it("accepts a funded cancellation atomically while its refund is pending", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx);
    const r = await createContractRequest(
      f.clientId,
      cancelInput(f.contract.id),
      tx,
    );
    await respondToRequest(f.freelancerId, r.id, { action: "accept" }, tx);
    expect(
      (
        await tx
          .select()
          .from(contractRequests)
          .where(eq(contractRequests.id, r.id))
      )[0]!.status,
    ).toBe("accepted");
    expect(
      (
        await tx
          .select()
          .from(refunds)
          .where(eq(refunds.milestoneId, f.milestone.id))
      )[0]!.status,
    ).toBe("queued");
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]!.state,
    ).toBe("ended");
    expect(
      (
        await tx
          .select()
          .from(ledgerAccounts)
          .where(eq(ledgerAccounts.id, `hold:${f.milestone.id}`))
      )[0]!.balancePesewas,
    ).toBe(0);
  }));
it("stores a response deadline that survives configuration changes and worker retry postponement", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      d = await openDispute(f.clientId, disputeInput(f), tx);
    const original = disputeMetadata(d.response).respondBy!;
    await tx.execute(
      sql`update platform_config set timers=jsonb_set(timers,'{response_window_days}','30') where id=1`,
    );
    await tx
      .update(scheduledTasks)
      .set({ runAt: new Date(Date.parse(original) + 10 * 86400000) })
      .where(eq(scheduledTasks.refId, d.id));
    vi.spyOn(clock, "now").mockReturnValue(new Date(Date.parse(original) + 1));
    await expect(
      respondDispute(
        f.freelancerId,
        d.id,
        {
          statement:
            "This response is after the immutable business deadline despite the delayed worker retry.",
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    const [task] = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, d.id));
    await disputeResponseDeadline(task!, tx);
    const [saved] = await tx
      .select()
      .from(disputes)
      .where(eq(disputes.id, d.id));
    expect(saved!.state).toBe("under_review");
    expect(disputeMetadata(saved!.response).respondBy).toBe(original);
  }));
it("enforces user escalation quota across all cancellation disputes and leaves mandatory timeout escalation available", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      g = await funded(tx);
    await tx
      .update(milestones)
      .set({ contractId: f.contract.id, seq: 2 })
      .where(eq(milestones.id, g.milestone.id));
    await tx.execute(
      sql`update platform_config set limits=jsonb_set(limits,'{disputes_per_day}','1') where id=1`,
    );
    const r = await createContractRequest(
      f.clientId,
      cancelInput(f.contract.id),
      tx,
    );
    await respondToRequest(
      f.freelancerId,
      r.id,
      {
        action: "decline",
        note: "We still need a decision about the unfinished contract work.",
      },
      tx,
    );
    await expect(escalateRequest(f.clientId, r.id, tx)).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    expect(
      await tx
        .select()
        .from(disputes)
        .where(eq(disputes.contractId, f.contract.id)),
    ).toHaveLength(0);
    expect(
      (
        await tx
          .select()
          .from(contractRequests)
          .where(eq(contractRequests.id, r.id))
      )[0]!.status,
    ).toBe("declined");
    // The automatic deadline is not a new user action and must still resolve every held milestone.
    await tx
      .update(contractRequests)
      .set({ status: "open" })
      .where(eq(contractRequests.id, r.id));
    await tx.execute(
      sql`update platform_config set limits=jsonb_set(limits,'{disputes_per_day}','0') where id=1`,
    );
    vi.spyOn(clock, "now").mockReturnValue(new Date(r.respondBy.getTime() + 1));
    const [task] = await tx
      .select()
      .from(scheduledTasks)
      .where(eq(scheduledTasks.refId, r.id));
    await escalateRequestTask(task!, tx);
    expect(
      await tx
        .select()
        .from(disputes)
        .where(eq(disputes.contractId, f.contract.id)),
    ).toHaveLength(2);
  }));
for (const kind of ["direct", "escalated"] as const)
  it(`opens ${kind} disputes while awaiting service requirements and cancels the requirements timer`, () =>
    rolledBack(db, async (tx) => {
      const f = await funded(tx);
      await tx
        .update(contracts)
        .set({ state: "awaiting_requirements", source: "service" })
        .where(eq(contracts.id, f.contract.id));
      await tx.insert(scheduledTasks).values({
        type: "requirements_deadline",
        refTable: "contracts",
        refId: f.contract.id,
        runAt: new Date(),
        dedupeKey: `requirements_deadline:${f.contract.id}:0`,
      });
      if (kind === "direct") await openDispute(f.clientId, disputeInput(f), tx);
      else {
        const r = await createContractRequest(
          f.clientId,
          cancelInput(f.contract.id),
          tx,
        );
        await respondToRequest(
          f.freelancerId,
          r.id,
          {
            action: "decline",
            note: "We disagree on cancellation and need an independent decision.",
          },
          tx,
        );
        await escalateRequest(f.clientId, r.id, tx);
      }
      const [d] = await tx
        .select()
        .from(disputes)
        .where(eq(disputes.contractId, f.contract.id));
      expect(disputeMetadata(d!.response).priorContractState).toBe(
        "awaiting_requirements",
      );
      expect(
        (
          await tx
            .select()
            .from(scheduledTasks)
            .where(eq(scheduledTasks.refId, f.contract.id))
        )[0]!.status,
      ).toBe("cancelled");
      await decideFullRelease(tx, f, d!.id);
      expect(
        (
          await tx
            .select()
            .from(contracts)
            .where(eq(contracts.id, f.contract.id))
        )[0]!.state,
      ).toBe("completed");
    }));
for (const ends of [null, 1])
  it(`recovers due retainer renewal after the final dispute, respecting end cycle ${ends}`, () =>
    rolledBack(db, async (tx) => {
      const f = await funded(tx);
      const start = new Date(clock.now().getTime() + 86400000)
        .toISOString()
        .slice(0, 10);
      await tx
        .update(contracts)
        .set({
          type: "monthly",
          monthly: {
            amount_pesewas: 150000,
            deliverables: ["Monthly reconciliation"],
            notice_days: 7,
            cycle_count: 1,
            next_cycle_start_date: start,
            paused_at: null,
            ends_after_cycle: ends,
          },
        })
        .where(eq(contracts.id, f.contract.id));
      await tx
        .update(milestones)
        .set({
          kind: "cycle",
          cycleStart: "2026-10-01",
          cycleEnd: "2026-10-31",
        })
        .where(eq(milestones.id, f.milestone.id));
      await tx.insert(scheduledTasks).values({
        type: "open_cycle",
        refTable: "contracts",
        refId: f.contract.id,
        runAt: new Date(),
        status: "done",
        dedupeKey: `open_cycle:${f.contract.id}:2`,
      });
      const d = await openDispute(f.clientId, disputeInput(f), tx);
      await decideFullRelease(tx, f, d.id);
      const rows = await tx
        .select()
        .from(milestones)
        .where(eq(milestones.contractId, f.contract.id));
      expect(rows).toHaveLength(ends ? 1 : 2);
      if (!ends)
        expect(rows.find((m) => m.seq === 2)!.state).toBe("awaiting_funding");
    }));

it("accepts the full requirements-stage refund without a stale deadline issuing another refund", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      due = new Date(clock.now().getTime() + 86400000);
    await tx
      .update(contracts)
      .set({
        state: "awaiting_requirements",
        source: "service",
        currentMilestoneId: f.milestone.id,
        requirements: {
          questions: [],
          delivery_days: 3,
          due_at: due.toISOString(),
        },
      })
      .where(eq(contracts.id, f.contract.id));
    const [task] = await tx
      .insert(scheduledTasks)
      .values({
        type: "requirements_deadline",
        refId: f.contract.id,
        refTable: "contracts",
        runAt: due,
        dedupeKey: `requirements_deadline:${f.contract.id}:0`,
      })
      .returning();
    const r = await createContractRequest(
      f.clientId,
      {
        contractId: f.contract.id,
        milestoneId: f.milestone.id,
        type: "refund_milestone",
        reasonCode: "mutual",
        note: "We agreed to refund this order before requirements are supplied.",
      },
      tx,
    );
    await respondToRequest(f.freelancerId, r.id, { action: "accept" }, tx);
    const [refund] = await tx
      .select()
      .from(refunds)
      .where(eq(refunds.milestoneId, f.milestone.id));
    expect(refund!.status).toBe("queued");
    vi.spyOn(clock, "now").mockReturnValue(new Date(due.getTime() + 1));
    await serviceRequirementsDeadline(task!, tx);
    expect(
      await tx
        .select()
        .from(refunds)
        .where(eq(refunds.milestoneId, f.milestone.id)),
    ).toHaveLength(1);
    expect(
      (
        await tx
          .select()
          .from(scheduledTasks)
          .where(eq(scheduledTasks.id, task!.id))
      )[0]!.status,
    ).toBe("cancelled");
    configureRefundLifecycle((inner, refund) =>
      advanceContract(inner, refund.contractId),
    );
    await applyRefundResultInTx(tx, refund!.id, "processed");
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]!.state,
    ).toBe("cancelled");
  }));
it("waits for the final dispute before recovering a due renewal and dedupes recovery", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      g = await funded(tx);
    await tx
      .update(milestones)
      .set({
        contractId: f.contract.id,
        seq: 2,
        kind: "cycle",
        cycleStart: "2026-10-01",
        cycleEnd: "2026-10-31",
      })
      .where(eq(milestones.id, g.milestone.id));
    await tx
      .update(contracts)
      .set({
        type: "monthly",
        fundedPesewas: 300000,
        monthly: {
          amount_pesewas: 150000,
          deliverables: ["Reconciliation"],
          notice_days: 7,
          cycle_count: 2,
          next_cycle_start_date: new Date(clock.now().getTime() + 86400000)
            .toISOString()
            .slice(0, 10),
          paused_at: null,
          ends_after_cycle: null,
        },
      })
      .where(eq(contracts.id, f.contract.id));
    const first = await openDispute(f.clientId, disputeInput(f), tx);
    const second = await openDispute(
      f.clientId,
      { ...disputeInput(f), milestoneId: g.milestone.id },
      tx,
    );
    await decideFullRelease(tx, f, first.id);
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]!.state,
    ).toBe("in_dispute");
    expect(
      await tx
        .select()
        .from(milestones)
        .where(eq(milestones.contractId, f.contract.id)),
    ).toHaveLength(2);
    await decideFullRelease(tx, f, second.id);
    await openCycle(tx, f.contract.id);
    expect(
      await tx
        .select()
        .from(milestones)
        .where(eq(milestones.contractId, f.contract.id)),
    ).toHaveLength(3);
  }));

for (const released of [0, 90000])
  it(`settles a requirements-stage dispute with ${released} released through the processed-refund lifecycle`, () =>
    rolledBack(db, async (tx) => {
      configureRefundLifecycle((inner, refund) =>
        advanceContract(inner, refund.contractId),
      );
      const f = await funded(tx);
      await tx
        .update(contracts)
        .set({
          source: "service",
          state: "awaiting_requirements",
          currentMilestoneId: f.milestone.id,
        })
        .where(eq(contracts.id, f.contract.id));
      const d = await openDispute(f.clientId, disputeInput(f), tx);
      await respondDispute(
        f.freelancerId,
        d.id,
        {
          statement:
            "The supplied documents reflect the agreed work; the remaining amount should return to the client.",
        },
        tx,
      );
      await admin(f.otherId, () =>
        decideDisputeInTx(tx, f.otherId, {
          id: d.id,
          freelancerAmountPesewas: released,
          clientAmountPesewas: 150000 - released,
          rationale:
            "The available evidence supports this final allocation of the entire protected payment.",
        }),
      );
      expect(
        (
          await tx
            .select()
            .from(contracts)
            .where(eq(contracts.id, f.contract.id))
        )[0]!.state,
      ).toBe(released ? "active" : "awaiting_requirements");
      const [refund] = await tx
        .select()
        .from(refunds)
        .where(eq(refunds.milestoneId, f.milestone.id));
      await applyRefundResultInTx(tx, refund!.id, "processed");
      expect(
        (
          await tx
            .select()
            .from(contracts)
            .where(eq(contracts.id, f.contract.id))
        )[0]!.state,
      ).toBe(released ? "completed" : "cancelled");
    }));

for (const scopes of [["support"], ["moderation"], ["support", "moderation"]])
  it(`requires super for suspension and reinstatement with ${scopes.join("+")} admin`, () =>
    rolledBack(db, async (tx) => {
      const f = await paymentFixture(tx);
      const input = {
        reasonCode: "scam",
        message: "The reported account activity requires a suspension review.",
      };
      const report = await createReport(
        f.clientId,
        {
          targetType: "user",
          targetId: f.freelancerId,
          reasonCode: "scam",
          details: "Suspicious requests during our conversation.",
        },
        tx,
      );
      await expect(
        admin(
          f.otherId,
          () => suspendUserInTx(tx, f.otherId, f.freelancerId, input),
          scopes,
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        admin(
          f.otherId,
          () =>
            handleReportInTx(tx, f.otherId, {
              id: report.id,
              action: "suspend_user",
              reason: input.message,
            }),
          scopes,
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(
        (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]!
          .status,
      ).toBe("active");
      expect(
        (await tx.select().from(reports).where(eq(reports.id, report.id)))[0]!
          .status,
      ).toBe("open");
      await admin(
        f.otherId,
        () =>
          handleReportInTx(tx, f.otherId, {
            id: report.id,
            action: "suspend_user",
            reason: input.message,
          }),
        ["super"],
      );
      await expect(
        admin(
          f.otherId,
          () => unsuspendUserInTx(tx, f.otherId, f.freelancerId),
          scopes,
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(
        (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]!
          .status,
      ).toBe("suspended");
      await admin(
        f.otherId,
        () => unsuspendUserInTx(tx, f.otherId, f.freelancerId),
        ["super"],
      );
      expect(
        (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]!
          .status,
      ).toBe("active");
    }));
it("rejects a partial dispute refund below ten cedis and accepts the boundary", () =>
  rolledBack(db, async (tx) => {
    const f = await funded(tx),
      d = await openDispute(f.clientId, disputeInput(f), tx);
    await respondDispute(
      f.freelancerId,
      d.id,
      {
        statement:
          "The completed work is ready for use and the agreed remaining adjustment can return to the client.",
      },
      tx,
    );
    const input = {
      id: d.id,
      freelancerAmountPesewas: 149001,
      clientAmountPesewas: 999,
      rationale:
        "The evidence supports a small adjustment to the amount due for the completed reconciliation.",
    };
    await expect(
      admin(f.otherId, () => decideDisputeInTx(tx, f.otherId, input)),
    ).rejects.toMatchObject({ code: "AMOUNT_OUT_OF_RANGE" });
    expect(
      (await tx.select().from(disputes).where(eq(disputes.id, d.id)))[0]!.state,
    ).toBe("under_review");
    await admin(f.otherId, () =>
      decideDisputeInTx(tx, f.otherId, {
        ...input,
        freelancerAmountPesewas: 149000,
        clientAmountPesewas: 1000,
      }),
    );
    expect(
      (await tx.select().from(disputes).where(eq(disputes.id, d.id)))[0]!.state,
    ).toBe("closed");
  }));

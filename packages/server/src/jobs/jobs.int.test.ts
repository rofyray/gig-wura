import { randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  auditLogs,
  payments,
  createDatabase,
  users,
  freelancerProfiles,
  jobs,
  jobInvites,
  proposals,
  proposalAllowances,
  notifications,
  notificationOutbox,
  scheduledTasks,
  subcategories,
  blocks,
  type Transaction,
} from "@gigwura/db";
import { rolledBack, paymentFixture } from "../securepay/fixtures";
import {
  saveJobDraft,
  submitJob,
  closeJob,
  inviteToJob,
  reviewPublishedJob,
} from "./service";
import {
  submitProposal,
  withdrawProposal,
  shortlistProposal,
  declineProposal,
  editProposal,
  markProposalHired,
} from "../proposals/service";
import { createOfferFromProposalTx } from "../proposals/offers";
import { getAvailableJob, publicJob } from "./queries";
import { ensureJobMaintenance, resetAllowances, staleJobNudge } from "./tasks";
import { clock } from "../clock";
import { activeUser } from "./common";
import { withAuthContext, type AuthContext } from "../auth/context";
import type { Task } from "../scheduler/queue";
const url = process.env.DATABASE_URL!;
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
it("seeds monthly allowance maintenance once and schedules its next period", async () =>
  rolledBack(db, async (tx) => {
    const now = new Date("2040-11-15T12:00:00Z");
    const mockedClock = vi.spyOn(clock, "now").mockReturnValue(now);
    try {
      await ensureJobMaintenance(tx);
      await ensureJobMaintenance(tx);
      const rows = await tx
        .select()
        .from(scheduledTasks)
        .where(
          and(
            eq(scheduledTasks.type, "reset_allowances"),
            eq(scheduledTasks.runAt, new Date("2040-11-01T00:00:00Z")),
          ),
        );
      expect(rows).toHaveLength(1);
      await resetAllowances(rows[0]!, tx);
      const next = await tx
        .select()
        .from(scheduledTasks)
        .where(
          and(
            eq(scheduledTasks.type, "reset_allowances"),
            eq(scheduledTasks.runAt, new Date("2040-12-01T00:00:00Z")),
          ),
        );
      expect(next).toHaveLength(1);
      mockedClock.mockReturnValue(new Date("2040-12-15T12:00:00Z"));
      await ensureJobMaintenance(tx);
      expect(
        await tx
          .select()
          .from(scheduledTasks)
          .where(eq(scheduledTasks.dedupeKey, next[0]!.dedupeKey)),
      ).toHaveLength(1);
    } finally {
      mockedClock.mockRestore();
    }
  }));
async function actor(tx: Transaction, freelancer = false) {
  const id = randomUUID();
  await tx.execute(
    sql`insert into auth.users(id,email) values(${id},${id + "@example.test"})`,
  );
  await tx
    .update(users)
    .set({
      isClient: !freelancer,
      isFreelancer: freelancer,
      displayName: "Jobs fixture",
    })
    .where(eq(users.id, id));
  if (freelancer)
    await tx.insert(freelancerProfiles).values({
      userId: id,
      handle: `job${id.replaceAll("-", "").slice(0, 20)}`,
      applicationStatus: "approved",
      kycStatus: "verified",
      published: true,
    });
  return id;
}
async function fixture(tx: Transaction) {
  const client = await actor(tx),
    freelancer = await actor(tx, true),
    other = await actor(tx, true);
  const [sub] = await tx
    .select()
    .from(subcategories)
    .where(
      and(
        eq(subcategories.categoryId, "admin-va"),
        sql`${subcategories.restrictedTo} is null`,
      ),
    )
    .limit(1);
  const input = {
    title: "Organize a small business inbox",
    description:
      "We need someone to organize our customer inbox and prepare a clear weekly summary of requests.",
    categoryId: "admin-va" as const,
    subcategoryId: sub!.id,
    skills: [],
    contractType: "milestones" as const,
    budgetKind: "fixed" as const,
    budgetMinPesewas: 100000,
    budgetMaxPesewas: 100000,
    experienceLevel: "intermediate" as const,
    visibility: "public" as const,
    locationMode: "remote" as const,
    languagePrefs: ["en" as const],
    attachments: [],
  };
  const job = await saveJobDraft(tx, client, input);
  await tx
    .update(jobs)
    .set({
      status: "open",
      publishedAt: clock.now(),
      lastClientActivityAt: clock.now(),
    })
    .where(eq(jobs.id, job.id));
  return { client, freelancer, other, job, input };
}
const proposal = (jobId: string) => ({
  jobId,
  coverLetter:
    "I have organized customer inboxes for local businesses and will prepare a clear weekly summary for your team.",
  pricing: {
    kind: "milestones" as const,
    milestones: [
      { title: "First delivery", amountPesewas: 50000 },
      { title: "Final delivery", amountPesewas: 50000 },
    ],
  },
  timelineDays: 7,
  attachments: [],
});
it("draft validation, ownership, pending review, safe public projection and invite-only access", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await expect(
      saveJobDraft(tx, f.other, f.input, f.job.id),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      saveJobDraft(tx, f.client, {
        ...f.input,
        budgetMinPesewas: 1,
        budgetMaxPesewas: 1,
      }),
    ).rejects.toMatchObject({ code: "AMOUNT_OUT_OF_RANGE" });
    const draft = await saveJobDraft(tx, f.client, f.input);
    expect((await submitJob(tx, f.client, draft.id)).status).toBe(
      "pending_review",
    );
    await tx
      .update(jobs)
      .set({
        visibility: "invite_only",
        clientSnapshot: {
          display_name: "Client",
          email: "secret@example.test",
        },
      })
      .where(eq(jobs.id, f.job.id));
    expect(await getAvailableJob(f.job.id, null, tx)).toBeNull();
    expect(await getAvailableJob(f.job.id, f.other, tx)).toBeNull();
    await inviteToJob(tx, f.client, f.job.id, f.freelancer);
    await inviteToJob(tx, f.client, f.job.id, f.freelancer);
    expect(
      await tx.select().from(jobInvites).where(eq(jobInvites.jobId, f.job.id)),
    ).toHaveLength(1);
    const visible = await getAvailableJob(f.job.id, f.freelancer, tx);
    expect(visible?.invited).toBe(true);
    expect(visible).not.toHaveProperty("attachments");
    expect(visible?.clientSnapshot).not.toHaveProperty("email");
    expect(publicJob(f.job)).not.toHaveProperty("moderation");
  }));
it("allowance limit, invited exemption, withdrawal does not refund and closure preserves hired", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx.insert(proposalAllowances).values({
      userId: f.freelancer,
      period: clock.now().toISOString().slice(0, 7),
      used: 30,
      limit: 30,
    });
    await expect(
      submitProposal(tx, f.freelancer, proposal(f.job.id)),
    ).rejects.toMatchObject({ code: "PROPOSAL_ALLOWANCE_EXCEEDED" });
    await inviteToJob(tx, f.client, f.job.id, f.freelancer);
    const p = await submitProposal(tx, f.freelancer, proposal(f.job.id));
    await withdrawProposal(tx, f.freelancer, p.id);
    const [allowance] = await tx
      .select()
      .from(proposalAllowances)
      .where(eq(proposalAllowances.userId, f.freelancer));
    expect(allowance?.used).toBe(30);
    await expect(
      submitProposal(tx, f.freelancer, proposal(f.job.id)),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    const p2 = await submitProposal(tx, f.other, proposal(f.job.id));
    await markProposalHired(tx, p2.id);
    await closeJob(tx, f.client, f.job.id);
    const [hired] = await tx
      .select()
      .from(proposals)
      .where(eq(proposals.id, p2.id));
    expect(hired?.status).toBe("hired");
  }));
it("proposal transitions, fee preview, ownership and offer idempotency", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      p = await submitProposal(tx, f.freelancer, proposal(f.job.id));
    expect(p.feePreview).toMatchObject({
      net_pesewas: 90000,
      platform_fee_bps: 1000,
    });
    await expect(shortlistProposal(tx, f.other, p.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect((await shortlistProposal(tx, f.client, p.id)).status).toBe(
      "shortlisted",
    );
    await editProposal(tx, f.freelancer, p.id, {
      ...proposal(f.job.id),
      timelineDays: 10,
    });
    const terms = {
      title: f.job.title,
      description: f.job.description!,
      type: "milestones",
      revisionsPerDelivery: 1,
      milestones: [
        { title: "First delivery", amountPesewas: 50000 },
        { title: "Final delivery", amountPesewas: 50000 },
      ],
    };
    const first = await createOfferFromProposalTx(tx, p.id, terms, f.client),
      second = await createOfferFromProposalTx(tx, p.id, terms, f.client);
    expect(second).toEqual(first);
    const declined = await declineProposal(tx, f.client, p.id, "timing");
    expect(declined.declineReason).toBe("timing");
    await expect(
      editProposal(tx, f.freelancer, p.id, proposal(f.job.id)),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  }));
it("blocked and unapproved freelancers cannot submit or be invited", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx
      .insert(blocks)
      .values({ blockerId: f.client, blockedId: f.freelancer });
    await expect(
      submitProposal(tx, f.freelancer, proposal(f.job.id)),
    ).rejects.toMatchObject({ code: "BLOCKED" });
    await tx
      .update(freelancerProfiles)
      .set({ applicationStatus: "draft", published: false })
      .where(eq(freelancerProfiles.userId, f.other));
    await expect(
      inviteToJob(tx, f.client, f.job.id, f.other),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));
it("stale tasks reschedule after activity and close after two unanswered nudges", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await submitProposal(tx, f.freelancer, proposal(f.job.id));
    const base = Date.parse("2030-01-01T12:00:00Z");
    await tx
      .update(jobs)
      .set({
        publishedAt: new Date(base),
        lastClientActivityAt: new Date(base),
      })
      .where(eq(jobs.id, f.job.id));
    const task = { refId: f.job.id } as Task;
    const spy = vi.spyOn(clock, "now");
    try {
      spy.mockReturnValue(new Date(base + 86400000));
      await staleJobNudge(task, tx);
      expect(
        await tx
          .select()
          .from(scheduledTasks)
          .where(eq(scheduledTasks.refId, f.job.id)),
      ).not.toHaveLength(0);
      for (const day of [100, 100, 200, 300]) {
        spy.mockReturnValue(new Date(base + day * 86400000));
        await staleJobNudge(task, tx);
      }
      const [closed] = await tx
        .select()
        .from(jobs)
        .where(eq(jobs.id, f.job.id));
      expect(closed?.status).toBe("closed");
      const [p] = await tx
        .select()
        .from(proposals)
        .where(eq(proposals.jobId, f.job.id));
      expect(p?.status).toBe("closed");
    } finally {
      spy.mockRestore();
    }
  }));
it("26 concurrent submissions to cap 25 produce exactly 25 durable proposals", async () => {
  const ids: string[] = [],
    jobIds: string[] = [];
  try {
    const f = await db.transaction(async (tx) => {
      const fixture = await fixtureForRace(tx);
      ids.push(...fixture.ids);
      jobIds.push(fixture.jobId);
      return fixture;
    });
    const results = await Promise.allSettled(
      f.ids
        .slice(1)
        .map((id) =>
          db.transaction((tx) => submitProposal(tx, id, proposal(f.jobId))),
        ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(25);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(
      await db.select().from(proposals).where(eq(proposals.jobId, f.jobId)),
    ).toHaveLength(25);
    const [job] = await db.select().from(jobs).where(eq(jobs.id, f.jobId));
    expect(job?.proposalCount).toBe(25);
  } finally {
    if (jobIds.length) {
      await db.delete(proposals).where(inArray(proposals.jobId, jobIds));
      await db.delete(jobs).where(inArray(jobs.id, jobIds));
    }
    if (ids.length) {
      await db
        .delete(notificationOutbox)
        .where(inArray(notificationOutbox.userId, ids));
      await db.delete(notifications).where(inArray(notifications.userId, ids));
      await db
        .delete(proposalAllowances)
        .where(inArray(proposalAllowances.userId, ids));
      await db
        .delete(freelancerProfiles)
        .where(inArray(freelancerProfiles.userId, ids));
      await db.delete(users).where(inArray(users.id, ids));
      await db.execute(sql`delete from auth.users where id in ${ids}`);
    }
  }
});
async function fixtureForRace(tx: Transaction) {
  const client = await actor(tx),
    ids = [client];
  for (let i = 0; i < 26; i++) ids.push(await actor(tx, true));
  const [sub] = await tx
    .select()
    .from(subcategories)
    .where(
      and(
        eq(subcategories.categoryId, "admin-va"),
        sql`${subcategories.restrictedTo} is null`,
      ),
    )
    .limit(1);
  const [job] = await tx
    .insert(jobs)
    .values({
      clientId: client,
      title: "Concurrent capped proposal fixture",
      categoryId: "admin-va",
      subcategoryId: sub!.id,
      status: "open",
      proposalCap: 25,
    })
    .returning();
  return { jobId: job!.id, ids };
}
it("restricted badge and cover-letter masking are enforced on the server", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const [restricted] = await tx
      .select()
      .from(subcategories)
      .where(sql`${subcategories.restrictedTo} is not null`)
      .limit(1);
    expect(restricted).toBeDefined();
    await tx
      .update(jobs)
      .set({
        categoryId: restricted!.categoryId,
        subcategoryId: restricted!.id,
      })
      .where(eq(jobs.id, f.job.id));
    await expect(
      submitProposal(tx, f.freelancer, proposal(f.job.id)),
    ).rejects.toMatchObject({ code: "SUBCATEGORY_RESTRICTED" });
    await tx
      .update(jobs)
      .set({ categoryId: f.job.categoryId, subcategoryId: f.job.subcategoryId })
      .where(eq(jobs.id, f.job.id));
    const result = await submitProposal(tx, f.freelancer, {
      ...proposal(f.job.id),
      coverLetter:
        proposal(f.job.id).coverLetter + " Please call me on +233241234567.",
    });
    expect(result.coverLetter).not.toContain("233241234567");
    expect(result.coverLetter).toContain("•••");
  }));
it("publication revalidates drafts written directly through RLS", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx
      .update(jobs)
      .set({
        status: "draft",
        description: "too short",
        budgetMinPesewas: 1,
        budgetMaxPesewas: 1,
      })
      .where(eq(jobs.id, f.job.id));
    await expect(submitJob(tx, f.client, f.job.id)).rejects.toMatchObject({
      code: "VALIDATION",
    });
  }));

it("auto-opens only after verified phone and an authoritative successful client payment", async () =>
  rolledBack(db, async (tx) => {
    const source = await fixture(tx),
      payer = await paymentFixture(tx);
    await tx
      .update(users)
      .set({ isClient: true, phoneVerifiedAt: clock.now() })
      .where(eq(users.id, payer.clientId));
    const first = await saveJobDraft(tx, payer.clientId, source.input);
    expect((await submitJob(tx, payer.clientId, first.id)).status).toBe(
      "pending_review",
    );
    await tx.insert(payments).values({
      contractId: payer.contract.id,
      milestoneId: payer.milestone.id,
      clientId: payer.clientId,
      freelancerId: payer.freelancerId,
      amountPesewas: 150000,
      processingFeePesewas: 2925,
      totalPesewas: 152925,
      reference: `job-auto-${randomUUID()}`,
      attempt: 1,
      status: "success",
      paystackTransactionId: randomUUID(),
      paidAt: clock.now(),
    });
    const second = await saveJobDraft(tx, payer.clientId, source.input),
      opened = await submitJob(tx, payer.clientId, second.id);
    expect(opened.status).toBe("open");
    expect(opened.moderation).toMatchObject({
      automatic: true,
      review_required: true,
    });
    expect(opened.proposalCap).toBe(25);
  }));

it("full draft replacement clears optional values instead of retaining old database values", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const [template] = await tx.execute<{ id: string }>(
      sql`select id from templates where kind='job' limit 1`,
    );
    const draft = await saveJobDraft(tx, f.client, {
      ...f.input,
      startBy: "2030-01-15",
      durationDays: 30,
      locationRegion: "greater-accra",
      templateId: template!.id,
    });
    const cleared = await saveJobDraft(tx, f.client, f.input, draft.id);
    expect(cleared).toMatchObject({
      startBy: null,
      durationDays: null,
      locationRegion: null,
      templateId: null,
    });
  }));

function adminContext(userId: string, scopes: string[]): AuthContext {
  return {
    userId,
    sessionId: randomUUID(),
    amr: [],
    emailVerified: true,
    phoneVerified: true,
    appMetadata: { role: "admin", admin_scopes: scopes },
  };
}
it("published job review requires moderation scope, keeps or closes legally, audits, and rejects replay", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      adminId = await actor(tx);
    await tx
      .update(jobs)
      .set({ moderation: { automatic: true, review_required: true } })
      .where(eq(jobs.id, f.job.id));
    await expect(
      withAuthContext(adminContext(adminId, ["support"]), () =>
        reviewPublishedJob(
          tx,
          f.job.id,
          "keep",
          [],
          "Checked the job",
          adminId,
        ),
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      withAuthContext(
        { ...adminContext(adminId, ["moderation"]), appMetadata: {} },
        () =>
          reviewPublishedJob(
            tx,
            f.job.id,
            "close",
            [],
            "Checked the job",
            adminId,
          ),
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await withAuthContext(adminContext(adminId, ["moderation"]), async () => {
      const kept = await reviewPublishedJob(
        tx,
        f.job.id,
        "keep",
        ["checked"],
        "Checked the job",
        adminId,
      );
      expect(kept.status).toBe("open");
      expect(kept.moderation).toMatchObject({
        automatic: true,
        review_required: false,
        review_decision: "keep",
      });
      await expect(
        reviewPublishedJob(tx, f.job.id, "close", [], "Repeat review", adminId),
      ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
      const draft = await saveJobDraft(tx, f.client, f.input);
      await tx
        .update(jobs)
        .set({
          status: "open",
          moderation: { automatic: true, review_required: true },
        })
        .where(eq(jobs.id, draft.id));
      const proposalRow = await submitProposal(
        tx,
        f.freelancer,
        proposal(draft.id),
      );
      const closed = await reviewPublishedJob(
        tx,
        draft.id,
        "close",
        ["suspicious_request"],
        "Review found suspicious work",
        adminId,
      );
      expect(closed).toMatchObject({
        status: "closed",
        moderation: { review_required: false, review_decision: "close" },
      });
      expect(
        (
          await tx
            .select()
            .from(proposals)
            .where(eq(proposals.id, proposalRow.id))
        )[0]?.status,
      ).toBe("closed");
      const messages = await tx
        .select()
        .from(notifications)
        .where(eq(notifications.userId, f.freelancer));
      expect(messages.some((n) => n.type === "proposal_status")).toBe(true);
      await expect(
        reviewPublishedJob(tx, draft.id, "keep", [], "Repeat review", adminId),
      ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
      const audits = await tx
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.actorId, adminId));
      expect(audits).toHaveLength(2);
      expect(audits.map((a) => a.action)).toEqual([
        "job.review_published",
        "job.review_published",
      ]);
      expect(audits[0]?.before).toEqual({
        status: "open",
        review_required: true,
      });
      expect(audits[1]?.after).toMatchObject({
        status: "closed",
        review_required: false,
        decision: "close",
      });
    });
  }));

function signal() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
async function committedFixture(
  run: (
    f: Awaited<ReturnType<typeof fixture>>,
    secondJobId: string,
  ) => Promise<void>,
) {
  const f = await db.transaction(fixture);
  let secondJobId = "";
  try {
    const second = await db.transaction(async (tx) => {
      const row = await saveJobDraft(tx, f.client, f.input);
      await tx.update(jobs).set({ status: "open" }).where(eq(jobs.id, row.id));
      return row;
    });
    secondJobId = second.id;
    await run(f, second.id);
  } finally {
    const ids = [f.client, f.freelancer, f.other],
      jobIds = [f.job.id, secondJobId].filter(Boolean);
    await db.delete(jobInvites).where(inArray(jobInvites.jobId, jobIds));
    await db.delete(proposals).where(inArray(proposals.jobId, jobIds));
    await db
      .delete(scheduledTasks)
      .where(inArray(scheduledTasks.refId, jobIds));
    await db.delete(jobs).where(inArray(jobs.id, jobIds));
    await db
      .delete(notificationOutbox)
      .where(inArray(notificationOutbox.userId, ids));
    await db.delete(notifications).where(inArray(notifications.userId, ids));
    await db
      .delete(proposalAllowances)
      .where(inArray(proposalAllowances.userId, ids));
    await db
      .delete(freelancerProfiles)
      .where(inArray(freelancerProfiles.userId, ids));
    await db.delete(users).where(inArray(users.id, ids));
    await db.execute(sql`delete from auth.users where id in ${ids}`);
  }
}
it("concurrent client invite and freelancer application on different jobs do not deadlock authorization or FK reads", async () =>
  committedFixture(async (f, secondJobId) => {
    const ready = signal();
    let entered = 0;
    async function barrier() {
      if (++entered === 2) ready.resolve();
      await ready.promise;
    }
    const results = await Promise.allSettled([
      db.transaction(async (tx) => {
        await tx.execute(sql`set local statement_timeout='5s'`);
        await activeUser(tx, f.freelancer, "freelancer");
        await barrier();
        return submitProposal(tx, f.freelancer, proposal(f.job.id));
      }),
      db.transaction(async (tx) => {
        await tx.execute(sql`set local statement_timeout='5s'`);
        await activeUser(tx, f.client, "client");
        await barrier();
        return inviteToJob(tx, f.client, secondJobId, f.freelancer);
      }),
    ]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(
      await db.select().from(proposals).where(eq(proposals.jobId, f.job.id)),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(jobInvites)
        .where(eq(jobInvites.jobId, secondJobId)),
    ).toHaveLength(1);
  }));
it("concurrent applications on different jobs still serialize the last monthly allowance", async () =>
  committedFixture(async (f, secondJobId) => {
    await db.insert(proposalAllowances).values({
      userId: f.freelancer,
      period: clock.now().toISOString().slice(0, 7),
      used: 29,
      limit: 30,
    });
    const ready = signal();
    let entered = 0;
    const results = await Promise.allSettled(
      [f.job.id, secondJobId].map((jobId) =>
        db.transaction(async (tx) => {
          await tx.execute(sql`set local statement_timeout='5s'`);
          await activeUser(tx, f.freelancer, "freelancer");
          if (++entered === 2) ready.resolve();
          await ready.promise;
          return submitProposal(tx, f.freelancer, proposal(jobId));
        }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { code: "PROPOSAL_ALLOWANCE_EXCEEDED" },
    });
    expect(
      (
        await db
          .select()
          .from(proposalAllowances)
          .where(eq(proposalAllowances.userId, f.freelancer))
      )[0]?.used,
    ).toBe(30);
  }));
it("authorization holds suspension until commit and waits for an earlier suspension before checking status", async () =>
  committedFixture(async (f) => {
    const authorized = signal(),
      releaseAuthorization = signal(),
      updaterStarted = signal();
    let readerPid = 0,
      updaterPid = 0;
    const reader = db.transaction(async (tx) => {
      await tx.execute(sql`set local statement_timeout='5s'`);
      readerPid = (
        await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)
      )[0]!.pid;
      await activeUser(tx, f.freelancer);
      authorized.resolve();
      await releaseAuthorization.promise;
    });
    await authorized.promise;
    const updater = db.transaction(async (tx) => {
      await tx.execute(sql`set local statement_timeout='5s'`);
      updaterPid = (
        await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)
      )[0]!.pid;
      updaterStarted.resolve();
      await tx
        .update(users)
        .set({ status: "suspended" })
        .where(eq(users.id, f.freelancer));
    });
    try {
      await updaterStarted.promise;
      await expect
        .poll(
          async () =>
            (
              await db.execute<{ blockers: number[] }>(
                sql`select pg_blocking_pids(${updaterPid}) as blockers`,
              )
            )[0]!.blockers,
        )
        .toContain(readerPid);
    } finally {
      releaseAuthorization.resolve();
      await Promise.all([reader, updater]);
    }
    await expect(
      db.transaction((tx) => activeUser(tx, f.freelancer)),
    ).rejects.toMatchObject({ code: "SUSPENDED" });
    await db
      .update(users)
      .set({ status: "active" })
      .where(eq(users.id, f.freelancer));
    const suspended = signal(),
      releaseSuspension = signal(),
      readerStarted = signal();
    const first = db.transaction(async (tx) => {
      await tx.execute(sql`set local statement_timeout='5s'`);
      updaterPid = (
        await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)
      )[0]!.pid;
      await tx
        .update(users)
        .set({ status: "suspended" })
        .where(eq(users.id, f.freelancer));
      suspended.resolve();
      await releaseSuspension.promise;
    });
    await suspended.promise;
    const second = db.transaction(async (tx) => {
      await tx.execute(sql`set local statement_timeout='5s'`);
      readerPid = (
        await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)
      )[0]!.pid;
      readerStarted.resolve();
      return activeUser(tx, f.freelancer);
    });
    const outcome = Promise.allSettled([first, second]);
    try {
      await readerStarted.promise;
      await expect
        .poll(
          async () =>
            (
              await db.execute<{ blockers: number[] }>(
                sql`select pg_blocking_pids(${readerPid}) as blockers`,
              )
            )[0]!.blockers,
        )
        .toContain(updaterPid);
    } finally {
      releaseSuspension.resolve();
    }
    expect((await outcome)[1]).toMatchObject({
      status: "rejected",
      reason: { code: "SUSPENDED" },
    });
  }));

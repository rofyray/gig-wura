import { randomUUID } from "node:crypto";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  freelancerProfiles,
  clientProfiles,
  services,
  contracts,
  milestones,
  scheduledTasks,
  blocks,
  payments,
  refunds,
  ledgerTransactions,
  type Transaction,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { rolledBack } from "../securepay/fixtures";
import { withAuthContext } from "../auth/context";
import {
  saveServiceDraft,
  submitServiceForReview,
  moderateService,
  changeServiceStatus,
  getPublicService,
  requestServiceQuote,
  refreshServiceSnapshots,
  serviceConfig,
} from "./index";
import {
  createServiceOrder,
  activateFundedServiceOrder,
  prepareServiceCheckout,
} from "./order";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
import { configureFundingLifecycle } from "../securepay/fundingLifecycle";
import { providerFixture, chargeFor } from "../securepay/fixtures";
import { clock } from "../clock";
import {
  submitRequirements,
  serviceRequirementsDeadline,
} from "./requirements";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  new URL(url).port !== "56322" ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
)
  throw new Error("Only local DB allowed");
const { db, close } = createDatabase(url),
  clients = localClients();
afterAll(close);
afterEach(() => {
  configureFundingLifecycle(null);
  vi.restoreAllMocks();
});
async function fixture(
  tx: Transaction,
  options: { monthly?: boolean; questions?: boolean } = {},
) {
  const freelancerId = randomUUID(),
    clientId = randomUUID(),
    otherId = randomUUID(),
    adminId = randomUUID(),
    id = randomUUID();
  for (const uid of [freelancerId, clientId, otherId, adminId])
    await tx.execute(
      sql`insert into auth.users(id,email) values(${uid},${`${uid}@example.test`})`,
    );
  await tx
    .update(users)
    .set({
      isFreelancer: true,
      activeMode: "freelancer",
      displayName: "Ama Mensah",
    })
    .where(eq(users.id, freelancerId));
  await tx.update(users).set({ isClient: true }).where(eq(users.id, clientId));
  await tx.insert(clientProfiles).values({
    userId: clientId,
    entityType: "company",
    region: "greater-accra",
  });
  await tx.insert(freelancerProfiles).values({
    userId: freelancerId,
    handle: `srv-${freelancerId.slice(0, 20)}`,
    applicationStatus: "approved",
    kycStatus: "verified",
    published: true,
  });
  const draft = {
    title: "Monthly bookkeeping for small shops",
    categoryId: "accounting-finance" as const,
    subcategoryId: "bookkeeping",
    description: "Keep clear records and reconcile monthly accounts.",
    gallery: [] as { path: string; kind: "pdf" }[],
    tags: ["accounts"],
    billing: options.monthly ? ("monthly" as const) : ("one_off" as const),
    tiers: [
      {
        key: "basic" as const,
        name: "Basic",
        summary: "Reconcile one month",
        pricePesewas: 10000,
        deliveryDays: 7,
        revisions: 1,
        features: ["Accounts"],
      },
    ],
    requirements: options.questions
      ? [
          {
            id: "brief",
            type: "text" as const,
            prompt: "Which month?",
            required: true,
          },
          {
            id: "format",
            type: "choice" as const,
            prompt: "Which format?",
            required: true,
            options: ["PDF", "Spreadsheet"],
          },
        ]
      : [],
  };
  return { freelancerId, clientId, otherId, adminId, id, draft };
}
async function withMedia(
  fn: (
    tx: Transaction,
    f: Awaited<ReturnType<typeof fixture>>,
  ) => Promise<void>,
  options: { monthly?: boolean; questions?: boolean } = {},
) {
  let path: string | undefined;
  try {
    await rolledBack(db, async (tx) => {
      const f = await fixture(tx, options);
      path = `${f.id}/${f.freelancerId}/${randomUUID()}.pdf`;
      const upload = await clients.admin.storage
        .from("service-media")
        .upload(path, Buffer.from("%PDF-fixture"), {
          contentType: "application/pdf",
        });
      if (upload.error) throw upload.error;
      f.draft.gallery = [{ path, kind: "pdf" }];
      await fn(tx, f);
    });
  } finally {
    if (path) await clients.admin.storage.from("service-media").remove([path]);
  }
}
async function publish(
  tx: Transaction,
  f: Awaited<ReturnType<typeof fixture>>,
) {
  await saveServiceDraft(f.freelancerId, { id: f.id, draft: f.draft }, tx);
  const result = await submitServiceForReview(f.freelancerId, f.id, tx);
  await withAuthContext(
    {
      userId: f.adminId,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: false,
      appMetadata: { role: "admin", admin_scopes: ["moderation"] },
    },
    () =>
      moderateService(
        f.adminId,
        { serviceId: f.id, decision: "published", reasonCodes: [], note: "" },
        tx,
      ),
  );
  return result;
}
it("creates an empty-gallery draft before uploads; rejects foreign ownership, invalid prices and publishing empty gallery", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const row = await saveServiceDraft(
      f.freelancerId,
      { id: f.id, draft: f.draft },
      tx,
    );
    expect(row.gallery).toEqual([]);
    await expect(
      saveServiceDraft(f.otherId, { id: f.id, draft: f.draft }, tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      submitServiceForReview(f.freelancerId, f.id, tx),
    ).rejects.toThrow();
    await expect(
      saveServiceDraft(
        f.freelancerId,
        {
          id: f.id,
          draft: {
            ...f.draft,
            tiers: [{ ...f.draft.tiers[0], pricePesewas: 1 }],
          },
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "AMOUNT_OUT_OF_RANGE" });
    await expect(
      tx.transaction((inner) =>
        inner
          .update(services)
          .set({ status: "pending_review" })
          .where(eq(services.id, f.id)),
      ),
    ).rejects.toThrow();
  }));
it("submits owned media, audits moderator publication, preserves slug, and hides significant edits for review", () =>
  withMedia(async (tx, f) => {
    const submitted = await publish(tx, f);
    await saveServiceDraft(f.freelancerId, { id: f.id, draft: f.draft }, tx);
    expect(submitted.slug).toMatch(
      /^monthly-bookkeeping-for-small-shops-[a-z0-9]{4}$/,
    );
    expect((await getPublicService(submitted.slug, tx))?.owner.id).toBe(
      f.freelancerId,
    );
    await expect(
      saveServiceDraft(
        f.freelancerId,
        {
          id: f.id,
          draft: { ...f.draft, title: "Updated monthly bookkeeping service" },
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const edited = await saveServiceDraft(
      f.freelancerId,
      {
        id: f.id,
        draft: { ...f.draft, title: "Updated monthly bookkeeping service" },
        confirmReview: true,
      },
      tx,
    );
    expect(edited.status).toBe("pending_review");
    expect(edited.slug).toBe(submitted.slug);
    expect(await getPublicService(submitted.slug, tx)).toBeNull();
    const audit = await tx.execute(
      sql`select action from public.audit_logs where target_id=${f.id}`,
    );
    expect(audit).toHaveLength(1);
  }));
it("rejects fake/foreign media and restricts live service transitions", () =>
  withMedia(async (tx, f) => {
    await expect(
      saveServiceDraft(
        f.freelancerId,
        {
          id: f.id,
          draft: {
            ...f.draft,
            gallery: [{ path: `${f.id}/${f.otherId}/fake.pdf`, kind: "pdf" }],
          },
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const result = await publish(tx, f);
    await changeServiceStatus(f.freelancerId, f.id, "paused", tx);
    expect(await getPublicService(result.slug, tx)).toBeNull();
    await changeServiceStatus(f.freelancerId, f.id, "published", tx);
    await changeServiceStatus(f.freelancerId, f.id, "archived", tx);
    await expect(
      changeServiceStatus(f.freelancerId, f.id, "published", tx),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  }));
it("reuses unfunded orders, snapshots tier/config/entity, and rejects self purchase/outsider", () =>
  withMedia(async (tx, f) => {
    await publish(tx, f);
    const first = await createServiceOrder(f.clientId, f.id, "basic", tx),
      second = await createServiceOrder(f.clientId, f.id, "basic", tx);
    expect(second).toEqual(first);
    const [contract] = await tx
      .select()
      .from(contracts)
      .where(eq(contracts.id, first.contractId));
    expect(contract).toMatchObject({
      clientEntityType: "company",
      valuePesewas: 10000,
      state: "active",
      platformFeeBps: 1000,
    });
    const [milestone] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.id, first.milestoneId));
    expect(milestone).toMatchObject({
      state: "awaiting_funding",
      amountPesewas: 10000,
    });
    await expect(
      createServiceOrder(f.freelancerId, f.id, "basic", tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createServiceOrder(f.otherId, f.id, "basic", tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));
it("activates funded requirements once, validates answers and starts delivery only after client submits", () =>
  withMedia(
    async (tx, f) => {
      await publish(tx, f);
      const order = await createServiceOrder(f.clientId, f.id, "basic", tx);
      await tx
        .update(milestones)
        .set({ state: "funded", fundedAt: new Date() })
        .where(eq(milestones.id, order.milestoneId));
      await activateFundedServiceOrder(tx, order.contractId);
      await activateFundedServiceOrder(tx, order.contractId);
      const tasks = await tx
        .select()
        .from(scheduledTasks)
        .where(
          and(
            eq(scheduledTasks.type, "requirements_deadline"),
            eq(scheduledTasks.refId, order.contractId),
          ),
        );
      expect(tasks).toHaveLength(3);
      await expect(
        submitRequirements(f.otherId, order.contractId, [], tx),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        submitRequirements(
          f.clientId,
          order.contractId,
          [
            { id: "brief", value: "October" },
            { id: "format", value: "Invalid" },
          ],
          tx,
        ),
      ).rejects.toMatchObject({ code: "VALIDATION" });
      await submitRequirements(
        f.clientId,
        order.contractId,
        [
          { id: "brief", value: "October" },
          { id: "format", value: "PDF" },
        ],
        tx,
      );
      const [contract] = await tx
        .select()
        .from(contracts)
        .where(eq(contracts.id, order.contractId));
      expect(contract?.state).toBe("active");
      expect(contract?.startedAt).toBeInstanceOf(Date);
      const [milestone] = await tx
        .select()
        .from(milestones)
        .where(eq(milestones.id, order.milestoneId));
      expect(milestone?.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    },
    { questions: true },
  ));
it("monthly service orders snapshot one funded cycle with renewal metadata", () =>
  withMedia(
    async (tx, f) => {
      await publish(tx, f);
      const order = await createServiceOrder(f.clientId, f.id, "basic", tx);
      const [contract] = await tx
        .select()
        .from(contracts)
        .where(eq(contracts.id, order.contractId));
      const [milestone] = await tx
        .select()
        .from(milestones)
        .where(eq(milestones.id, order.milestoneId));
      expect(contract?.monthly).toMatchObject({
        cycle_count: 1,
        amount_pesewas: 10000,
        notice_days: 7,
      });
      expect(milestone).toMatchObject({ kind: "cycle", seq: 1 });
      expect(milestone?.cycleStart).toBeTruthy();
      expect(milestone?.cycleEnd).toBeTruthy();
    },
    { monthly: true },
  ));
it("unpublished or suspended freelancers cannot receive orders or quote requests", () =>
  withMedia(async (tx, f) => {
    await publish(tx, f);
    await tx
      .update(freelancerProfiles)
      .set({ published: false })
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    await expect(
      createServiceOrder(f.clientId, f.id, "basic", tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      requestServiceQuote(f.clientId, f.id, tx),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));

it("checkout retries display the order fee snapshot after catalogue changes", () =>
  withMedia(async (tx, f) => {
    await publish(tx, f);
    const first = await prepareServiceCheckout(f.clientId, f.id, "basic", tx);
    expect(first.total).toEqual({
      milestone: 10000,
      processingFee: 195,
      totalCharged: 10195,
    });
    await tx
      .update(services)
      .set({
        tiers: [
          {
            key: "basic",
            name: "Basic",
            summary: "Changed",
            price_pesewas: 20000,
            delivery_days: 7,
            revisions: 1,
            features: ["Accounts"],
          },
        ],
      })
      .where(eq(services.id, f.id));
    const retry = await prepareServiceCheckout(f.clientId, f.id, "basic", tx);
    expect(retry).toEqual(first);
    const fundedAt = new Date("2026-11-02T12:00:00Z");
    await tx
      .update(milestones)
      .set({ state: "funded", fundedAt })
      .where(eq(milestones.id, first.milestoneId));
    await activateFundedServiceOrder(tx, first.contractId);
    await activateFundedServiceOrder(tx, first.contractId);
    const [milestone] = await tx
      .select()
      .from(milestones)
      .where(eq(milestones.id, first.milestoneId));
    expect(milestone?.dueDate).toBe("2026-11-09");
    const [contract] = await tx
      .select()
      .from(contracts)
      .where(eq(contracts.id, first.contractId));
    expect(contract?.startedAt).toEqual(fundedAt);
  }));

it("verified funding activates deadlines atomically and expired requirements create only one refund intent", () =>
  withMedia(
    async (tx, f) => {
      await publish(tx, f);
      const order = await createServiceOrder(f.clientId, f.id, "basic", tx);
      configureFundingLifecycle((sameTx, event) =>
        activateFundedServiceOrder(sameTx, event.contractId),
      );
      const now = new Date("2026-11-02T12:00:00Z");
      const nowSpy = vi.spyOn(clock, "now").mockReturnValue(now);
      const init = await startFundingInTx(
        tx,
        f.clientId,
        order.milestoneId,
        providerFixture(),
      );
      const [payment] = await tx
        .select()
        .from(payments)
        .where(eq(payments.reference, init.reference));
      await applyVerifiedCharge(tx, init.reference, chargeFor(payment!));
      await applyVerifiedCharge(tx, init.reference, chargeFor(payment!));
      const tasks = await tx
        .select()
        .from(scheduledTasks)
        .where(
          and(
            eq(scheduledTasks.type, "requirements_deadline"),
            eq(scheduledTasks.refId, order.contractId),
          ),
        );
      expect(tasks).toHaveLength(3);
      expect(
        await tx
          .select()
          .from(ledgerTransactions)
          .where(eq(ledgerTransactions.idempotencyKey, `fund:${payment!.id}`)),
      ).toHaveLength(1);
      const expiry = tasks.find((task) => task.dedupeKey.endsWith(":0"))!;
      nowSpy.mockReturnValue(new Date(expiry.runAt.getTime() + 1000));
      await serviceRequirementsDeadline(expiry, tx);
      await serviceRequirementsDeadline(expiry, tx);
      expect(
        await tx
          .select()
          .from(refunds)
          .where(eq(refunds.milestoneId, order.milestoneId)),
      ).toHaveLength(1);
      const [contract] = await tx
        .select()
        .from(contracts)
        .where(eq(contracts.id, order.contractId));
      expect(contract?.state).toBe("cancelled");
    },
    { questions: true },
  ));

it("restricted categories require a current credential and public actions honor blocks", () =>
  withMedia(async (tx, f) => {
    f.draft.subcategoryId = "statutory-audit";
    await saveServiceDraft(f.freelancerId, { id: f.id, draft: f.draft }, tx);
    await expect(
      submitServiceForReview(f.freelancerId, f.id, tx),
    ).rejects.toMatchObject({ code: "SUBCATEGORY_RESTRICTED" });
    await tx
      .update(freelancerProfiles)
      .set({
        badges: [
          {
            type: "icag_practising",
            granted_at: "2020-01-01",
            expires_at: "2020-12-31",
          },
        ],
      })
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    await expect(
      submitServiceForReview(f.freelancerId, f.id, tx),
    ).rejects.toMatchObject({ code: "SUBCATEGORY_RESTRICTED" });
    await tx
      .update(freelancerProfiles)
      .set({
        badges: [
          {
            type: "icag_practising",
            granted_at: "2026-01-01",
            expires_at: "2099-12-31",
          },
        ],
      })
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    await publish(tx, f);
    await tx
      .insert(blocks)
      .values({ blockerId: f.freelancerId, blockedId: f.clientId });
    await expect(
      createServiceOrder(f.clientId, f.id, "basic", tx),
    ).rejects.toMatchObject({ code: "BLOCKED" });
    await expect(
      requestServiceQuote(f.clientId, f.id, tx),
    ).rejects.toMatchObject({ code: "BLOCKED" });
  }));
it("publication caps include pending review and snapshot refresh updates every owned listing", () =>
  withMedia(async (tx, f) => {
    await publish(tx, f);
    const secondId = randomUUID();
    await saveServiceDraft(
      f.freelancerId,
      { id: secondId, draft: { ...f.draft, gallery: [] } },
      tx,
    );
    await tx
      .update(users)
      .set({ displayName: "Ama Updated" })
      .where(eq(users.id, f.freelancerId));
    await tx
      .update(freelancerProfiles)
      .set({
        stats: { rating_avg: 4.8, rating_count: 7, response_time_mins: 60 },
      })
      .where(eq(freelancerProfiles.userId, f.freelancerId));
    await refreshServiceSnapshots(f.freelancerId, tx);
    const snapshots = await tx
      .select({
        snapshot: services.freelancerSnapshot,
        search: services.search,
        min: services.minPricePesewas,
      })
      .from(services)
      .where(eq(services.freelancerId, f.freelancerId));
    expect(snapshots).toHaveLength(2);
    for (const row of snapshots) {
      expect(row.snapshot).toMatchObject({
        display_name: "Ama Updated",
        rating: 4.8,
        response_time_mins: 60,
      });
      expect(String(row.search)).toContain("bookkeeping");
      expect(row.min).toBe(10000);
    }
    const config = await serviceConfig(tx);
    for (let i = 1; i < config.limits.max_published_services; i++)
      await tx.insert(services).values({
        freelancerId: f.freelancerId,
        title: "Capacity fixture service",
        categoryId: f.draft.categoryId,
        subcategoryId: f.draft.subcategoryId,
        gallery: f.draft.gallery,
        status: "pending_review",
        tiers: [
          {
            key: "basic",
            name: "Basic",
            summary: "Fixture",
            price_pesewas: 10000,
            delivery_days: 7,
            revisions: 1,
            features: ["Accounts"],
          },
        ],
      });
    await changeServiceStatus(f.freelancerId, f.id, "paused", tx);
    await tx.insert(services).values({
      freelancerId: f.freelancerId,
      title: "Last capacity fixture service",
      categoryId: f.draft.categoryId,
      subcategoryId: f.draft.subcategoryId,
      gallery: f.draft.gallery,
      status: "pending_review",
      tiers: [
        {
          key: "basic",
          name: "Basic",
          summary: "Fixture",
          price_pesewas: 10000,
          delivery_days: 7,
          revisions: 1,
          features: ["Accounts"],
        },
      ],
    });
    await expect(
      changeServiceStatus(f.freelancerId, f.id, "published", tx),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  }));

it("paused edits and resume cannot publish contact details", () =>
  withMedia(async (tx, f) => {
    await publish(tx, f);
    await changeServiceStatus(f.freelancerId, f.id, "paused", tx);
    await expect(
      saveServiceDraft(
        f.freelancerId,
        {
          id: f.id,
          draft: {
            ...f.draft,
            description: "Contact me at seller@example.com",
          },
        },
        tx,
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    // Defense against a legacy paused row already carrying contact information.
    await tx
      .update(services)
      .set({ description: "Contact me at seller@example.com" })
      .where(eq(services.id, f.id));
    await expect(
      changeServiceStatus(f.freelancerId, f.id, "published", tx),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const [row] = await tx.select().from(services).where(eq(services.id, f.id));
    expect(row?.status).toBe("paused");
  }));
it("checkout destination follows immutable order questions when the live listing changes", () =>
  withMedia(
    async (tx, f) => {
      await publish(tx, f);
      const prepared = await prepareServiceCheckout(
        f.clientId,
        f.id,
        "basic",
        tx,
      );
      expect(prepared.fundedDestination).toBe(
        `/orders/${prepared.contractId}/requirements`,
      );
      await tx
        .update(services)
        .set({ requirements: [] })
        .where(eq(services.id, f.id));
      expect(
        await prepareServiceCheckout(f.clientId, f.id, "basic", tx),
      ).toEqual(prepared);
      await tx
        .update(milestones)
        .set({ state: "funded", fundedAt: new Date() })
        .where(eq(milestones.id, prepared.milestoneId));
      await activateFundedServiceOrder(tx, prepared.contractId);
      const [contract] = await tx
        .select()
        .from(contracts)
        .where(eq(contracts.id, prepared.contractId));
      expect(contract?.state).toBe("awaiting_requirements");
    },
    { questions: true },
  ));

it("a claimed requirements reminder is harmless after answers have activated the contract", () =>
  withMedia(
    async (tx, f) => {
      await publish(tx, f);
      const order = await createServiceOrder(f.clientId, f.id, "basic", tx);
      await tx
        .update(milestones)
        .set({ state: "funded", fundedAt: new Date() })
        .where(eq(milestones.id, order.milestoneId));
      await activateFundedServiceOrder(tx, order.contractId);
      const [task] = await tx
        .select()
        .from(scheduledTasks)
        .where(
          and(
            eq(scheduledTasks.refId, order.contractId),
            eq(scheduledTasks.type, "requirements_deadline"),
          ),
        )
        .limit(1);
      await submitRequirements(
        f.clientId,
        order.contractId,
        [
          { id: "brief", value: "November" },
          { id: "format", value: "PDF" },
        ],
        tx,
      );
      const before = await tx.execute(
        sql`select count(*)::integer as total from public.notifications where user_id=${f.clientId}::uuid`,
      );
      await serviceRequirementsDeadline({ ...task!, status: "running" }, tx);
      const after = await tx.execute(
        sql`select count(*)::integer as total from public.notifications where user_id=${f.clientId}::uuid`,
      );
      expect(after).toEqual(before);
      expect(
        await tx
          .select()
          .from(refunds)
          .where(eq(refunds.milestoneId, order.milestoneId)),
      ).toHaveLength(0);
    },
    { questions: true },
  ));

it("requirements submission does not deadlock against a worker that already owns its reminder task", async () => {
  const setup = await db.transaction(async (tx) => {
    const f = await fixture(tx, { questions: true });
    const [contract] = await tx
      .insert(contracts)
      .values({
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        source: "service",
        type: "milestones",
        title: "Disposable concurrency fixture",
        state: "awaiting_requirements",
        platformFeeBps: 1000,
        processingFeeBps: 195,
        configVersion: 1,
        clientEntityType: "company",
        requirements: {
          questions: f.draft.requirements,
          answers: [],
          delivery_days: 7,
          due_at: new Date(Date.now() + 86400000).toISOString(),
        },
      })
      .returning();
    const [milestone] = await tx
      .insert(milestones)
      .values({
        contractId: contract!.id,
        seq: 1,
        kind: "milestone",
        title: "Concurrency fixture",
        amountPesewas: 10000,
        state: "funded",
        fundedAt: new Date(),
      })
      .returning();
    await tx
      .update(contracts)
      .set({ currentMilestoneId: milestone!.id })
      .where(eq(contracts.id, contract!.id));
    const [task] = await tx
      .insert(scheduledTasks)
      .values({
        type: "requirements_deadline",
        refId: contract!.id,
        refTable: "contracts",
        dedupeKey: `requirements_deadline:${contract!.id}:2`,
        runAt: new Date(),
      })
      .returning();
    return { f, contract: contract!, milestone: milestone!, task: task! };
  });
  const barrier = () => {
    let release!: () => void;
    const promise = new Promise<void>((resolve) => {
      release = resolve;
    });
    return { promise, release };
  };
  const taskLocked = barrier(),
    contractLocked = barrier(),
    handlerStarted = barrier();
  const rollback = new Error("Rollback concurrent mutation");
  const rollbackOnly = async (run: (tx: Transaction) => Promise<void>) => {
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`set local statement_timeout = '5s'`);
        await run(tx);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  };
  let workerPid = 0,
    submissionPid = 0;
  try {
    const worker = rollbackOnly(async (tx) => {
      const [pid] = await tx.execute<{ pid: number }>(
        sql`select pg_backend_pid() as pid`,
      );
      workerPid = pid!.pid;
      await tx
        .select()
        .from(scheduledTasks)
        .where(eq(scheduledTasks.id, setup.task.id))
        .for("update");
      await tx
        .update(scheduledTasks)
        .set({ status: "running" })
        .where(eq(scheduledTasks.id, setup.task.id));
      taskLocked.release();
      await contractLocked.promise;
      handlerStarted.release();
      await serviceRequirementsDeadline(
        { ...setup.task, status: "running" },
        tx,
      );
    });
    const submission = rollbackOnly(async (tx) => {
      const [pid] = await tx.execute<{ pid: number }>(
        sql`select pg_backend_pid() as pid`,
      );
      submissionPid = pid!.pid;
      await taskLocked.promise;
      // Match the public mutation order: milestone before contract, as in P3 funding.
      await tx
        .select()
        .from(milestones)
        .where(eq(milestones.id, setup.milestone.id))
        .for("update");
      await tx
        .select()
        .from(contracts)
        .where(eq(contracts.id, setup.contract.id))
        .for("update");
      contractLocked.release();
      await handlerStarted.promise;
      await submitRequirements(
        setup.f.clientId,
        setup.contract.id,
        [
          { id: "brief", value: "November" },
          { id: "format", value: "PDF" },
        ],
        tx,
      );
    });
    const results = await Promise.allSettled([worker, submission]);
    for (const result of results)
      if (result.status === "rejected") throw result.reason;
    expect(workerPid).not.toBe(submissionPid);
  } finally {
    taskLocked.release();
    contractLocked.release();
    handlerStarted.release();
    await db.transaction(async (tx) => {
      await tx
        .delete(scheduledTasks)
        .where(eq(scheduledTasks.id, setup.task.id));
      await tx
        .update(contracts)
        .set({ currentMilestoneId: null })
        .where(eq(contracts.id, setup.contract.id));
      await tx.delete(milestones).where(eq(milestones.id, setup.milestone.id));
      await tx.delete(contracts).where(eq(contracts.id, setup.contract.id));
      await tx
        .delete(clientProfiles)
        .where(eq(clientProfiles.userId, setup.f.clientId));
      await tx
        .delete(freelancerProfiles)
        .where(eq(freelancerProfiles.userId, setup.f.freelancerId));
      for (const uid of [
        setup.f.clientId,
        setup.f.freelancerId,
        setup.f.otherId,
        setup.f.adminId,
      ])
        await tx.execute(sql`delete from auth.users where id=${uid}::uuid`);
    });
  }
});

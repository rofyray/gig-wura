import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  freelancerProfiles,
  jobs,
  conciergeRequests,
  auditLogs,
  jobInvites,
  notifications,
  type Transaction,
} from "@gigwura/db";
import { withAuthContext } from "../auth/context";
import { rolledBack } from "../securepay/fixtures";
import { configureConciergeInvites } from "../concierge/index";
import { inviteToJob } from "../jobs/index";
import { createAdminModeration } from "./moderation";
import { createAdminConcierge } from "./concierge";
import { createAdminQueues } from "./queues";
import { adminQueueCounts } from "./stats";

const url = process.env.DATABASE_URL!;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local admin adapter tests only");
const { db, close } = createDatabase(url);
afterAll(close);
const auth = <T>(id: string, scopes: string[], run: () => Promise<T>) =>
  withAuthContext(
    {
      userId: id,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: false,
      appMetadata: { role: "admin", admin_scopes: scopes },
    },
    run,
  );
async function fixture(tx: Transaction) {
  const admin = randomUUID(),
    client = randomUUID(),
    candidates = [randomUUID(), randomUUID()];
  for (const id of [admin, client, ...candidates]) {
    await tx.execute(
      sql`insert into auth.users(id,email,raw_app_meta_data) values(${id},${`${id}@example.test`},${JSON.stringify(id === admin ? { role: "admin", admin_scopes: ["super"] } : {})}::jsonb)`,
    );
    await tx
      .update(users)
      .set({
        displayName: "Admin adapter fixture",
        isClient: id === client,
        isFreelancer: candidates.includes(id),
      })
      .where(eq(users.id, id));
  }
  for (const [index, id] of candidates.entries())
    await tx.insert(freelancerProfiles).values({
      userId: id,
      handle: `adapter${id.replaceAll("-", "").slice(0, 20)}`,
      headline: `Bookkeeping ${admin}`,
      published: true,
      applicationStatus: "approved",
      kycStatus: "verified",
      categoryIds: ["accounting-finance"],
      region: index === 0 ? "greater-accra" : "ashanti",
      languages: [{ code: "en" }],
      projectFromPesewas: 100000,
    });
  const [job] = await tx
    .insert(jobs)
    .values({
      clientId: client,
      title: "Bookkeeping for a growing business",
      description: "Organize the accounts and prepare a monthly report.",
      categoryId: "accounting-finance",
      subcategoryId: "bookkeeping",
      status: "pending_review",
      contractType: "milestones",
      budgetMinPesewas: 100000,
      budgetMaxPesewas: 150000,
    })
    .returning();
  const [request] = await tx
    .insert(conciergeRequests)
    .values({
      clientId: client,
      need: "Find a qualified bookkeeping specialist",
      contact: {
        name: "Fixture client",
        email: `${client}@example.test`,
        prefers: "email",
      },
    })
    .returning();
  return { admin, client, candidates, job: job!, request: request! };
}
const decision = (
  id: string,
  choice: "open" | "rejected" | "keep" | "close",
) => ({
  id,
  decision: choice,
  reasons: [],
  note: "Reviewed against the marketplace publication requirements.",
  reason: "Reviewed against the marketplace publication requirements.",
});
const auditFailure = new Error("Injected admin audit insert failure");
/** Fail the outer admin audit write after the real domain service and its own audit complete. */
function failingAdminAudit(tx: Transaction): Transaction {
  return new Proxy(tx, {
    get(target, key) {
      if (key === "transaction")
        return (run: (nested: Transaction) => Promise<unknown>) =>
          target.transaction((nested) => run(failingAdminAudit(nested)));
      if (key === "insert")
        return (table: typeof auditLogs) => {
          const builder = target.insert(table);
          if (table === auditLogs) {
            const values = builder.values.bind(builder);
            builder.values = ((
              input:
                | typeof auditLogs.$inferInsert
                | (typeof auditLogs.$inferInsert)[],
            ) => {
              if (
                (Array.isArray(input) ? input : [input]).some(
                  (row) =>
                    typeof row.action === "string" &&
                    row.action.startsWith("admin."),
                )
              )
                throw auditFailure;
              return Array.isArray(input) ? values(input) : values(input);
            }) as typeof builder.values;
          }
          return builder;
        };
      return Reflect.get(target, key, target) as unknown;
    },
  });
}
it("uses real JOB services to publish, acknowledge and close reviewed jobs with notifications and audits", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx.execute(sql`set local role service_role`);
    await auth(f.admin, ["moderation"], async () => {
      const service = createAdminModeration(undefined, tx);
      expect((await service.job(f.admin, f.job.id)).actionsAvailable).toBe(
        true,
      );
      await service.change(f.admin, decision(f.job.id, "open"));
      expect(
        (await tx.select().from(jobs).where(eq(jobs.id, f.job.id)))[0]!.status,
      ).toBe("open");
      expect(
        await tx
          .select()
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, f.client),
              eq(notifications.type, "job_status"),
            ),
          ),
      ).toHaveLength(1);
      await tx
        .update(jobs)
        .set({ moderation: { review_required: true } })
        .where(eq(jobs.id, f.job.id));
      await service.change(f.admin, decision(f.job.id, "keep"));
      expect(
        (await tx.select().from(jobs).where(eq(jobs.id, f.job.id)))[0]!
          .moderation,
      ).toMatchObject({ review_required: false, review_decision: "keep" });
      await expect(
        service.change(f.admin, decision(f.job.id, "keep")),
      ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
      await tx
        .update(jobs)
        .set({ moderation: { review_required: true } })
        .where(eq(jobs.id, f.job.id));
      await service.change(f.admin, decision(f.job.id, "close"));
      expect(
        (await tx.select().from(jobs).where(eq(jobs.id, f.job.id)))[0]!.status,
      ).toBe("closed");
      const audits = await tx
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.targetId, f.job.id));
      expect(
        audits.filter((row) => row.action === "admin.job.moderate"),
      ).toHaveLength(3);
      expect(
        audits.filter((row) => row.action === "job.review_published"),
      ).toHaveLength(2);
    });
  }));
it("denies wrong scopes, inactive actors, and rolls JOB state, notifications and domain audit back if the admin audit fails", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx.execute(sql`set local role service_role`);
    await auth(f.admin, ["support"], () =>
      expect(
        createAdminModeration(undefined, tx).change(
          f.admin,
          decision(f.job.id, "open"),
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
    await auth(f.admin, ["moderation"], () =>
      expect(
        createAdminModeration(undefined, failingAdminAudit(tx)).change(
          f.admin,
          decision(f.job.id, "open"),
        ),
      ).rejects.toBe(auditFailure),
    );
    expect(
      (await tx.select().from(jobs).where(eq(jobs.id, f.job.id)))[0]!.status,
    ).toBe("pending_review");
    expect(
      await tx.select().from(auditLogs).where(eq(auditLogs.targetId, f.job.id)),
    ).toHaveLength(0);
    expect(
      await tx
        .select()
        .from(notifications)
        .where(eq(notifications.userId, f.client)),
    ).toHaveLength(0);
    await tx
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, f.admin));
    await auth(f.admin, ["super"], () =>
      expect(
        createAdminModeration(undefined, tx).change(
          f.admin,
          decision(f.job.id, "open"),
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
  }));
it("runs the real concierge pipeline, filtered search and JOB invites under the audited admin adapter", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    configureConciergeInvites(inviteToJob);
    await tx.execute(sql`set local role service_role`);
    await auth(f.admin, ["support"], async () => {
      const service = createAdminConcierge(undefined, tx);
      expect(
        (await service.detail(f.admin, f.request.id)).actionsAvailable,
      ).toBe(true);
      const candidates = await service.candidates(f.admin, {
        q: f.admin,
        category: "accounting-finance",
        region: "greater-accra",
        verified: true,
        minPrice: 90000,
        maxPrice: 110000,
      });
      expect(candidates.map((row) => row.id)).toEqual([f.candidates[0]]);
      expect(
        (await service.candidates(f.admin, f.admin))
          .map((row) => row.id)
          .sort(),
      ).toEqual([...f.candidates].sort());
      expect(
        await service.candidates(f.admin, { q: f.admin, category: "admin-va" }),
      ).toEqual([]);
      await service.change(f.admin, { id: f.request.id, operation: "assign" });
      expect(
        (
          await tx
            .select()
            .from(conciergeRequests)
            .where(eq(conciergeRequests.id, f.request.id))
        )[0]!.assignedTo,
      ).toBe(f.admin);
      await service.change(f.admin, {
        id: f.request.id,
        operation: "replace",
        items: f.candidates.map((freelancerId) => ({
          freelancerId,
          note: "Matches the required bookkeeping experience.",
        })),
      });
      await tx
        .update(jobs)
        .set({ status: "open", publishedAt: new Date() })
        .where(eq(jobs.id, f.job.id));
      await service.change(f.admin, { id: f.request.id, operation: "send" });
      expect(
        (
          await tx
            .select()
            .from(conciergeRequests)
            .where(eq(conciergeRequests.id, f.request.id))
        )[0]!.status,
      ).toBe("sent");
      expect(
        await tx
          .select()
          .from(jobInvites)
          .where(
            and(
              eq(jobInvites.jobId, f.job.id),
              eq(jobInvites.source, "concierge"),
            ),
          ),
      ).toHaveLength(2);
      expect(
        await tx
          .select()
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, f.client),
              eq(notifications.type, "concierge_shortlist"),
            ),
          ),
      ).toHaveLength(1);
      await service.change(f.admin, { id: f.request.id, operation: "hired" });
      await service.change(f.admin, { id: f.request.id, operation: "close" });
      expect(
        (
          await tx
            .select()
            .from(conciergeRequests)
            .where(eq(conciergeRequests.id, f.request.id))
        )[0]!.status,
      ).toBe("closed");
      const audit = await tx
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.targetId, f.request.id));
      expect(
        audit.filter((row) => row.action.startsWith("admin.concierge.")),
      ).toHaveLength(5);
      expect(
        audit.filter((row) => row.action === "concierge.send"),
      ).toHaveLength(1);
    });
  }));
it("denies unauthorized concierge operations and rolls send/invites/notifications back when the admin audit cannot be stored", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    configureConciergeInvites(inviteToJob);
    await tx.execute(sql`set local role service_role`);
    await auth(f.admin, ["moderation"], () =>
      expect(
        createAdminConcierge(undefined, tx).change(f.admin, {
          id: f.request.id,
          operation: "assign",
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
    await auth(f.admin, ["moderation"], () =>
      expect(
        createAdminConcierge(undefined, tx).candidates(f.admin, {}),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
    await auth(f.admin, ["support"], async () => {
      const service = createAdminConcierge(undefined, tx);
      await service.change(f.admin, {
        id: f.request.id,
        operation: "replace",
        items: f.candidates.map((freelancerId) => ({
          freelancerId,
          note: "Relevant published profile.",
        })),
      });
      await tx
        .update(jobs)
        .set({ status: "open", publishedAt: new Date() })
        .where(eq(jobs.id, f.job.id));
      await expect(
        createAdminConcierge(undefined, failingAdminAudit(tx)).change(f.admin, {
          id: f.request.id,
          operation: "send",
        }),
      ).rejects.toBe(auditFailure);
      expect(
        (
          await tx
            .select()
            .from(conciergeRequests)
            .where(eq(conciergeRequests.id, f.request.id))
        )[0]!.status,
      ).toBe("shortlisting");
      expect(
        await tx
          .select()
          .from(jobInvites)
          .where(eq(jobInvites.jobId, f.job.id)),
      ).toHaveLength(0);
      expect(
        await tx
          .select()
          .from(notifications)
          .where(eq(notifications.userId, f.client)),
      ).toHaveLength(0);
      expect(
        await tx
          .select()
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.targetId, f.request.id),
              eq(auditLogs.action, "concierge.send"),
            ),
          ),
      ).toHaveLength(0);
    });
    await tx
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, f.admin));
    await auth(f.admin, ["support"], () =>
      expect(
        createAdminConcierge(undefined, tx).change(f.admin, {
          id: f.request.id,
          operation: "close",
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" }),
    );
  }));

it("keeps automatically published jobs in moderation until reviewed, with matching counts and actions", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await tx.execute(sql`set local role service_role`);
    await auth(f.admin, ["moderation"], async () => {
      const service = createAdminModeration(undefined, tx);
      const initial = await adminQueueCounts(f.admin, "moderation", tx);
      expect((await service.job(f.admin, f.job.id)).actionsAvailable).toBe(
        true,
      );
      await tx
        .update(jobs)
        .set({ status: "open", moderation: { review_required: true } })
        .where(eq(jobs.id, f.job.id));
      expect(
        (await createAdminQueues(tx).list(f.admin, "jobs", {})).some(
          (row) => row.id === f.job.id,
        ),
      ).toBe(true);
      expect((await service.job(f.admin, f.job.id)).actionsAvailable).toBe(
        true,
      );
      expect(
        (await adminQueueCounts(f.admin, "moderation", tx)).moderation,
      ).toBe(initial.moderation);
      await service.change(f.admin, decision(f.job.id, "keep"));
      expect(
        (await createAdminQueues(tx).list(f.admin, "jobs", {})).some(
          (row) => row.id === f.job.id,
        ),
      ).toBe(false);
      expect((await service.job(f.admin, f.job.id)).actionsAvailable).toBe(
        false,
      );
      expect(
        (await adminQueueCounts(f.admin, "moderation", tx)).moderation,
      ).toBe(initial.moderation! - 1);
      await tx
        .update(jobs)
        .set({ status: "closed", moderation: { review_required: true } })
        .where(eq(jobs.id, f.job.id));
      expect((await service.job(f.admin, f.job.id)).actionsAvailable).toBe(
        false,
      );
      expect(
        (await createAdminQueues(tx).list(f.admin, "jobs", {})).some(
          (row) => row.id === f.job.id,
        ),
      ).toBe(false);
    });
  }));

it("finds an eligible concierge candidate by display name and treats wildcard characters literally", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const name = `Ama_%${randomUUID()}`;
    await tx
      .update(users)
      .set({ displayName: name })
      .where(eq(users.id, f.candidates[0]!));
    await tx
      .update(users)
      .set({ displayName: name.replace("_%", "ZX") })
      .where(eq(users.id, f.candidates[1]!));
    await tx.execute(sql`set local role service_role`);
    await auth(f.admin, ["support"], async () => {
      const service = createAdminConcierge(undefined, tx);
      expect(
        (await service.candidates(f.admin, name)).map((r) => r.id),
      ).toEqual([f.candidates[0]]);
      expect(
        await service.candidates(f.admin, { q: name, region: "ashanti" }),
      ).toEqual([]);
      expect(await service.candidates(f.admin, { q: "Ama%_nomatch" })).toEqual(
        [],
      );
    });
  }));

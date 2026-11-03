import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  contracts,
  freelancerProfiles,
  payouts,
  safetyEvents,
  auditLogs,
  notifications,
  type Transaction,
} from "@gigwura/db";
import { paymentFixture, rolledBack } from "../securepay/fixtures";
import { withAuthContext } from "../auth/context";
import { createAdminUserSuspension } from "./user-suspension";
import { createAdminContractReviews } from "./contract-reviews";
const url = process.env.DATABASE_URL!;
if (
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local admin tests only");
const { db, close } = createDatabase(url);
afterAll(close);
function asAdmin<T>(id: string, scope: string, run: () => Promise<T>) {
  return withAuthContext(
    {
      userId: id,
      sessionId: randomUUID(),
      amr: [],
      appMetadata: { role: "admin", admin_scopes: [scope] },
      emailVerified: true,
      phoneVerified: false,
    },
    run,
  );
}
const reason =
  "Reviewed the account evidence and confirmed the appropriate access change.";
const auditFailure = new Error("Injected admin audit failure");
function failingAudit(tx: Transaction): Transaction {
  return new Proxy(tx, {
    get(target, key) {
      if (key === "transaction")
        return (run: (nested: Transaction) => Promise<unknown>) =>
          target.transaction((nested) => run(failingAudit(nested)));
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
async function fixture(tx: Transaction) {
  const f = await paymentFixture(tx);
  await tx
    .update(contracts)
    .set({ state: "active" })
    .where(eq(contracts.id, f.contract.id));
  await tx
    .update(freelancerProfiles)
    .set({ applicationStatus: "approved", published: true })
    .where(eq(freelancerProfiles.userId, f.freelancerId));
  const [payout] = await tx
    .insert(payouts)
    .values({
      userId: f.freelancerId,
      payoutMethodId: f.method.id,
      recipientCode: "RCP_fixture",
      reference: `gw-po-${randomUUID()}`,
      trigger: "auto",
      status: "queued",
      amountPesewas: 150000,
    })
    .returning();
  await tx.execute(sql`set local role service_role`);
  return { ...f, payout: payout! };
}
it("suspends and restores through canonical services, retains payout holds and audits each reason", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      act = createAdminUserSuspension(tx);
    await asAdmin(f.otherId, "super", () =>
      act(f.otherId, {
        userId: f.freelancerId,
        operation: "suspend",
        reasonCode: "scam",
        reason,
        confirmed: true,
      }),
    );
    expect(
      (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]!
        .status,
    ).toBe("suspended");
    expect(
      (
        await tx
          .select()
          .from(freelancerProfiles)
          .where(eq(freelancerProfiles.userId, f.freelancerId))
      )[0]!.published,
    ).toBe(false);
    expect(
      (await tx.select().from(payouts).where(eq(payouts.id, f.payout.id)))[0]!
        .status,
    ).toBe("on_hold");
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]!.state,
    ).toBe("active");
    expect(
      await tx
        .select()
        .from(notifications)
        .where(eq(notifications.userId, f.freelancerId)),
    ).toHaveLength(1);
    await asAdmin(f.otherId, "super", () =>
      act(f.otherId, {
        userId: f.freelancerId,
        operation: "restore",
        reason,
        confirmed: true,
      }),
    );
    expect(
      (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]!
        .status,
    ).toBe("active");
    expect(
      (
        await tx
          .select()
          .from(freelancerProfiles)
          .where(eq(freelancerProfiles.userId, f.freelancerId))
      )[0]!.published,
    ).toBe(true);
    expect(
      (await tx.select().from(payouts).where(eq(payouts.id, f.payout.id)))[0]!
        .status,
    ).toBe("on_hold");
    const audits = await tx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetId, f.freelancerId));
    expect(
      audits
        .filter((row) => row.action.startsWith("admin.user."))
        .map((row) => row.reason),
    ).toEqual([reason, reason]);
  }));
it("denies missing confirmation, lower scope, self-target and inactive actors; audit failure rolls back domain state and notifications", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx),
      body = {
        userId: f.freelancerId,
        operation: "suspend",
        reasonCode: "scam",
        reason,
        confirmed: true,
      };
    for (const scope of ["support", "moderation", "finance"])
      await expect(
        asAdmin(f.otherId, scope, () =>
          createAdminUserSuspension(tx)(f.otherId, body),
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      asAdmin(f.otherId, "super", () =>
        createAdminUserSuspension(tx)(f.otherId, { ...body, confirmed: false }),
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(
      asAdmin(f.otherId, "super", () =>
        createAdminUserSuspension(tx)(f.otherId, {
          ...body,
          userId: f.otherId,
        }),
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      asAdmin(f.otherId, "super", () =>
        createAdminUserSuspension(failingAudit(tx))(f.otherId, body),
      ),
    ).rejects.toBe(auditFailure);
    expect(
      (await tx.select().from(users).where(eq(users.id, f.freelancerId)))[0]!
        .status,
    ).toBe("active");
    expect(
      (await tx.select().from(payouts).where(eq(payouts.id, f.payout.id)))[0]!
        .status,
    ).toBe("queued");
    expect(
      await tx
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.targetId, f.freelancerId)),
    ).toHaveLength(0);
    expect(
      await tx
        .select()
        .from(notifications)
        .where(eq(notifications.userId, f.freelancerId)),
    ).toHaveLength(0);
    expect(
      await tx
        .select()
        .from(safetyEvents)
        .where(eq(safetyEvents.userId, f.freelancerId)),
    ).toHaveLength(0);
    await tx
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, f.otherId));
    await expect(
      asAdmin(f.otherId, "super", () =>
        createAdminUserSuspension(tx)(f.otherId, body),
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));
it("surfaces real suspension events and completes their review once without changing the contract or deleting evidence", () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    await asAdmin(f.otherId, "super", () =>
      createAdminUserSuspension(tx)(f.otherId, {
        userId: f.freelancerId,
        operation: "suspend",
        reasonCode: "scam",
        reason,
        confirmed: true,
      }),
    );
    const [event] = await tx
      .select()
      .from(safetyEvents)
      .where(
        and(
          eq(safetyEvents.userId, f.freelancerId),
          sql`${safetyEvents.detail}->>'reason'='account_suspended_contract_review'`,
        ),
      );
    const queue = createAdminContractReviews(tx);
    const rows = await asAdmin(f.otherId, "support", () =>
      queue.list(f.otherId, {}),
    );
    expect(rows.find((row) => row.id === event!.id)).toMatchObject({
      contractId: f.contract.id,
      userId: f.freelancerId,
      userStatus: "suspended",
    });
    const body = { id: event!.id, reason, confirmed: true };
    await expect(
      asAdmin(f.otherId, "finance", () => queue.complete(f.otherId, body)),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      asAdmin(f.otherId, "moderation", () => queue.list(f.otherId, {})),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      asAdmin(f.otherId, "support", () =>
        createAdminContractReviews(failingAudit(tx)).complete(f.otherId, body),
      ),
    ).rejects.toBe(auditFailure);
    expect(
      (
        await asAdmin(f.otherId, "support", () => queue.list(f.otherId, {}))
      ).some((row) => row.id === event!.id),
    ).toBe(true);
    await asAdmin(f.otherId, "support", () => queue.complete(f.otherId, body));
    expect(
      (
        await asAdmin(f.otherId, "support", () => queue.list(f.otherId, {}))
      ).some((row) => row.id === event!.id),
    ).toBe(false);
    expect(
      await tx
        .select()
        .from(safetyEvents)
        .where(eq(safetyEvents.id, event!.id)),
    ).toHaveLength(1);
    expect(
      (
        await tx.select().from(contracts).where(eq(contracts.id, f.contract.id))
      )[0]!.state,
    ).toBe("active");
    await expect(
      asAdmin(f.otherId, "support", () => queue.complete(f.otherId, body)),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    const [unrelated] = await tx
      .insert(safetyEvents)
      .values({
        type: "suspicious_login",
        userId: f.freelancerId,
        refs: { contractId: f.contract.id },
        detail: { reason: "unrelated" },
      })
      .returning();
    await expect(
      asAdmin(f.otherId, "support", () =>
        queue.complete(f.otherId, { ...body, id: unrelated!.id }),
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));

import { randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  payouts,
  payments,
  milestones,
  clearingItems,
  auditLogs,
  scheduledTasks,
  disputes,
  conversations,
  messages,
  users,
} from "@gigwura/db";
import {
  paymentFixture,
  rolledBack,
  providerFixture,
  chargeFor,
} from "../securepay/fixtures";
import { startFundingInTx, applyVerifiedCharge } from "../securepay/funding";
import { releaseMilestone, clearFunds } from "../securepay/release";
import {
  createPayoutsInTx,
  preparePayout,
  retryPayoutInTx,
  applyTransferResultInTx,
} from "../payouts/service";
import {
  configurePaymentDependencies,
  paymentDependencies,
} from "../payouts/dependencies";
import { requireAdminScope } from "../auth/admin";
import { withAuthContext } from "../auth/context";
import { clock } from "../clock";
import { createAdminPayments } from "./payments";
import { adminStatistics, paymentHealth } from "./stats";
import { createAdminContracts } from "./contracts";
import { createAdminTrust } from "./trust";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local tests only");
const { db, close } = createDatabase(url);
afterAll(close);
function asAdmin<T>(id: string, run: () => Promise<T>, scope = "super") {
  return withAuthContext(
    {
      userId: id,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: false,
      appMetadata: { role: "admin", admin_scopes: [scope] },
    },
    run,
  );
}
it("private views deny anonymous/authenticated access and expose aggregates to authorized admin services", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    for (const role of ["anon", "authenticated"]) {
      await expect(
        tx.transaction(async (nested) => {
          await nested.execute(sql.raw(`set local role ${role}`));
          await nested.execute(sql`select * from private.admin_stats_counts`);
        }),
      ).rejects.toThrow();
    }
    await tx.execute(sql`set local role service_role`);
    await asAdmin(f.otherId, async () => {
      expect(
        (await adminStatistics(f.otherId, "super", tx)).counts.length,
      ).toBeGreaterThan(0);
      const started = performance.now();
      expect(
        (await paymentHealth(f.otherId, tx)).metrics.length,
      ).toBeGreaterThan(0);
      expect(performance.now() - started).toBeLessThan(2000);
    });
    await asAdmin(
      f.otherId,
      () =>
        expect(paymentHealth(f.otherId, tx)).rejects.toMatchObject({
          code: "FORBIDDEN",
        }),
      "support",
    );
  }));
it("checks authoritative money amount before release and commits queue task with audit", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      [payout] = await tx
        .insert(payouts)
        .values({
          userId: f.freelancerId,
          payoutMethodId: f.method.id,
          recipientCode: "RCP_fixture",
          reference: `gw-po-${randomUUID()}`,
          trigger: "auto",
          amountPesewas: 150001,
          status: "on_hold",
        })
        .returning();
    const original = paymentDependencies();
    configurePaymentDependencies({
      ...original,
      requireAdminScope: (id, _scope, actionTx) =>
        requireAdminScope(id, "finance", actionTx),
    });
    try {
      await tx.execute(sql`set local role service_role`);
      await asAdmin(
        f.otherId,
        async () => {
          const input = {
            id: payout!.id,
            operation: "release",
            reason: "Reviewed account hold",
            confirmation: "1500.00",
          };
          await expect(
            createAdminPayments(tx).change(f.otherId, input),
          ).rejects.toMatchObject({ code: "VALIDATION" });
          expect(
            (
              await tx.select().from(payouts).where(eq(payouts.id, payout!.id))
            )[0]!.status,
          ).toBe("on_hold");
          const failure = new Error("Audit boundary rollback");
          await expect(
            tx.transaction(async (nested) => {
              await createAdminPayments(nested).change(f.otherId, {
                ...input,
                confirmation: "1500.01",
              });
              throw failure;
            }),
          ).rejects.toBe(failure);
          expect(
            (
              await tx.select().from(payouts).where(eq(payouts.id, payout!.id))
            )[0]!.status,
          ).toBe("on_hold");
          await createAdminPayments(tx).change(f.otherId, {
            ...input,
            confirmation: "1500.01",
          });
          expect(
            (
              await tx.select().from(payouts).where(eq(payouts.id, payout!.id))
            )[0]!.status,
          ).toBe("queued");
          expect(
            await tx
              .select()
              .from(scheduledTasks)
              .where(eq(scheduledTasks.refId, payout!.id)),
          ).toHaveLength(1);
          expect(
            await tx
              .select()
              .from(auditLogs)
              .where(eq(auditLogs.targetId, payout!.id)),
          ).toHaveLength(1);
        },
        "finance",
      );
    } finally {
      configurePaymentDependencies(original);
    }
  }));
it("audits suspended payout review without requiring a queued payout and rolls back permission with audit", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    await tx
      .update(users)
      .set({
        status: "suspended",
        suspension: { reason_code: "off_platform_payment" },
      })
      .where(eq(users.id, f.freelancerId));
    const original = paymentDependencies();
    configurePaymentDependencies({
      ...original,
      requireAdminScope: (id, _scope, actionTx) =>
        requireAdminScope(id, "finance", actionTx),
    });
    try {
      await asAdmin(
        f.otherId,
        async () => {
          expect(
            (await createAdminPayments(tx).holds(f.otherId)).some(
              (row) => row.id === f.freelancerId && row.count === 0,
            ),
          ).toBe(true);
          const input = {
            id: f.freelancerId,
            operation: "releaseUser",
            reason: "Earned funds reviewed for withdrawal",
            confirmation: "",
          };
          const failure = new Error("Review rollback");
          await expect(
            tx.transaction(async (nested) => {
              await createAdminPayments(nested).change(f.otherId, input);
              throw failure;
            }),
          ).rejects.toBe(failure);
          expect(
            (
              await tx.select().from(users).where(eq(users.id, f.freelancerId))
            )[0]?.suspension,
          ).not.toHaveProperty("payouts_released");
          expect(
            await tx
              .select()
              .from(auditLogs)
              .where(eq(auditLogs.targetId, f.freelancerId)),
          ).toHaveLength(0);
          await createAdminPayments(tx).change(f.otherId, input);
          expect(
            (
              await tx.select().from(users).where(eq(users.id, f.freelancerId))
            )[0],
          ).toMatchObject({
            status: "suspended",
            suspension: { payouts_released: true },
          });
          expect(
            await tx
              .select()
              .from(auditLogs)
              .where(eq(auditLogs.targetId, f.freelancerId)),
          ).toHaveLength(1);
        },
        "finance",
      );
    } finally {
      configurePaymentDependencies(original);
    }
  }));
it("finds immutable payout references through failure, retry and reversal while accounting excludes undone allocations", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx),
      init = await startFundingInTx(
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
    await tx
      .update(milestones)
      .set({ state: "submitted" })
      .where(eq(milestones.id, f.milestone.id));
    const released = await releaseMilestone(tx, f.milestone.id, "client"),
      [lot] = await tx
        .select()
        .from(clearingItems)
        .where(eq(clearingItems.id, released.clearingItemId));
    const time = vi
      .spyOn(clock, "now")
      .mockReturnValue(new Date(lot!.availableAt.getTime() + 1000));
    try {
      await clearFunds(tx, lot!.id);
    } finally {
      time.mockRestore();
    }
    const [id] = await createPayoutsInTx(tx, f.freelancerId, "auto");
    await preparePayout(tx, id!, providerFixture());
    const [payout] = await tx.select().from(payouts).where(eq(payouts.id, id!));
    const search = (reference: string) =>
      asAdmin(
        f.otherId,
        () => createAdminContracts(tx).search(f.otherId, { query: reference }),
        "support",
      );
    expect((await search(payout!.reference)).map((row) => row.id)).toEqual([
      f.contract.id,
    ]);
    await applyTransferResultInTx(tx, payout!.reference, "failed");
    expect((await search(payout!.reference)).map((row) => row.id)).toEqual([
      f.contract.id,
    ]);
    expect(
      await tx.execute(
        sql`select * from private.admin_stats_payout_allocations where payout_id=${id!}::uuid`,
      ),
    ).toHaveLength(0);
    await retryPayoutInTx(tx, id!);
    await preparePayout(tx, id!, providerFixture());
    const [retry] = await tx.select().from(payouts).where(eq(payouts.id, id!));
    expect(retry!.reference).not.toBe(payout!.reference);
    expect((await search(payout!.reference)).map((row) => row.id)).toEqual([
      f.contract.id,
    ]);
    expect((await search(retry!.reference)).map((row) => row.id)).toEqual([
      f.contract.id,
    ]);
    await applyTransferResultInTx(tx, retry!.reference, "success");
    const rows = await tx.execute<{
      contract_id: string;
      payout_status: string;
    }>(
      sql`select * from private.admin_stats_payout_allocations where payout_id=${id!}::uuid`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.contract_id).toBe(f.contract.id);
    expect(rows[0]!.payout_status).toBe("success");
    await asAdmin(f.otherId, async () => {
      expect(
        (
          await createAdminContracts(tx).search(f.otherId, {
            query: payout!.reference,
          })
        ).map((row) => row.id),
      ).toContain(f.contract.id);
      await createAdminContracts(tx).detail(f.otherId, { id: f.contract.id });
      expect(
        await tx
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.action, "viewed_conversation")),
      ).toHaveLength(1);
    });
    await applyTransferResultInTx(tx, retry!.reference, "reversed");
    expect((await search(payout!.reference)).map((row) => row.id)).toEqual([
      f.contract.id,
    ]);
    expect((await search(retry!.reference)).map((row) => row.id)).toEqual([
      f.contract.id,
    ]);
    expect(
      await tx.execute(
        sql`select * from private.admin_stats_payout_allocations where payout_id=${id!}::uuid`,
      ),
    ).toHaveLength(0);
  }));

it("paginates dispute conversation reads without gaps and audits each page", () =>
  rolledBack(db, async (tx) => {
    const f = await paymentFixture(tx);
    const [dispute] = await tx
      .insert(disputes)
      .values({
        contractId: f.contract.id,
        milestoneId: f.milestone.id,
        openedBy: f.clientId,
        againstId: f.freelancerId,
        reasonCode: "work_not_as_described",
        statement: "The delivered work differs from the agreed scope.",
        amountPesewas: f.milestone.amountPesewas,
        targetDecisionAt: new Date(Date.now() + 86400000),
      })
      .returning();
    const [userA, userB] = [f.clientId, f.freelancerId].sort();
    const [conversation] = await tx
      .insert(conversations)
      .values({
        kind: "contract",
        contractId: f.contract.id,
        userA: userA!,
        userB: userB!,
      })
      .returning();
    await tx.insert(messages).values(
      Array.from({ length: 101 }, (_, index) => ({
        conversationId: conversation!.id,
        senderId: f.clientId,
        body: `Message ${index}`,
        createdAt: new Date(1700000000000 + index * 1000),
      })),
    );
    await tx.execute(sql`set local role service_role`);
    await asAdmin(f.otherId, async () => {
      const service = createAdminTrust(undefined, tx);
      const first = await service.dispute(f.otherId, dispute!.id, 1);
      const second = await service.dispute(f.otherId, dispute!.id, 2);
      expect(first.messages).toHaveLength(100);
      expect(first.hasMoreMessages).toBe(true);
      expect(second.messages).toHaveLength(1);
      expect(second.hasMoreMessages).toBe(false);
      expect(
        new Set([...first.messages, ...second.messages].map((row) => row.id))
          .size,
      ).toBe(101);
      expect(
        await tx
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.targetId, dispute!.id)),
      ).toHaveLength(2);
    });
  }));

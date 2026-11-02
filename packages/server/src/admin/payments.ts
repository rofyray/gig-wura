import "server-only";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  payouts,
  payoutMethods,
  users,
  ledgerAccounts,
  refunds,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { toPesewas } from "@gigwura/shared/money";
import {
  retryPayoutForAdmin,
  releaseHeldPayoutInTx,
  releaseUserPayouts,
} from "../payouts/index";
import { canReceivePayouts } from "../payouts/eligibility";
import { reconcilePayments } from "../securepay/reconcile";
import { adminAction } from "./action";
import { requireAdmin } from "./context";
const moneyInput = z.strictObject({
  id: z.uuid(),
  operation: z.enum(["release", "retry", "releaseUser"]),
  reason: z.string().trim().min(10).max(1000),
  confirmation: z.string().max(40).default(""),
});
export function assertMoneyConfirmation(amount: number, typed: string) {
  if (amount <= 100000) return;
  try {
    if (toPesewas(typed) === amount) return;
  } catch {
    /* Validation below. */
  }
  throw new DomainError("VALIDATION");
}
export function createAdminPayments(
  db: Database | Transaction = getDatabase(),
) {
  return {
    async payout(adminId: string, id: string) {
      await requireAdmin("finance", adminId, db);
      z.uuid().parse(id);
      const [row] = await db
        .select({
          id: payouts.id,
          userId: payouts.userId,
          displayName: users.displayName,
          status: payouts.status,
          amountPesewas: payouts.amountPesewas,
          reference: payouts.reference,
          attempt: payouts.attempt,
          maskedAccount: payoutMethods.accountNumberMasked,
          methodType: payoutMethods.type,
          bankCode: payoutMethods.bankCode,
        })
        .from(payouts)
        .innerJoin(users, eq(users.id, payouts.userId))
        .innerJoin(payoutMethods, eq(payoutMethods.id, payouts.payoutMethodId))
        .where(eq(payouts.id, id));
      if (!row) throw new DomainError("FORBIDDEN");
      return row;
    },
    async refund(adminId: string, id: string) {
      await requireAdmin("finance", adminId, db);
      z.uuid().parse(id);
      const [row] = await db
        .select({
          id: refunds.id,
          paymentId: refunds.paymentId,
          milestoneId: refunds.milestoneId,
          status: refunds.status,
          amountPesewas: refunds.amountPesewas,
        })
        .from(refunds)
        .where(eq(refunds.id, id));
      if (!row) throw new DomainError("FORBIDDEN");
      return row;
    },
    async holds(adminId: string) {
      await requireAdmin("finance", adminId, db);
      return db
        .select({
          id: users.id,
          displayName: users.displayName,
          count: sql<number>`count(${payouts.id})::int`,
          amount: sql<number>`greatest(coalesce(sum(${payouts.amountPesewas}),0),coalesce(${ledgerAccounts.balancePesewas},0))::bigint`,
        })
        .from(users)
        .leftJoin(
          payouts,
          and(eq(users.id, payouts.userId), eq(payouts.status, "on_hold")),
        )
        .leftJoin(
          ledgerAccounts,
          sql`${ledgerAccounts.id}='wallet:'||${users.id}::text||':available'`,
        )
        .where(
          sql`${users.status}<>'deleted' and (${payouts.id} is not null or (${users.status}='suspended' and coalesce(${users.suspension}->>'payouts_released','false')<>'true'))`,
        )
        .groupBy(users.id, users.displayName, ledgerAccounts.balancePesewas)
        .orderBy(users.displayName)
        .limit(100);
    },
    change: adminAction(
      "finance",
      moneyInput,
      async (input, { adminId, tx }) => {
        let ownerId = input.id;
        if (input.operation !== "releaseUser") {
          const [target] = await tx
            .select({ userId: payouts.userId })
            .from(payouts)
            .where(eq(payouts.id, input.id));
          if (!target) throw new DomainError("FORBIDDEN");
          ownerId = target.userId;
        }
        // Match the domain's lock order: owner, then payout. Confirm the locked sum before mutation.
        const [owner] = await tx
          .select({ status: users.status, suspension: users.suspension })
          .from(users)
          .where(eq(users.id, ownerId))
          .for("update");
        if (
          !owner ||
          owner.status === "deleted" ||
          (input.operation !== "releaseUser" && !canReceivePayouts(owner))
        )
          throw new DomainError("FORBIDDEN");
        const locked = await tx
          .select({
            id: payouts.id,
            amount: payouts.amountPesewas,
            status: payouts.status,
          })
          .from(payouts)
          .where(
            input.operation === "releaseUser"
              ? and(eq(payouts.userId, ownerId), eq(payouts.status, "on_hold"))
              : eq(payouts.id, input.id),
          )
          .orderBy(payouts.id)
          .for("update");
        if (!locked.length && input.operation !== "releaseUser")
          throw new DomainError("ILLEGAL_TRANSITION");
        const [wallet] =
          input.operation === "releaseUser"
            ? await tx
                .select({ amount: ledgerAccounts.balancePesewas })
                .from(ledgerAccounts)
                .where(eq(ledgerAccounts.id, `wallet:${ownerId}:available`))
            : [];
        const amount = Math.max(
          wallet?.amount ?? 0,
          locked.reduce((total, row) => total + row.amount, 0),
        );
        assertMoneyConfirmation(amount, input.confirmation);
        let result;
        if (input.operation === "releaseUser") {
          await releaseUserPayouts(tx, ownerId, adminId);
          result = { id: ownerId, amountPesewas: amount, status: "queued" };
        } else {
          if (
            input.operation === "retry" &&
            !["failed", "reversed"].includes(locked[0]!.status)
          )
            throw new DomainError("ILLEGAL_TRANSITION");
          if (input.operation === "release" && locked[0]!.status !== "on_hold")
            throw new DomainError("ILLEGAL_TRANSITION");
          result = await (input.operation === "release"
            ? releaseHeldPayoutInTx(tx, input.id, adminId)
            : retryPayoutForAdmin(tx, input.id, adminId));
        }
        return {
          result,
          audit: {
            action: `admin.payout.${input.operation}`,
            target: {
              table: input.operation === "releaseUser" ? "users" : "payouts",
              id: input.id,
            },
            before: { payouts: locked, suspension: owner.suspension },
            after: { status: result.status, amountPesewas: amount },
          },
        };
      },
      { db, requireReason: true },
    ),
    // Provider reads only; no money is moved by a dry run. The snapshot is audited after it completes.
    async reconcile(adminId: string) {
      await requireAdmin("finance", adminId, db);
      const result = await reconcilePayments({ dryRun: true, db });
      return adminAction(
        "finance",
        z.object({}),
        () =>
          Promise.resolve({
            result,
            audit: {
              action: "admin.payments.reconcile.dry_run",
              target: {
                table: "platform_config",
                id: "00000000-0000-0000-0000-000000000001",
              },
              after: {
                transactions: result.transactions,
                transfers: result.transfers,
                mismatchCount: result.mismatches.length,
                balanceDelta: result.balanceDelta,
              },
            },
          }),
        { db },
      )(adminId, {});
    },
  };
}

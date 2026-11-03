import "server-only";
import { z } from "zod";
import { eq, and } from "drizzle-orm";
import {
  getDatabase,
  refunds,
  payments,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { configuredPaystack, type PaystackClient } from "../paystack/client";
import {
  prepareRefundRetryInTx,
  submitRefundRetry,
} from "../securepay/refunds";
import { adminAction } from "./action";
import { requireAdmin } from "./context";
import { assertMoneyConfirmation } from "./payments";
const retrySchema = z.strictObject({
  id: z.uuid(),
  reason: z.string().trim().min(10).max(1000),
  confirmation: z.string().max(40).default(""),
  details: z
    .strictObject({
      accountNumber: z.string().regex(/^\d{6,20}$/),
      bankId: z.string().regex(/^\d+$/),
    })
    .optional(),
});
export function createAdminRefunds(
  db: Database | Transaction = getDatabase(),
  provider: PaystackClient = configuredPaystack(),
) {
  const prepare = adminAction(
    "finance",
    retrySchema,
    async (input, { tx, adminId }) => {
      const [r] = await tx
        .select()
        .from(refunds)
        .where(eq(refunds.id, input.id));
      if (!r) throw new DomainError("FORBIDDEN");
      assertMoneyConfirmation(r.amountPesewas, input.confirmation);
      if (
        r.status === "needs_attention" &&
        r.paystackRefundId &&
        !input.details
      )
        throw new DomainError("VALIDATION");
      const result = await prepareRefundRetryInTx(tx, adminId, input.id);
      return {
        result,
        audit: {
          action: "admin.refund.retry",
          target: { table: "refunds", id: input.id },
          before: { status: r.status },
          after: { refundId: result.id, operation: result.operation },
        },
      };
    },
    { db, requireReason: true },
  );
  return {
    async details(adminId: string, id: string) {
      await requireAdmin("finance", adminId, db);
      const [row] = await db
        .select({
          id: refunds.id,
          status: refunds.status,
          amountPesewas: refunds.amountPesewas,
          providerId: refunds.paystackRefundId,
          reference: payments.reference,
          contractId: payments.contractId,
        })
        .from(refunds)
        .innerJoin(payments, eq(payments.id, refunds.paymentId))
        .where(eq(refunds.id, z.uuid().parse(id)));
      if (!row) throw new DomainError("FORBIDDEN");
      const [replacement] = await db
        .select({ id: refunds.id })
        .from(refunds)
        .where(and(eq(refunds.reason, `admin_retry:${row.id}`)))
        .limit(1);
      let banks: { id: string; name: string }[] = [];
      if (row.status === "needs_attention" && row.providerId) {
        try {
          banks = (await provider.listBanks()).flatMap((bank) =>
            bank.active && bank.id ? [{ id: bank.id, name: bank.name }] : [],
          );
        } catch {
          /* Keep the queue readable while the provider's bank directory is unavailable. */
        }
      }
      return { ...row, replacementId: replacement?.id ?? null, banks };
    },
    async retry(adminId: string, raw: unknown) {
      await requireAdmin("finance", adminId, db);
      const parsed = retrySchema.safeParse(raw);
      if (!parsed.success) throw new DomainError("VALIDATION");
      if (parsed.data.details) {
        const banks = await provider.listBanks();
        if (
          !banks.some(
            (bank) => bank.active && bank.id === parsed.data.details!.bankId,
          )
        )
          throw new DomainError("VALIDATION");
      }
      const plan = await prepare(adminId, parsed.data);
      await submitRefundRetry(plan, parsed.data.details, provider, db);
      const [row] = await db
        .select({ id: refunds.id, status: refunds.status })
        .from(refunds)
        .where(eq(refunds.id, plan.id));
      return row!;
    },
  };
}

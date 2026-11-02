import "server-only";
import { and, eq, sql } from "drizzle-orm";
import {
  receipts,
  payments,
  payouts,
  refunds,
  contracts,
  users,
  ledgerTransactions,
  type Transaction,
} from "@gigwura/db";
import type { ReceiptKind } from "@gigwura/shared/enums";
import { DomainError } from "@gigwura/shared/errors";
import { allocationSchema } from "../payouts/allocation";
type Line = { labelKey: string; amountPesewas: number };
/** Source rows are locked before checking uniqueness; rollback may leave sequence gaps. */
export async function issueReceipt(
  tx: Transaction,
  kind: ReceiptKind,
  refId: string,
) {
  let userId: string,
    totalPesewas: number,
    contractId: string | null = null,
    counterpartyName = "GigWura";
  let clientEntityType: typeof contracts.$inferSelect.clientEntityType | null =
    null;
  let lines: Line[];
  const sourceColumn =
    kind === "payment"
      ? receipts.paymentId
      : kind === "payout"
        ? receipts.payoutId
        : receipts.refundId;
  if (kind === "payout") {
    const [p] = await tx
      .select()
      .from(payouts)
      .where(eq(payouts.id, refId))
      .for("update");
    if (!p || p.status !== "success")
      throw new DomainError("ILLEGAL_TRANSITION");
    userId = p.userId;
    totalPesewas = p.amountPesewas;
    const [entry] = await tx
      .select()
      .from(ledgerTransactions)
      .where(
        eq(
          ledgerTransactions.idempotencyKey,
          `payout_init:${p.id}:${p.attempt}`,
        ),
      );
    const raw = (entry?.refs as Record<string, unknown> | undefined)
      ?.allocations;
    if (typeof raw !== "string") throw new Error("Receipt allocation missing");
    const allocations = allocationSchema.parse(JSON.parse(raw));
    const gross = allocations.reduce((sum, item) => sum + item.grossPesewas, 0);
    const fee = allocations.reduce((sum, item) => sum + item.feePesewas, 0);
    lines = [
      { labelKey: "receipt.line.gross", amountPesewas: gross },
      { labelKey: "receipt.line.platformFee", amountPesewas: -fee },
      { labelKey: "receipt.line.net", amountPesewas: p.amountPesewas },
    ];
  } else {
    let paymentId = refId;
    let refundAmount: number | undefined;
    if (kind === "refund") {
      const [r] = await tx
        .select()
        .from(refunds)
        .where(eq(refunds.id, refId))
        .for("update");
      if (!r || r.status !== "processed")
        throw new DomainError("ILLEGAL_TRANSITION");
      paymentId = r.paymentId;
      refundAmount = r.amountPesewas;
    }
    const [p] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .for("update");
    if (!p || p.status !== "success")
      throw new DomainError("ILLEGAL_TRANSITION");
    const [c] = await tx
      .select()
      .from(contracts)
      .where(eq(contracts.id, p.contractId));
    if (!c) throw new DomainError("FORBIDDEN");
    const [other] = await tx
      .select({ name: users.displayName })
      .from(users)
      .where(eq(users.id, c.freelancerId));
    counterpartyName = other?.name ?? "";
    userId = p.clientId;
    contractId = c.id;
    clientEntityType = c.clientEntityType;
    totalPesewas = refundAmount ?? p.totalPesewas;
    lines =
      kind === "refund"
        ? [{ labelKey: "receipt.line.refund", amountPesewas: totalPesewas }]
        : [
            {
              labelKey: "receipt.line.milestone",
              amountPesewas: p.amountPesewas,
            },
            {
              labelKey: "receipt.line.processing",
              amountPesewas: p.processingFeePesewas,
            },
          ];
  }
  const [existing] = await tx
    .select()
    .from(receipts)
    .where(and(eq(receipts.kind, kind), eq(sourceColumn, refId)));
  if (existing) return existing;
  const rows = await tx.execute<{ n: string }>(
    sql`select nextval('public.receipt_seq')::text as n`,
  );
  const number = `GW-${new Date().getUTCFullYear()}-${String(rows[0]?.n).padStart(6, "0")}`;
  const [receipt] = await tx
    .insert(receipts)
    .values({
      kind,
      userId,
      totalPesewas,
      number,
      lines,
      counterpartyName,
      contractId,
      clientEntityType,
      ...(kind === "payment"
        ? { paymentId: refId }
        : kind === "payout"
          ? { payoutId: refId }
          : { refundId: refId }),
    })
    .returning();
  return receipt!;
}

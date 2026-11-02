import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { and, ne, eq, sql } from "drizzle-orm";
import {
  getDatabase,
  webhookEvents,
  safetyEvents,
  refunds,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { verifyHmacHex } from "../crypto";
import { applyVerifiedCharge } from "../securepay/funding";
import {
  applyTransferResultInTx,
  validateTransferResult,
} from "../payouts/service";
import { applyRefundResultInTx } from "../securepay/refunds";
import { paymentAlert } from "../securepay/records";
import { configuredPaystack, type PaystackClient } from "./client";
const eventSchema = z.object({
  event: z.string().min(1).max(100),
  data: z.record(z.string(), z.unknown()),
});
const ids = z
  .union([z.string().min(1).max(200), z.number().int()])
  .transform(String);
export function validPaystackSignature(
  raw: Uint8Array,
  signature: string | null,
  secret = process.env.PAYSTACK_SECRET_KEY ?? "",
) {
  return Boolean(secret) && verifyHmacHex(raw, signature, secret, "sha512");
}
const ips = new Set(["52.31.139.75", "52.49.173.169", "52.214.14.220"]);
export async function processPaystackWebhook(
  request: Request,
  options: {
    db?: Database;
    provider?: PaystackClient;
    secret?: string;
    dispatch?: (
      type: string,
      data: Record<string, unknown>,
      tx: Transaction,
    ) => Promise<void>;
  } = {},
) {
  const db = options.db ?? getDatabase();
  if (Number(request.headers.get("content-length") ?? 0) > 262144)
    return new Response("too large", { status: 413 });
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.byteLength > 262144)
    return new Response("too large", { status: 413 });
  if (
    !validPaystackSignature(
      raw,
      request.headers.get("x-paystack-signature"),
      options.secret,
    )
  ) {
    await db.insert(safetyEvents).values({
      type: "webhook_signature_failed",
      detail: { provider: "paystack" },
    });
    return new Response("invalid", { status: 401 });
  }
  if (
    process.env.PAYSTACK_ENFORCE_IP === "true" &&
    !ips.has(
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "",
    )
  )
    return new Response("forbidden", { status: 403 });
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw).toString("utf8"));
  } catch {
    return new Response("invalid", { status: 400 });
  }
  const event = eventSchema.safeParse(parsed);
  if (!event.success) return new Response("invalid", { status: 400 });
  const { event: type, data } = event.data;
  const id = ids.safeParse(data.reference ?? data.transfer_code ?? data.id);
  const hash = createHash("sha256").update(raw).digest("hex");
  const key = `paystack:${type}:${id.success ? id.data : hash}:${typeof data.status === "string" ? data.status.slice(0, 64) : ""}`;
  await db
    .insert(webhookEvents)
    .values({
      provider: "paystack",
      dedupeKey: key,
      event: type,
      payloadHash: hash,
    })
    .onConflictDoNothing();
  // One transaction commits money state and the dedupe acknowledgement together.
  try {
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${key},0))`,
      );
      const [row] = await tx
        .select()
        .from(webhookEvents)
        .where(eq(webhookEvents.dedupeKey, key))
        .for("update");
      if (row?.status === "processed") return;
      if (options.dispatch) {
        await options.dispatch(type, data, tx);
      } else if (type === "charge.success") {
        const reference = ids.parse(data.reference),
          provider = options.provider ?? configuredPaystack();
        await applyVerifiedCharge(
          tx,
          reference,
          await provider.verify(reference),
        );
      } else if (
        ["transfer.success", "transfer.failed", "transfer.reversed"].includes(
          type,
        )
      ) {
        const reference = ids.parse(data.reference),
          provider = options.provider ?? configuredPaystack();
        const result = await provider.verifyTransfer(reference);
        if (
          result.reference !== reference ||
          (result.currency && result.currency !== "GHS")
        )
          throw new Error("Transfer mismatch");
        await validateTransferResult(tx, reference, result);
        if (["success", "failed", "reversed"].includes(result.status))
          await applyTransferResultInTx(
            tx,
            reference,
            result.status as "success" | "failed" | "reversed",
          );
      } else if (
        [
          "refund.processed",
          "refund.failed",
          "refund.pending",
          "refund.processing",
          "refund.needs-attention",
        ].includes(type)
      ) {
        const providerId = ids.parse(data.id);
        const [refund] = await tx
          .select({ id: refunds.id })
          .from(refunds)
          .where(eq(refunds.paystackRefundId, providerId));
        if (!refund) throw new Error("Refund association not recorded yet");
        await applyRefundResultInTx(
          tx,
          refund.id,
          type.slice(7) as
            | "processed"
            | "failed"
            | "pending"
            | "processing"
            | "needs-attention",
          providerId,
        );
      } else if (type.startsWith("charge.dispute."))
        await paymentAlert(tx, "chargeback", {
          event: type,
          providerId: id.success ? id.data : hash,
        });
      await tx
        .update(webhookEvents)
        .set({ status: "processed", processedAt: new Date() })
        .where(eq(webhookEvents.dedupeKey, key));
    });
    return new Response("ok");
  } catch {
    await db
      .update(webhookEvents)
      .set({ status: "failed" })
      .where(
        and(
          eq(webhookEvents.dedupeKey, key),
          ne(webhookEvents.status, "processed"),
        ),
      );
    return new Response("retry", { status: 500 });
  }
}

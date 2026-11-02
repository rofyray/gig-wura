import "server-only";
import { eq } from "drizzle-orm";
import { payouts, type Transaction } from "@gigwura/db";
import { configuredPaystack, PaystackError } from "../paystack/client";
import {
  applyTransferResultInTx,
  validateTransferResult,
  preparePayout,
  retryPayoutInTx,
  submitTransfer,
  createPayoutsInTx,
} from "../payouts/service";
import { paymentAlert } from "../securepay/records";
import { verifyPaymentTask } from "../securepay/funding";
import { prepareRefund } from "../securepay/refunds";
import { clearFunds } from "../securepay/release";
import { DomainError } from "@gigwura/shared/errors";
import { clock } from "../clock";
import { enqueueTask, registerTaskHandler, type TaskHandler } from "./queue";
const seq = (key: string) => Number(key.split(":").at(-1));
const verifyPayment: TaskHandler = (task, tx) =>
  verifyPaymentTask(tx, task.refId, seq(task.dedupeKey));
const refund: TaskHandler = (task, tx) => prepareRefund(tx, task.refId);
const runPayout: TaskHandler = async (task, tx) => {
  const [p] = await tx.select().from(payouts).where(eq(payouts.id, task.refId));
  if (p && ["failed", "reversed"].includes(p.status) && p.attempt <= 3)
    await retryPayoutInTx(tx, p.id);
  return preparePayout(tx, task.refId);
};
const retrySameReference: TaskHandler = async (task, tx) => {
  const [p] = await tx.select().from(payouts).where(eq(payouts.id, task.refId));
  if (!p || p.status !== "processing") return;
  await enqueueTask(
    tx,
    "verify_payout",
    p.id,
    new Date(clock.now().getTime() + 30 * 60000),
    Math.floor(clock.now().getTime() / 60000),
  );
  return { afterCommit: () => submitTransfer(p.id) };
};
export async function verifyPayoutTask(
  tx: Transaction,
  payoutId: string,
  sequence: number,
) {
  const [p] = await tx.select().from(payouts).where(eq(payouts.id, payoutId));
  if (!p || p.status !== "processing") return;
  if (clock.now().getTime() - p.updatedAt.getTime() > 86400000) {
    await paymentAlert(tx, "payout_inconclusive_24h", { payoutId: p.id });
    return;
  }
  const provider = configuredPaystack();
  try {
    const result = await provider.verifyTransfer(p.reference);
    await validateTransferResult(tx, p.reference, result);
    if (["success", "failed", "reversed"].includes(result.status))
      return applyTransferResultInTx(
        tx,
        p.reference,
        result.status as "success" | "failed" | "reversed",
      );
  } catch (error) {
    if (error instanceof PaystackError && error.http === 404) {
      await enqueueTask(
        tx,
        "run_payout_retry_same_ref",
        p.id,
        clock.now(),
        sequence + 1,
      );
      return;
    }
    throw error;
  }
  if (clock.now().getTime() - p.updatedAt.getTime() > 86400000) {
    await paymentAlert(tx, "payout_inconclusive_24h", { payoutId: p.id });
    return;
  }
  await enqueueTask(
    tx,
    "verify_payout",
    p.id,
    new Date(clock.now().getTime() + 30 * 60000),
    sequence + 1,
  );
}
const verifyPayout: TaskHandler = (task, tx) =>
  verifyPayoutTask(tx, task.refId, seq(task.dedupeKey));
const clear: TaskHandler = async (task, tx) => {
  const userId = await clearFunds(tx, task.refId);
  if (!userId) return;
  // Clearing must remain committed even if no verified payout method exists.
  try {
    await tx.transaction((nested) => createPayoutsInTx(nested, userId, "auto"));
  } catch (error) {
    if (
      !(error instanceof DomainError) ||
      !["PAYOUT_ON_HOLD", "SUSPENDED"].includes(error.code)
    )
      throw error;
  }
};
export function registerPaymentTaskHandlers() {
  registerTaskHandler("verify_payment", verifyPayment);
  registerTaskHandler("clear_funds", clear);
  registerTaskHandler("run_payout", runPayout);
  registerTaskHandler("run_payout_retry_same_ref", retrySameReference);
  registerTaskHandler("verify_payout", verifyPayout);
  registerTaskHandler("run_refund", refund);
}

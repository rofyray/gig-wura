import "server-only";
import type { Transaction } from "@gigwura/db";

export type SettledRefund = {
  contractId: string;
  milestoneId: string;
  refundId: string;
};
type RefundLifecycle = (
  tx: Transaction,
  refund: SettledRefund,
) => Promise<void>;
const idle: RefundLifecycle = () => Promise.resolve();
let lifecycle = idle;
/** Composition installs contract advancement in the same transaction as settlement. */
export function configureRefundLifecycle(handler: RefundLifecycle | null) {
  lifecycle = handler ?? idle;
}
export function completeRefundLifecycle(
  tx: Transaction,
  refund: SettledRefund,
) {
  return lifecycle(tx, refund);
}

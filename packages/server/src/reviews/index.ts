import "server-only";
import type { Transaction } from "@gigwura/db";

/** P5 integration seam. P6 must replace this before review-window acceptance. */
export const openReviewWindow: (
  tx: Transaction,
  contractId: string,
) => Promise<void> = async () => {};

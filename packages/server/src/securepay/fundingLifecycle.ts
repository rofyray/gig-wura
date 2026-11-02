import "server-only";
import type { Transaction } from "@gigwura/db";
import type { ContractSource } from "@gigwura/shared/enums";

export type FundedMilestone = {
  contractId: string;
  milestoneId: string;
  source: ContractSource;
};
export type FundingLifecycle = (
  tx: Transaction,
  milestone: FundedMilestone,
) => Promise<void>;
const unconfigured: FundingLifecycle = (_tx, milestone) => {
  // Service funding must atomically establish its requirements/delivery deadline.
  if (milestone.source === "service")
    return Promise.reject(
      new Error("Service funding lifecycle is not configured"),
    );
  return Promise.resolve();
};
let lifecycle = unconfigured;
/** Application composition installs the service/contract orchestration, inside the funding transaction. */
export function configureFundingLifecycle(handler: FundingLifecycle | null) {
  lifecycle = handler ?? unconfigured;
}
export function activateFundedMilestone(
  tx: Transaction,
  milestone: FundedMilestone,
) {
  return lifecycle(tx, milestone);
}

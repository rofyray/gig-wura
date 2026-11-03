import "server-only";
import { requireAdminScope } from "@gigwura/server/auth/admin";
import { requireStepUp } from "@gigwura/server/auth/stepUp";
import { matchesVerifiedPayoutName } from "@gigwura/server/kyc/results";
import { configurePaymentDependencies } from "@gigwura/server/payouts/dependencies";
import { configureFundingLifecycle } from "@gigwura/server/securepay/fundingLifecycle";
import { configureRefundLifecycle } from "@gigwura/server/securepay/refundLifecycle";
import {
  contractFundingLifecycle,
  advanceContract,
} from "@gigwura/server/contracts/index";

export function configurePayments() {
  configureFundingLifecycle(contractFundingLifecycle);
  configureRefundLifecycle((tx, refund) =>
    advanceContract(tx, refund.contractId),
  );
  configurePaymentDependencies({
    requireStepUp,
    requireAdminScope: (userId, _scope, tx) =>
      requireAdminScope(userId, "finance", tx),
    matchesVerifiedName: matchesVerifiedPayoutName,
  });
}

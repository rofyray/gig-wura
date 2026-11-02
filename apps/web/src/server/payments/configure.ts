import "server-only";
import { requireAdminScope } from "@gigwura/server/auth/admin";
import { requireStepUp } from "@gigwura/server/auth/stepUp";
import { matchesVerifiedPayoutName } from "@gigwura/server/kyc/results";
import { configurePaymentDependencies } from "@gigwura/server/payouts/dependencies";
import { configureFundingLifecycle } from "@gigwura/server/securepay/fundingLifecycle";
import { activateFundedServiceOrder } from "@gigwura/server/services/order";

const activateServiceFunding: Parameters<typeof configureFundingLifecycle>[0] =
  (tx, event) => activateFundedServiceOrder(tx, event.contractId);

export function configurePayments() {
  configureFundingLifecycle(activateServiceFunding);
  configurePaymentDependencies({
    requireStepUp,
    requireAdminScope: (userId, _scope, tx) =>
      requireAdminScope(userId, "finance", tx),
    matchesVerifiedName: matchesVerifiedPayoutName,
  });
}

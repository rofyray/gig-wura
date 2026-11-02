import "server-only";
import { requireAdminScope } from "@gigwura/server/auth/admin";
import { requireStepUp } from "@gigwura/server/auth/stepUp";
import { matchesVerifiedPayoutName } from "@gigwura/server/kyc/results";
import { configurePaymentDependencies } from "@gigwura/server/payouts/dependencies";

export function configurePayments() {
  configurePaymentDependencies({
    requireStepUp,
    requireAdminScope: (userId, _scope, tx) =>
      requireAdminScope(userId, "finance", tx),
    matchesVerifiedName: matchesVerifiedPayoutName,
  });
}

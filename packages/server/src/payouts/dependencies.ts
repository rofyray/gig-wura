import "server-only";
import type { Transaction } from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
export type PaymentDependencies = {
  requireStepUp: (
    userId: string,
    purpose: "payout_method" | "withdrawal",
    tx: Transaction,
  ) => Promise<void>;
  requireAdminScope: (
    userId: string,
    scope: "payments",
    tx: Transaction,
  ) => Promise<unknown>;
  matchesVerifiedName: (verifiedName: string, accountName: string) => boolean;
};
const closed: PaymentDependencies = {
  requireStepUp: () => Promise.reject(new DomainError("STEP_UP_REQUIRED")),
  requireAdminScope: () => Promise.reject(new DomainError("FORBIDDEN")),
  matchesVerifiedName: () => false,
};
let dependencies: PaymentDependencies = closed;
/** Server composition only: install the authoritative AUTH/KYC guards after their lanes merge. */
export function configurePaymentDependencies(value: PaymentDependencies) {
  dependencies = value;
}
export const paymentDependencies = () => dependencies;

import "server-only";
import { registerTaskHandler } from "../scheduler/queue";
import { createKycService } from "./service";
import { createCredentialService } from "./credentials";
export { createKycService, startVerificationSchema } from "./service";
export {
  createCredentialService,
  submitCredentialSchema,
  credentialDecisionSchema,
} from "./credentials";
export { getKycProvider } from "./providers";
export { normaliseGhanaCard, maskGhanaCard, hashGhanaCard } from "./ghanaCard";
export type { KycProvider, KycResult } from "./types";
const service = createKycService();
export const {
  startVerification,
  abandonVerification,
  markSubmitted,
  applyKycResult,
  getMyVerificationStatus,
  kycGuard,
  assertVerifiedForPayout,
  hasBadge,
  assertSubcategoryAllowed,
  assertEligibleForSubcategory,
} = service;
const credentialService = createCredentialService();
export const { submitCredential } = credentialService;
// Admin entry points use an authenticated app binding with a current-metadata guard.
const poll = service.retryPoll,
  expiry = credentialService.expireCredential;
export function registerKycTaskHandlers() {
  registerTaskHandler("kyc_retry_poll", poll);
  registerTaskHandler("expire_credentials", expiry);
}

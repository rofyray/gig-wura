import "server-only";
import { requireAdminScope } from "@gigwura/server/auth/admin";
import {
  createKycService,
  createCredentialService,
} from "@gigwura/server/kyc/index";
import { withVerifiedAuth } from "../auth/session";

async function requireModerator(adminId: string) {
  return withVerifiedAuth(() => requireAdminScope(adminId, "moderation"));
}
export const kyc = createKycService({ requireModerator });
export const professionalCredentials = createCredentialService({
  requireModerator,
});

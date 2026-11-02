import "server-only";
import { eq } from "drizzle-orm";
import { getDatabase, users } from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import {
  createKycService,
  createCredentialService,
} from "@gigwura/server/kyc/index";
import { createAdminClient } from "../../lib/supabase/admin";
import { moderationScopes } from "@gigwura/server/kyc/access";

async function requireModerator(adminId: string) {
  const [account] = await getDatabase()
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, adminId));
  if (account?.status !== "active") throw new DomainError("FORBIDDEN");
  const { data, error } =
    await createAdminClient().auth.admin.getUserById(adminId);
  if (error) throw new DomainError("FORBIDDEN");
  return moderationScopes(data.user?.app_metadata, account.status);
}
export const kyc = createKycService({ requireModerator });
export const professionalCredentials = createCredentialService({
  requireModerator,
});

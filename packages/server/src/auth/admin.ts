import "server-only";
import { eq } from "drizzle-orm";
import {
  getDatabase,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { currentAuthContext } from "./context";
/** Context metadata comes from a fresh Auth getUser response, not JWT/user_metadata. */
export async function requireAdminScope(
  userId: string,
  scope: string,
  db: Database | Transaction = getDatabase(),
) {
  const ctx = currentAuthContext(userId);
  const [user] = await db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  const scopes = ctx.appMetadata.admin_scopes ?? [];
  if (
    user?.status !== "active" ||
    ctx.appMetadata.role !== "admin" ||
    !(scopes.includes(scope) || scopes.includes("super"))
  )
    throw new DomainError("FORBIDDEN");
  return scopes;
}

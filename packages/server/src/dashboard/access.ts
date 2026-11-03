import "server-only";
import { eq } from "drizzle-orm";
import {
  users,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { currentAuthContext } from "../auth/context";
import { DomainError } from "@gigwura/shared/errors";
export type DashboardConnection = Database | Transaction;
export type DashboardMode = "client" | "freelancer";
export async function dashboardUser(
  userId: string,
  db: DashboardConnection = getDatabase(),
  mode?: DashboardMode,
) {
  currentAuthContext(userId);
  const [user] = await db
    .select({
      id: users.id,
      displayName: users.displayName,
      status: users.status,
      activeMode: users.activeMode,
      isClient: users.isClient,
      isFreelancer: users.isFreelancer,
    })
    .from(users)
    .where(eq(users.id, userId));
  if (!user || !["active", "suspended"].includes(user.status))
    throw new DomainError("FORBIDDEN");
  const requested = mode ?? user.activeMode;
  if (!(requested === "client" ? user.isClient : user.isFreelancer))
    throw new DomainError("FORBIDDEN");
  return user;
}

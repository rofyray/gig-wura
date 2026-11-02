import "server-only";
import { eq } from "drizzle-orm";
import { users, freelancerProfiles, type Transaction } from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { z } from "zod";

export async function requireFreelancer(
  tx: Transaction,
  userId: string,
  mode = false,
) {
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user) throw new DomainError("UNAUTHENTICATED");
  if (user.status !== "active") throw new DomainError("SUSPENDED");
  if (!user.isFreelancer || (mode && user.activeMode !== "freelancer"))
    throw new DomainError("FORBIDDEN");
  const [profile] = await tx
    .select()
    .from(freelancerProfiles)
    .where(eq(freelancerProfiles.userId, userId))
    .for("update");
  if (!profile) throw new DomainError("FORBIDDEN");
  return { user, profile };
}
export const badgeSchema = z.object({
  type: z.string(),
  granted_at: z.string(),
  expires_at: z.string().optional(),
});
export function readBadges(value: unknown) {
  return z.array(badgeSchema).catch([]).parse(value);
}
export type ModeratorGuard = (adminId: string) => Promise<readonly string[]>;
export const denyModerator: ModeratorGuard = () =>
  Promise.reject(new DomainError("FORBIDDEN"));

export function moderationScopes(
  metadata: unknown,
  accountStatus: string | undefined,
): string[] {
  const parsed = z
    .object({ role: z.literal("admin"), admin_scopes: z.array(z.string()) })
    .safeParse(metadata);
  if (
    accountStatus !== "active" ||
    !parsed.success ||
    !parsed.data.admin_scopes.some(
      (scope) => scope === "moderation" || scope === "super",
    )
  )
    throw new DomainError("FORBIDDEN");
  return parsed.data.admin_scopes;
}

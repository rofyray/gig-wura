import "server-only";
import { eq, sql, and, ne } from "drizzle-orm";
import {
  users,
  freelancerProfiles,
  portfolioItems,
  type Transaction,
} from "@gigwura/db";
import { z } from "zod";
import { DomainError } from "@gigwura/shared/errors";
import { refreshProfileSnapshots } from "./index";
import {
  handleSchema,
  profileCompleteness,
  containsContactInfo,
} from "./validation";
export const identitySchema = z.strictObject({
  displayName: z.string().trim().min(2).max(120),
  avatarPath: z.string().min(1).max(256).optional(),
});
export async function saveIdentity(
  tx: Transaction,
  userId: string,
  input: z.infer<typeof identitySchema>,
) {
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user || user.status !== "active")
    throw new DomainError("UNAUTHENTICATED");
  if (containsContactInfo(input.displayName))
    throw new DomainError("VALIDATION");
  if (input.avatarPath !== undefined) {
    if (input.avatarPath !== `${userId}/avatar.webp`)
      throw new DomainError("FORBIDDEN");
    const [object] = await tx.execute(
      sql`select id from storage.objects where bucket_id='avatars' and name=${input.avatarPath} limit 1`,
    );
    if (!object) throw new DomainError("VALIDATION");
  }
  await tx.update(users).set(input).where(eq(users.id, userId));
  await refreshProfileSnapshots(tx, userId);
  return input;
}
export async function checkHandleAvailability(
  tx: Transaction,
  userId: string,
  handle: string,
) {
  const parsed = handleSchema.safeParse(handle);
  if (!parsed.success) return { available: false };
  const [existing] = await tx
    .select({ id: freelancerProfiles.userId })
    .from(freelancerProfiles)
    .where(
      and(
        eq(freelancerProfiles.handle, parsed.data),
        ne(freelancerProfiles.userId, userId),
      ),
    );
  return { available: !existing };
}
export async function profileReadiness(tx: Transaction, userId: string) {
  const [row] = await tx
    .select({ profile: freelancerProfiles, avatarPath: users.avatarPath })
    .from(freelancerProfiles)
    .innerJoin(users, eq(users.id, freelancerProfiles.userId))
    .where(eq(users.id, userId));
  if (!row) throw new DomainError("FORBIDDEN");
  const items = await tx
    .select({ id: portfolioItems.id })
    .from(portfolioItems)
    .where(eq(portfolioItems.userId, userId));
  return {
    ...profileCompleteness(
      { ...row.profile, avatarPath: row.avatarPath },
      items.length,
    ),
    contact: containsContactInfo(
      `${row.profile.headline ?? ""} ${row.profile.bio ?? ""}`,
    ),
  };
}

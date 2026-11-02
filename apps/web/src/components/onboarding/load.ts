import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import {
  getDatabase,
  users,
  clientProfiles,
  freelancerProfiles,
  portfolioItems,
  credentials,
  subcategories,
} from "@gigwura/db";
import { getSessionUser } from "@/server/auth/session";
export const loadOnboarding = cache(async () => {
  const session = await getSessionUser();
  if (!session || session.status !== "active") redirect("/sign-in");
  const db = getDatabase();
  const [[user], [client], [freelancer], portfolio, credentialRows, taxonomy] =
    await Promise.all([
      db.select().from(users).where(eq(users.id, session.id)),
      db
        .select()
        .from(clientProfiles)
        .where(eq(clientProfiles.userId, session.id)),
      db
        .select()
        .from(freelancerProfiles)
        .where(eq(freelancerProfiles.userId, session.id)),
      db
        .select()
        .from(portfolioItems)
        .where(eq(portfolioItems.userId, session.id))
        .orderBy(portfolioItems.sortOrder),
      db
        .select({
          id: credentials.id,
          body: credentials.body,
          status: credentials.status,
          note: credentials.note,
          expiresAt: credentials.expiresAt,
        })
        .from(credentials)
        .where(eq(credentials.userId, session.id)),
      db
        .select({
          id: subcategories.id,
          categoryId: subcategories.categoryId,
          nameKey: subcategories.nameKey,
        })
        .from(subcategories)
        .where(eq(subcategories.archived, false)),
    ]);
  if (!user) redirect("/sign-in");
  return {
    user,
    client: client ?? null,
    freelancer: freelancer ?? null,
    portfolio,
    credentials: credentialRows,
    taxonomy,
  };
});
export type OnboardingData = Awaited<ReturnType<typeof loadOnboarding>>;

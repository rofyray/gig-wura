import "server-only";
import { unstable_cache } from "next/cache";
import { notFound } from "next/navigation";
import { getPublicProfile as loadProfile } from "@gigwura/server/users/publicProfile";
import { getDatabase } from "@gigwura/db";
import { sql } from "drizzle-orm";
/** Resolve visibility before caching so suspension/unpublishing never serves stale private data. */
export async function getPublicProfile(handle: string) {
  const [visible] = await getDatabase().execute<{ user_id: string }>(
    sql`select user_id from public.public_freelancer_profiles where handle=${handle} limit 1`,
  );
  if (!visible) notFound();
  const profile = await unstable_cache(
    () => loadProfile(handle),
    ["public-profile", handle],
    { revalidate: 300, tags: [`profile:${visible.user_id}`] },
  )();
  if (!profile) notFound();
  return profile;
}

import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, users } from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import {
  withAuthContext,
  type AuthContext,
} from "@gigwura/server/auth/context";
import { createClient } from "../../lib/supabase/server";
export async function getVerifiedAuthContext(): Promise<AuthContext | null> {
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  const claims = await client.auth.getClaims();
  const parsed = z
    .object({
      sub: z.uuid(),
      session_id: z.uuid(),
      amr: z
        .array(z.object({ method: z.string(), timestamp: z.number() }))
        .default([]),
    })
    .safeParse(claims.data?.claims);
  if (claims.error || !parsed.success || parsed.data.sub !== data.user.id)
    return null;
  const metadata = z
    .object({
      role: z.string().optional(),
      admin_scopes: z.array(z.string()).optional(),
    })
    .safeParse(data.user.app_metadata);
  return {
    userId: data.user.id,
    sessionId: parsed.data.session_id,
    amr: parsed.data.amr,
    emailVerified: !!data.user.email_confirmed_at,
    phoneVerified: !!data.user.phone_confirmed_at,
    appMetadata: metadata.success ? metadata.data : {},
  };
}
export async function withVerifiedAuth<T>(
  run: () => Promise<T>,
  token?: string,
) {
  const ctx = await getVerifiedAuthContext();
  if (!ctx) throw new DomainError("UNAUTHENTICATED");
  return withAuthContext(
    { ...ctx, ...(token ? { stepUpToken: token } : {}) },
    run,
  );
}
export async function getSessionUser() {
  const ctx = await getVerifiedAuthContext();
  if (!ctx) return null;
  const [user] = await getDatabase()
    .select({
      id: users.id,
      status: users.status,
      isClient: users.isClient,
      isFreelancer: users.isFreelancer,
      activeMode: users.activeMode,
    })
    .from(users)
    .where(eq(users.id, ctx.userId));
  return user ?? null;
}
export async function requireMode(mode: "client" | "freelancer") {
  const user = await getSessionUser();
  if (!user) throw new DomainError("UNAUTHENTICATED");
  if (user.status !== "active") throw new DomainError("SUSPENDED");
  if (!(mode === "client" ? user.isClient : user.isFreelancer))
    throw new DomainError("FORBIDDEN");
  return user;
}

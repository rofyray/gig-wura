import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, users, clientProfiles, withTx } from "@gigwura/db";
import { normalizePhone } from "@gigwura/server/auth/phone";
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
      suspension: users.suspension,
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

/** Sync only values returned by Auth after a successful verification exchange. */
export async function syncVerifiedContact() {
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new DomainError("UNAUTHENTICATED");
  const authUser = data.user;
  await withTx(async (tx) => {
    const [user] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, authUser.id))
      .for("update");
    // Suspended people may sign in to appeal and access reviewed earnings.
    if (user?.status === "suspended") return;
    if (user?.status !== "active") throw new DomainError("SUSPENDED");
    await tx
      .update(users)
      .set({
        email: authUser.email ?? null,
        phoneE164: authUser.phone ? normalizePhone(authUser.phone) : null,
        phoneVerifiedAt: authUser.phone_confirmed_at
          ? new Date(authUser.phone_confirmed_at)
          : null,
      })
      .where(eq(users.id, authUser.id));
    await tx
      .update(clientProfiles)
      .set({ verifiedPhone: !!authUser.phone_confirmed_at })
      .where(eq(clientProfiles.userId, authUser.id));
  });
}

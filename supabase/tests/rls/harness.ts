import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
export function localClients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey)
    throw new Error("Run pnpm db:start && pnpm env:local before DB tests");
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error("DB tests require a local Supabase instance");
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, serviceKey, options),
    anonymous = createClient(url, anonKey, options);
  async function actor(role: "user" | "admin" = "user") {
    const email = `rls-${randomUUID()}@example.test`,
      password = randomUUID();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata:
        role === "admin" ? { role: "admin", admin_scopes: ["super"] } : {},
      user_metadata: { display_name: "Test user" },
    });
    if (error || !data.user) throw error ?? new Error("No test user");
    const client = createClient(url!, anonKey!, options);
    const { error: signInError } = await client.auth.signInWithPassword({
      email,
      password,
    });
    if (signInError) throw signInError;
    return { id: data.user.id, client };
  }
  return { admin, anonymous, actor };
}

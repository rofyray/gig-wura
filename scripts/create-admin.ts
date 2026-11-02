import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  LocalToolError,
  localHttpUrl,
  localSupabaseConfig,
} from "./local-only";

const adminScopes = ["support", "finance", "moderation", "super"] as const;
export type AdminScope = (typeof adminScopes)[number];

export function parseAdminArgs(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      email: { type: "string" },
      scopes: { type: "string" },
    },
  });
  const email = values.email?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new LocalToolError("Provide --email for an existing local account");
  const scopes = values.scopes?.split(",").map((scope) => scope.trim());
  if (!scopes?.length || scopes.some((scope) => !isAdminScope(scope)))
    throw new LocalToolError(
      "Provide --scopes as support,finance,moderation or super",
    );
  return { email, scopes: [...new Set(scopes.filter(isAdminScope))] };
}

function isAdminScope(scope: string): scope is AdminScope {
  return adminScopes.some((allowed) => scope === allowed);
}

/** Promotes an existing local account; it never sends an invitation or creates an account. */
export async function promoteLocalAdmin(
  input: {
    url: string;
    serviceRoleKey: string;
    email: string;
    scopes: readonly AdminScope[];
  },
  request: typeof fetch = fetch,
) {
  const url = localHttpUrl(input.url, true).origin;
  // Validate again for non-CLI callers before constructing a privileged client.
  const { email, scopes } = parseAdminArgs([
    "--email",
    input.email,
    "--scopes",
    input.scopes.join(","),
  ]);
  if (!input.serviceRoleKey)
    throw new LocalToolError("The local service-role credential is missing");
  const client = createClient(url, input.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (resource, options) =>
        request(resource, { ...options, redirect: "error" }),
    },
  });
  let userId: string | undefined;
  for (let page = 1; ; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) throw new LocalToolError("Could not list local accounts");
    userId = data.users.find((user) => user.email?.toLowerCase() === email)?.id;
    if (userId || data.users.length < 100) break;
  }
  if (!userId)
    throw new LocalToolError(
      "No local account matches that email; create it locally first",
    );
  const { data: existing, error: readError } =
    await client.auth.admin.getUserById(userId);
  if (readError || !existing.user)
    throw new LocalToolError("Could not read the local account");
  const metadata: Record<string, unknown> = existing.user.app_metadata;
  const { data, error } = await client.auth.admin.updateUserById(userId, {
    app_metadata: { ...metadata, role: "admin", admin_scopes: scopes },
  });
  if (error || !data.user)
    throw new LocalToolError(
      "Could not update the local account's admin access",
    );
  return { id: data.user.id, scopes };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const input = parseAdminArgs(process.argv.slice(2));
    const config = localSupabaseConfig();
    await promoteLocalAdmin({ ...config, ...input });
    console.log(
      "Local admin access updated. Sign in again to obtain fresh claims.",
    );
  } catch (error) {
    console.error(
      error instanceof LocalToolError
        ? error.message
        : "Local admin update failed; check the arguments and local Supabase configuration",
    );
    process.exitCode = 1;
  }
}

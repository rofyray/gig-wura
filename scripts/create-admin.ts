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
      "staging-project": { type: "string" },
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
  const project = values["staging-project"];
  if (project && !/^[a-z0-9]{20}$/.test(project))
    throw new LocalToolError("Provide the exact staging project reference");
  return {
    email,
    scopes: [...new Set(scopes.filter(isAdminScope))],
    ...(project ? { stagingProject: project } : {}),
  };
}

function isAdminScope(scope: string): scope is AdminScope {
  return adminScopes.some((allowed) => scope === allowed);
}

/** Promotes an existing local account; it never sends an invitation or creates an account. */
async function promoteAdmin(
  input: {
    url: string;
    serviceRoleKey: string;
    email: string;
    scopes: readonly AdminScope[];
  },
  request: typeof fetch,
) {
  const url = input.url;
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

export async function promoteLocalAdmin(
  input: Parameters<typeof promoteAdmin>[0],
  request: typeof fetch = fetch,
) {
  return promoteAdmin(
    { ...input, url: localHttpUrl(input.url, true).origin },
    request,
  );
}
export async function promoteStagingAdmin(
  input: Parameters<typeof promoteAdmin>[0] & { stagingProject: string },
  request: typeof fetch = fetch,
) {
  if (
    !/^[a-z0-9]{20}$/.test(input.stagingProject) ||
    input.url !== `https://${input.stagingProject}.supabase.co`
  )
    throw new LocalToolError(
      "The URL must match the explicit staging project reference",
    );
  return promoteAdmin(input, request);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const input = parseAdminArgs(process.argv.slice(2));
    if (input.stagingProject) {
      const url = process.env.STAGING_SUPABASE_URL;
      const serviceRoleKey = process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !serviceRoleKey)
        throw new LocalToolError(
          "Set dedicated STAGING_SUPABASE_URL and STAGING_SUPABASE_SERVICE_ROLE_KEY credentials",
        );
      await promoteStagingAdmin({
        ...input,
        stagingProject: input.stagingProject,
        url,
        serviceRoleKey,
      });
    } else {
      const config = localSupabaseConfig();
      await promoteLocalAdmin({ ...config, ...input });
    }
    console.log("Admin access updated. Sign in again to obtain fresh claims.");
  } catch (error) {
    console.error(
      error instanceof LocalToolError
        ? error.message
        : "Local admin update failed; check the arguments and local Supabase configuration",
    );
    process.exitCode = 1;
  }
}

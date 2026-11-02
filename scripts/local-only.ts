/** Safety boundaries shared by developer-only tooling and disposable E2E fixtures. */
export class LocalToolError extends Error {}

export function localHttpUrl(value: string, originOnly = false): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new LocalToolError("A valid local HTTP URL is required");
  }
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (originOnly && url.pathname !== "/")
  ) {
    throw new LocalToolError(
      "This tool accepts only loopback HTTP URLs without credentials, queries or fragments",
    );
  }
  return url;
}

export function localSupabaseConfig(env: NodeJS.ProcessEnv = process.env) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceRoleKey)
    throw new LocalToolError(
      "Local Supabase credentials are missing; run pnpm env:local first",
    );
  return { url: localHttpUrl(url, true).origin, anonKey, serviceRoleKey };
}

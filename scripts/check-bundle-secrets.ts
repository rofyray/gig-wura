import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const serverVariables = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "DATABASE_URL",
  "CRON_SECRET",
  "HASH_PEPPER",
  "PAYSTACK_SECRET_KEY",
  "SMILE_ID_API_KEY",
  "SMS_API_KEY",
  "RESEND_API_KEY",
  "SEND_SMS_HOOK_SECRET",
] as const;
export async function findBundleSecrets(
  directory: string,
  values: readonly string[],
) {
  const secrets = values.filter((value) => value.length >= 12);
  const leaks: string[] = [];
  for (const entry of await readdir(directory, {
    withFileTypes: true,
    recursive: true,
  })) {
    if (!entry.isFile() || !/\.(?:js|mjs|json|map)$/.test(entry.name)) continue;
    const path = `${entry.parentPath}/${entry.name}`;
    const source = await readFile(path, "utf8");
    if (
      secrets.some(
        (secret) =>
          source.includes(secret) ||
          source.includes(JSON.stringify(secret).slice(1, -1)),
      )
    )
      leaks.push(path);
  }
  return leaks;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const leaks = await findBundleSecrets(
    "apps/web/.next/static",
    serverVariables.map((name) => process.env[name] ?? ""),
  );
  if (leaks.length)
    throw new Error(
      `Server credential found in client build: ${leaks.join(", ")}`,
    );
  console.log("Client bundle contains no configured server credential values.");
}

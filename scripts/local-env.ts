import { randomBytes } from "node:crypto";
import { chmod, readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";

export async function readLocalEnv(path = ".env.local") {
  try {
    const values = Object.fromEntries(
      Object.entries(parseEnv(await readFile(path, "utf8"))).filter(
        (entry): entry is [string, string] => entry[1] !== undefined,
      ),
    );
    for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "DATABASE_URL"]) {
      if (
        values[key] &&
        !["localhost", "127.0.0.1", "::1", "[::1]"].includes(
          new URL(values[key]).hostname,
        )
      )
        throw new Error("Refusing to overwrite a non-local environment");
    }
    return values;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

export function localSecrets(
  values: Record<string, string>,
  environment = process.env,
) {
  const keys = ["CRON_SECRET", "HASH_PEPPER", "SEND_SMS_HOOK_SECRET"] as const;
  return Object.fromEntries(
    keys.map((key) => [
      key,
      environment[key] ||
        values[key] ||
        (key === "SEND_SMS_HOOK_SECRET"
          ? `v1,whsec_${randomBytes(32).toString("base64")}`
          : randomBytes(32).toString("hex")),
    ]),
  ) as Record<(typeof keys)[number], string>;
}

export async function writeLocalEnv(
  path: string,
  values: Record<string, string>,
) {
  const content =
    Object.entries(values)
      .map(([key, value]) => {
        // Node's dotenv parser preserves literal newlines inside double quotes.
        if (!/^[A-Z_][A-Z_0-9]*$/.test(key) || value.includes('"'))
          throw new Error("Unsupported local environment value");
        return `${key}="${value}"`;
      })
      .join("\n") + "\n";
  await writeFile(path, content, { mode: 0o600 });
  await chmod(path, 0o600);
}

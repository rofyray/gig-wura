import { execFileSync } from "node:child_process";
import { localSecrets, readLocalEnv, writeLocalEnv } from "./local-env";
const existing = await readLocalEnv();
const secrets = localSecrets(existing);
const raw = execFileSync("supabase", ["status", "-o", "env"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
  env: { ...process.env, ...secrets },
});
const values = Object.fromEntries(
  raw.split("\n").flatMap((line) => {
    const m = /^([A-Z_]+)="(.*)"$/.exec(line);
    return m ? [[m[1]!, m[2]!]] : [];
  }),
);
if (
  !values.API_URL ||
  !values.DB_URL ||
  !values.ANON_KEY ||
  !values.SERVICE_ROLE_KEY
)
  throw new Error("Local Supabase did not return the expected credentials");
if (!["localhost", "127.0.0.1"].includes(new URL(values.API_URL).hostname))
  throw new Error("Refusing non-local environment");
const env = {
  ...existing,
  NEXT_PUBLIC_SUPABASE_URL: values.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: values.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: values.SERVICE_ROLE_KEY,
  DATABASE_URL: values.DB_URL,
  APP_BASE_URL: existing.APP_BASE_URL || "http://127.0.0.1:3000",
  ...secrets,
  KYC_PROVIDER: existing.KYC_PROVIDER || "mock",
  SMS_DRIVER: existing.SMS_DRIVER || "console",
  EMAIL_DRIVER: existing.EMAIL_DRIVER || "console",
};
for (const path of [".env.local", "apps/web/.env.local"])
  await writeLocalEnv(path, env);
console.log("Wrote ignored local-only environment files.");

import { spawnSync } from "node:child_process";
import { localSecrets, readLocalEnv, writeLocalEnv } from "./local-env";

const args = process.argv.slice(2);
if (!(args[0] === "start" || (args[0] === "db" && args[1] === "reset")))
  throw new Error("Only local start and reset commands are supported");
const existing = await readLocalEnv();
const secrets = localSecrets(existing);
await writeLocalEnv(".env.local", { ...existing, ...secrets });
const result = spawnSync("supabase", args, {
  stdio: "inherit",
  env: { ...process.env, ...secrets },
});
if (result.error) throw new Error("Could not start the local Supabase CLI");
process.exitCode = result.status ?? 1;

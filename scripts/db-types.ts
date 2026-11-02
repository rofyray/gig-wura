import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { localSecrets, readLocalEnv } from "./local-env";
const secrets = localSecrets(await readLocalEnv());
const types = execFileSync(
  "supabase",
  ["gen", "types", "typescript", "--local"],
  {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, ...secrets },
  },
);
if (!types.includes("export type Database"))
  throw new Error("Supabase did not return database types");
await writeFile("packages/db/src/supabase.types.ts", types);

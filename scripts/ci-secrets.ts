import { appendFile } from "node:fs/promises";
import { localSecrets } from "./local-env";

if (process.env.GITHUB_ACTIONS !== "true" || !process.env.GITHUB_ENV)
  throw new Error(
    "This command only prepares ephemeral GitHub Actions secrets",
  );
const secrets = localSecrets({}, {});
for (const value of Object.values(secrets)) console.log(`::add-mask::${value}`);
await appendFile(
  process.env.GITHUB_ENV,
  Object.entries(secrets)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n") + "\n",
);

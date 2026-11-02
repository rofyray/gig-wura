import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { LocalToolError } from "./local-only";
export async function reconcileDryRun() {
  const url = process.env.DATABASE_URL;
  if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new LocalToolError("Dry-run requires the local GigWura database");
  const { reconcilePayments } =
    await import("../packages/server/src/securepay/reconcile");
  return reconcilePayments({ dryRun: true });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const result = await reconcileDryRun();
    console.log(JSON.stringify(result, null, 2));
  } catch {
    console.error(
      "Local reconciliation inspection failed; check provider and database configuration.",
    );
    process.exitCode = 1;
  }
}

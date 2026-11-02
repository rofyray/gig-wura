import { checkTranslations } from "./check-translations";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { parseCopyDeck, flatten, type Messages } from "./copy-sync";
import { errorCopyKeys } from "../packages/shared/src/errors";
const actual = await readFile("apps/web/messages/en-GH.json", "utf8");
// The shipped catalogue is the build input. The private planning deck is optional.
if (existsSync("docs/prd/07-copy-deck.md")) {
  const generated = parseCopyDeck(
    await readFile("docs/prd/07-copy-deck.md", "utf8"),
  );
  if (actual !== JSON.stringify(generated, null, 2) + "\n")
    throw new Error("Catalogue is stale: run pnpm copy:sync");
}
const keys = flatten(JSON.parse(actual) as Messages);
for (const key of Object.values(errorCopyKeys))
  if (!(key in keys)) throw new Error(`Missing error copy key: ${key}`);
for (const dir of ["apps/web/src", "packages/server/src"]) {
  const files = await readdir(dir, { recursive: true, withFileTypes: true });
  for (const f of files) {
    if (!f.isFile() || !/\.(ts|tsx)$/.test(f.name)) continue;
    const source = await readFile(`${f.parentPath}/${f.name}`, "utf8");
    if (source.includes("TODO_COPY."))
      throw new Error(`Unresolved copy: ${f.name}`);
    const errors = checkTranslations(source, f.name, keys);
    if (errors.length) throw new Error(errors.join("\n"));
  }
}
console.log(`Copy catalogue: ${Object.keys(keys).length} keys checked.`);

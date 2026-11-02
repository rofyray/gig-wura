import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
export type Messages = { [key: string]: string | Messages };
export function parseCopyDeck(markdown: string): Messages {
  const result: Messages = {};
  for (const line of markdown.split("\n")) {
    const match =
      /^\|\s*([a-zA-Z][\w.-]*\.[\w.-]+)\s*\|\s*((?:\\\||[^|])*)\|/.exec(line);
    if (!match) continue;
    const key = match[1]!,
      text = match[2]!.trim().replaceAll("\\|", "|");
    let cursor = result;
    const parts = key.split("."),
      leaf = parts.pop()!;
    for (const part of parts) {
      if (typeof cursor[part] === "string")
        throw new Error(`Copy key collision: ${key}`);
      cursor[part] ??= {};
      cursor = cursor[part];
    }
    if (leaf in cursor) throw new Error(`Duplicate copy key: ${key}`);
    cursor[leaf] = text;
  }
  if (!Object.keys(result).length) throw new Error("No copy keys found");
  return result;
}
export function flatten(
  messages: Messages,
  prefix = "",
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(messages).flatMap(([key, value]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return typeof value === "string"
        ? [[path, value]]
        : Object.entries(flatten(value, path));
    }),
  );
}
export async function syncCopy() {
  const deck = await readFile("docs/prd/07-copy-deck.md", "utf8");
  const messages = parseCopyDeck(deck);
  await mkdir("apps/web/messages", { recursive: true });
  await writeFile(
    "apps/web/messages/en-GH.json",
    JSON.stringify(messages, null, 2) + "\n",
  );
  return messages;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await syncCopy();

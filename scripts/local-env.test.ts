import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, expect, test } from "vitest";
import { localSecrets, readLocalEnv, writeLocalEnv } from "./local-env";

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true })),
  );
});
async function envPath() {
  const dir = await mkdtemp(join(tmpdir(), "gigwura-env-test-"));
  directories.push(dir);
  return join(dir, ".env.local");
}
test("repeated setup preserves signing and identifier secrets and local configuration", async () => {
  const path = await envPath();
  const first = {
    ...localSecrets({}, {}),
    DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:56322/postgres",
    APP_BASE_URL: "http://127.0.0.1:4104",
    CUSTOM_VALUE: "hash#with=padding",
    CERT: "first\nsecond",
  };
  await writeLocalEnv(path, first);
  const next = await readLocalEnv(path);
  await writeLocalEnv(path, { ...next, ...localSecrets(next, {}) });
  expect(parseEnv(await readFile(path, "utf8"))).toEqual(first);
  expect((await stat(path)).mode & 0o777).toBe(0o600);
  expect(first.SEND_SMS_HOOK_SECRET).toMatch(/^v1,whsec_[A-Za-z0-9+/]{43}=$/);
});
test("refuses to rewrite an environment pointing at a hosted project", async () => {
  const path = await envPath();
  const content = "NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co\n";
  await writeFile(path, content);
  await expect(readLocalEnv(path)).rejects.toThrow("non-local");
  expect(await readFile(path, "utf8")).toBe(content);
});
test("explicit CI secrets take precedence while missing files initialize safely", async () => {
  expect(await readLocalEnv(await envPath())).toEqual({});
  expect(
    localSecrets({ HASH_PEPPER: "existing" }, { HASH_PEPPER: "ci-secret" })
      .HASH_PEPPER,
  ).toBe("ci-secret");
});

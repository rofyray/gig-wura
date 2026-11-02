import { createServerClient } from "@supabase/ssr";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import type { BrowserContext } from "@playwright/test";
import type { Database } from "../../packages/db/src/supabase.types";
import { localSupabaseConfig } from "../../scripts/local-only";
import { test, expect, createActorFactory } from "./auth";

// No trace, video, screenshot or storageState file may contain fixture session material.
test.use({ trace: "off", video: "off", screenshot: "off" });
const exec = promisify(execFile);

async function browserSession(context: BrowserContext, appUrl: string) {
  const config = localSupabaseConfig();
  const cookies = await context.cookies(appUrl);
  return createServerClient<Database>(config.url, config.anonKey, {
    cookies: { getAll: () => cookies, setAll: () => {} },
  });
}

test("disposable persona cookies authenticate SSR reads while preserving RLS", async ({
  asUser,
  db,
  context,
  baseURL,
}) => {
  const owner = await asUser("adjoa");
  const session = await browserSession(context, baseURL!);
  const verified = await session.auth.getUser();
  expect(verified.error).toBeNull();
  expect(verified.data.user?.id).toBe(owner.id);
  const own = await session.from("users").select("id").eq("id", owner.id);
  expect(own.error).toBeNull();
  expect(own.data).toEqual([{ id: owner.id }]);

  const other = await asUser("kojo");
  const otherSession = await browserSession(context, baseURL!);
  const cross = await otherSession
    .from("users")
    .select("id")
    .eq("id", owner.id);
  expect(cross.error).toBeNull();
  expect(cross.data).toEqual([]);
  const assertions = await db
    .from("users")
    .select("id")
    .in("id", [owner.id, other.id]);
  expect(assertions.error).toBeNull();
  expect(assertions.data?.length).toBe(2);
});

test("create-admin CLI preserves account metadata and sets only app claims", async ({
  asUser,
  db,
}) => {
  const actor = await asUser("ama-new");
  const seeded = await db.auth.admin.updateUserById(actor.id, {
    app_metadata: { retained: "fixture-marker" },
    user_metadata: { harmless: "kept" },
  });
  expect(seeded.error).toBeNull();
  const cliEnv = { ...process.env };
  delete cliEnv.FORCE_COLOR;
  const { stdout, stderr } = await exec(
    process.execPath,
    [
      "--import",
      "tsx",
      resolve("scripts/create-admin.ts"),
      "--email",
      actor.email,
      "--scopes",
      "finance,moderation",
    ],
    { env: cliEnv },
  );
  expect(stderr).toBe("");
  expect(stdout).toBe(
    "Local admin access updated. Sign in again to obtain fresh claims.\n",
  );
  const result = await db.auth.admin.getUserById(actor.id);
  expect(result.error).toBeNull();
  expect(result.data.user?.app_metadata).toMatchObject({
    retained: "fixture-marker",
    role: "admin",
    admin_scopes: ["finance", "moderation"],
  });
  expect(result.data.user?.user_metadata).toMatchObject({
    harmless: "kept",
    display_name: "Ama Nyarko",
  });
  expect(result.data.user?.user_metadata).not.toHaveProperty("role");
  expect(result.data.user?.user_metadata).not.toHaveProperty("admin_scopes");
});

test("fixture cleanup removes sessions and owned rows after a failed test body", async ({
  context,
  db,
  baseURL,
}) => {
  const factory = createActorFactory(context, baseURL!);
  let actorId = "";
  const exercise = async () => {
    try {
      actorId = (await factory.asUser("akosua")).id;
      throw new Error("intentional test-body failure");
    } finally {
      await factory.cleanup();
    }
  };
  await expect(exercise()).rejects.toThrow("intentional test-body failure");
  const auth = await db.auth.admin.getUserById(actorId);
  expect(auth.data.user).toBeNull();
  expect(auth.error?.status).toBe(404);
  const rows = await db.from("users").select("id").eq("id", actorId);
  expect(rows.error).toBeNull();
  expect(rows.data).toEqual([]);
  expect(
    (await context.cookies(baseURL)).some(({ name }) => name.startsWith("sb-")),
  ).toBe(false);
});

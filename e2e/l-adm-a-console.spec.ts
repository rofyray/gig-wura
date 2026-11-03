import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { localSupabaseConfig } from "../scripts/local-only";
test.use({ trace: "off", screenshot: "off", video: "off" });
const config = localSupabaseConfig();
const admin = createClient(config.url, config.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
async function login(page: Page, baseURL: string) {
  const email = `admin-console-${randomUUID()}@example.test`,
    password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "admin", admin_scopes: ["super"] },
    user_metadata: { display_name: "Admin console fixture" },
  });
  if (error || !data.user) throw error ?? new Error("Missing fixture");
  const client = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => [],
      setAll: async (cookies) => {
        await page.context().addCookies(
          cookies.map((c) => ({
            name: c.name,
            value: c.value,
            url: baseURL,
            httpOnly: c.options.httpOnly ?? false,
            secure: false,
            sameSite: "Lax" as const,
          })),
        );
      },
    },
  });
  await client.auth.signInWithPassword({ email, password });
  return data.user.id;
}
test("audit GET form accepts independent filters and reports invalid URLs safely", async ({
  page,
  baseURL,
}) => {
  const id = await login(page, baseURL!);
  try {
    await page.goto("/admin/audit");
    await page
      .getByLabel("Action", { exact: true })
      .fill(`missing-${randomUUID()}`);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/actor=&action=/);
    await expect(
      page.getByRole("heading", { name: "Audit log", exact: true }),
    ).toBeVisible();
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
    await expect(
      page.locator("main details:not(.gw-notification-bell)"),
    ).toHaveCount(0);
    await page.getByLabel("Action", { exact: true }).fill("");
    await page.getByLabel("Actor ID", { exact: true }).fill(id);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
    const response = await page.goto(
      "/admin/audit?actor=invalid&from=not-a-date",
    );
    expect(response?.status()).toBe(200);
    await expect(page.locator('p[role="alert"]')).toBeVisible();
  } finally {
    await admin.auth.admin.deleteUser(id);
  }
});
test("user filters expose translated choices and survive native GET submission", async ({
  page,
  baseURL,
}) => {
  const id = await login(page, baseURL!);
  try {
    await page.goto("/admin/users");
    await page
      .getByRole("textbox", { name: "Search users", exact: true })
      .focus();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("combobox", { name: "Status", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("combobox", { name: "Mode", exact: true }),
    ).toBeFocused();
    await page
      .getByRole("combobox", { name: "Mode", exact: true })
      .selectOption({ label: "Freelancer" });
    await page
      .getByRole("combobox", { name: "Status", exact: true })
      .selectOption({ label: "Active" });
    await page
      .getByRole("combobox", { name: "Identity status", exact: true })
      .selectOption({ label: "Verified" });
    await page
      .getByRole("combobox", { name: "Application status", exact: true })
      .selectOption({ label: "Approved" });
    await page.getByLabel("Safety flags only", { exact: true }).check();
    await page
      .getByRole("button", { name: "Search users", exact: true })
      .click();
    await expect(page).toHaveURL(
      /mode=freelancer.*kyc=verified.*application=approved.*flagged=on/,
    );
    await expect(
      page.getByRole("combobox", { name: "Mode", exact: true }),
    ).toHaveValue("freelancer");
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
    const response = await page.goto("/admin/users?status=invalid");
    expect(response?.status()).toBe(200);
    await expect(page.locator('p[role="alert"]')).toBeVisible();
  } finally {
    await admin.auth.admin.deleteUser(id);
  }
});
// Coordinated local run only: saving identical settings creates real immutable history/audit.
test("config save and restore create versioned history and audited success", async ({
  page,
  baseURL,
}) => {
  test.skip(
    process.env.ADMIN_CONFIG_E2E !== "1",
    "Requires a coordinated local config-write window",
  );
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl || !["localhost", "127.0.0.1"].includes(new URL(dbUrl).hostname))
    throw new Error("Local config E2E only");
  const db = postgres(dbUrl);
  const id = await login(page, baseURL!);
  let persisted = false;
  try {
    const [before] = await db<
      {
        version: number;
        platform_fee_bps: number;
        processing_fee_bps: number;
        timers: unknown;
        limits: unknown;
        flags: unknown;
      }[]
    >`select version,platform_fee_bps,processing_fee_bps,timers,limits,flags from public.platform_config where id=1`;
    await page.goto("/admin/config");
    await page
      .getByLabel("Reason for change")
      .fill("verify successful config save without changing settings");
    await page
      .getByRole("button", { name: "Review changes", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Proposed values", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Save new version", exact: true })
      .click();
    await expect(
      page.getByText("Configuration saved.", { exact: true }),
    ).toBeVisible();
    persisted = true;
    const [saved] = await db<
      { version: number }[]
    >`select version from public.platform_config where id=1`;
    expect(saved!.version).toBe(before!.version + 1);
    const previous = page.locator("details").filter({
      has: page.locator("summary", {
        hasText: new RegExp(`^Version ${before!.version}$`),
      }),
    });
    await previous.locator("summary").click();
    await previous
      .getByRole("button", { name: "Review restoration", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save new version", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Save new version", exact: true }),
    ).toHaveCount(0);
    const [restored] = await db<
      {
        version: number;
        platform_fee_bps: number;
        processing_fee_bps: number;
        timers: unknown;
        limits: unknown;
        flags: unknown;
      }[]
    >`select version,platform_fee_bps,processing_fee_bps,timers,limits,flags from public.platform_config where id=1`;
    // Historical snapshots can omit newer limits; restoration adds their schema defaults.
    expect(restored).toMatchObject({ ...before, version: before!.version + 2 });
    const audits = await db<
      { action: string }[]
    >`select action from public.audit_logs where actor_id=${id}::uuid order by created_at`;
    expect(audits.map((r) => r.action)).toEqual([
      "config.update",
      "config.restore",
    ]);
  } finally {
    // Keep immutable audit references while removing this test identity.
    const audit = await db<
      { count: number }[]
    >`select count(*)::int as count from public.audit_logs where actor_id=${id}::uuid`;
    if (persisted || audit[0]!.count > 0) {
      await admin.auth.admin.updateUserById(id, {
        app_metadata: { role: "user", admin_scopes: [] },
      });
      const { error } = await admin.auth.admin.deleteUser(id, true);
      expect(error).toBeNull();
      await db`update public.users set display_name='Deleted test account',email=null,phone_e164=null,avatar_path=null,status='deleted' where id=${id}::uuid`;
    } else await admin.auth.admin.deleteUser(id);
    await db.end();
  }
});

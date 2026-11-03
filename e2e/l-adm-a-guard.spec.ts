import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { randomUUID } from "node:crypto";
import { localSupabaseConfig } from "../scripts/local-only";
test.use({ trace: "off", screenshot: "off", video: "off" });
const config = localSupabaseConfig();
const admin = createClient(config.url, config.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
test("anonymous admin requests redirect", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin$/);
});
for (const kind of ["ordinary", "support", "super"] as const)
  test(`${kind} route authority is checked on server`, async ({
    page,
    baseURL,
  }) => {
    const email = `admin-e2e-${randomUUID()}@example.test`,
      password = randomUUID();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata:
        kind === "ordinary" ? {} : { role: "admin", admin_scopes: [kind] },
      user_metadata: {
        display_name: "Admin route test",
        role: "admin",
        admin_scopes: ["super"],
      },
    });
    if (error || !data.user) throw error ?? new Error("Missing fixture");
    const id = data.user.id;
    try {
      const client = createServerClient(config.url, config.anonKey, {
        cookies: {
          getAll: () => [],
          setAll: async (cookies) => {
            await page.context().addCookies(
              cookies.map((c) => ({
                name: c.name,
                value: c.value,
                url: baseURL!,
                httpOnly: c.options.httpOnly ?? false,
                secure: false,
                sameSite: "Lax" as const,
              })),
            );
          },
        },
      });
      await client.auth.signInWithPassword({ email, password });
      const response = await page.goto("/admin/config");
      if (kind === "ordinary") {
        await expect(page).toHaveURL(/\/$/);
      } else if (kind === "support") {
        expect(response?.status()).toBe(403);
        await expect(page.locator('p[role="alert"]')).toBeVisible();
      } else {
        await expect(
          page.getByRole("heading", { name: "Config", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Review changes", exact: true }),
        ).toBeVisible();
        const original = await page
          .getByLabel("Configuration values")
          .inputValue();
        await page
          .getByLabel("Configuration values")
          .fill('{"platformFeeBps":3001}');
        await page
          .getByRole("button", { name: "Review changes", exact: true })
          .click();
        await expect(
          page.getByRole("button", { name: "Save new version", exact: true }),
        ).toHaveCount(0);
        await page.getByLabel("Configuration values").fill(original);
        await page
          .getByLabel("Reason for change")
          .fill("verify current admin authority");
        await page
          .getByRole("button", { name: "Review changes", exact: true })
          .click();
        await admin.auth.admin.updateUserById(id, {
          app_metadata: { role: "admin", admin_scopes: ["support"] },
        });
        await page
          .getByRole("button", { name: "Save new version", exact: true })
          .click();
        await expect(
          page.getByText("You don't have access to this.", { exact: true }),
        ).toBeVisible();
        await page.reload();
        await expect(page.locator('p[role="alert"]')).toBeVisible();
      }
    } finally {
      await admin.auth.admin.deleteUser(id);
    }
  });
